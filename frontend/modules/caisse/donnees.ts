import { lireOperation, projeterDepenses } from "@/modules/depenses/donnees";
import { projeterVentes } from "@/modules/ventes/donnees";
import type { Schemas } from "@/noyau/api/client";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

export type Caisse = Schemas["Caisse"];
export type Moyen = Caisse["lignes"][number]["moyen"];
export type CaisseAffichee = Caisse & { enAttente: boolean };

export const MOYENS: { code: Moyen; libelle: string }[] = [
  { code: "especes", libelle: "Espèces" },
  { code: "orange_money", libelle: "Orange Money" },
  { code: "moov_money", libelle: "Moov Money" },
];

export const libelleMoyen = (code: Moyen) => MOYENS.find((moyen) => moyen.code === code)?.libelle ?? code;

const RIEN = { nombre: 0, montant: 0 };
const compter = (attendu: number, compte: number | null) => ({
  attendu,
  compte,
  ecart: compte === null ? null : compte - attendu,
});

/**
 * Les caisses du serveur, plus les saisies d'ici qu'il n'a pas encore comptées : ouvertures,
 * clôtures, ventes, dépenses et annulations. Même règle que `services.py` : c'est l'heure d'un
 * mouvement qui dit à quelle caisse il appartient. La plus récente d'abord.
 */
export function projeterCaisses(
  fiches: FicheLocale[],
  fichesVentes: FicheLocale[],
  fichesDepenses: FicheLocale[],
  operations: OperationLocale[],
  auteur: string,
): CaisseAffichee[] {
  const caisses = new Map<string, CaisseAffichee>(
    fiches.map((fiche) => {
      const caisse = fiche.donnees as unknown as Caisse;
      // Une fiche reçue avant le module Dépenses n'a pas de champ `sorti`.
      const lignes = caisse.lignes.map((ligne) => ({ ...ligne, sorti: ligne.sorti ?? 0 }));
      return [fiche.id, { ...caisse, lignes, enAttente: false }];
    }),
  );
  const ventes = new Map(
    projeterVentes(fichesVentes, operations, auteur, new Map()).map((vente) => [vente.id, vente]),
  );
  const depenses = new Map(
    projeterDepenses(fichesDepenses, operations, auteur).map((depense) => [depense.id, depense]),
  );
  /** `sorti` : la part due à une dépense ou une remise, en positif. */
  const mouvements: { boutique: string; moyen: Moyen; montant: number; sorti: number; le: number }[] = [];

  for (const operation of operations) {
    const { type, donnees, statut, cree_le } = operation;
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";
    const signature = { par: auteur, le: cree_le };

    if (type === "caisse.ouvrir") {
      const { id, boutique_id, fond } = donnees as unknown as Schemas["CaisseOuvrirRequest"];
      if (caisses.has(id)) continue;
      caisses.set(id, {
        id,
        boutique_id,
        fond,
        ouverture: signature,
        cloture: null,
        lignes: MOYENS.map(({ code }) => ({ moyen: code, sorti: 0, ...compter(code === "especes" ? fond : 0, null) })),
        explications: [],
        arrives_apres_cloture: RIEN,
        caisse_fermee: RIEN,
        enAttente,
      });
    }
    if (type === "caisse.cloturer") {
      const { id, comptes, explication } = donnees as unknown as Schemas["CaisseCloturerRequest"];
      const caisse = caisses.get(id);
      if (!caisse || caisse.cloture) continue;
      caisses.set(id, {
        ...caisse,
        cloture: signature,
        lignes: caisse.lignes.map(({ moyen, attendu, sorti }) => ({
          moyen,
          sorti,
          ...compter(attendu, comptes.find((compte) => compte.moyen === moyen)?.montant ?? 0),
        })),
        explications: explication ? [...caisse.explications, { ...signature, motif: explication }] : caisse.explications,
        enAttente,
      });
    }
    if (type === "caisse.expliquer") {
      const { id, motif } = donnees as unknown as Schemas["CaisseExpliquerRequest"];
      const caisse = caisses.get(id);
      if (caisse) {
        caisses.set(id, { ...caisse, explications: [...caisse.explications, { ...signature, motif }], enAttente });
      }
    }
    if (type === "vente.creer" || type === "vente.annuler") {
      const vente = ventes.get(donnees.id as string);
      if (!vente) continue;
      mouvements.push({
        boutique: vente.boutique_id,
        moyen: vente.mode_paiement,
        montant: type === "vente.creer" ? vente.total : -vente.total,
        sorti: 0,
        le: Date.parse(cree_le),
      });
    }
    const { creee, annulee } = lireOperation(operation, depenses.values());
    const depense = depenses.get(creee?.id ?? annulee ?? "");
    if (depense && depense.origine !== "hors_caisse") {
      const sorti = creee ? depense.montant : -depense.montant;
      mouvements.push({
        boutique: depense.boutique_id,
        moyen: depense.origine,
        montant: -sorti,
        sorti,
        le: Date.parse(cree_le),
      });
    }
  }

  const triees = [...caisses.values()].sort((a, b) => Date.parse(b.ouverture.le) - Date.parse(a.ouverture.le));
  for (const { boutique, moyen, montant, sorti, le } of mouvements) {
    const rang = triees.findIndex((c) => c.boutique_id === boutique && Date.parse(c.ouverture.le) <= le);
    if (rang === -1) continue;
    const caisse = triees[rang];
    if (caisse.cloture && Date.parse(caisse.cloture.le) <= le) {
      const { nombre, montant: cumul } = caisse.caisse_fermee;
      triees[rang] = { ...caisse, caisse_fermee: { nombre: nombre + 1, montant: cumul + montant } };
    } else {
      triees[rang] = {
        ...caisse,
        lignes: caisse.lignes.map((ligne) =>
          ligne.moyen === moyen ? { moyen, sorti: ligne.sorti + sorti, ...compter(ligne.attendu + montant, ligne.compte) } : ligne,
        ),
      };
    }
  }
  return triees;
}

export const caisseOuverte = (caisses: CaisseAffichee[], boutique: string) =>
  caisses.find((caisse) => !caisse.cloture && caisse.boutique_id === boutique);

/** Dépenses et argent remis au propriétaire, tous moyens de paiement réunis. */
export const totalSorti = (lignes: Caisse["lignes"]) => lignes.reduce((total, { sorti }) => total + sorti, 0);

/** Un manque en espèces et un surplus Orange Money ne s'annulent pas : on les garde séparés. */
export const lignesEnEcart = (caisse: Caisse) => caisse.lignes.filter((ligne) => ligne.ecart);

export const aExpliquer = (caisse: Caisse) => lignesEnEcart(caisse).length > 0 && caisse.explications.length === 0;
