import type { Schemas } from "@/noyau/api/client";
import { jourDe } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

export type Vente = Schemas["Vente"];
export type ModePaiement = Vente["mode_paiement"];
export type VenteAffichee = Vente & { enAttente: boolean };

export const MODES: { code: ModePaiement; libelle: string }[] = [
  { code: "especes", libelle: "Espèces" },
  { code: "orange_money", libelle: "Orange Money" },
  { code: "moov_money", libelle: "Moov Money" },
];

export const libelleMode = (code: unknown) => MODES.find((mode) => mode.code === code)?.libelle ?? String(code);

interface LigneChiffree {
  quantite: number;
  prix_unitaire: number;
}

export const calculerTotal = (lignes: LigneChiffree[]) =>
  lignes.reduce((total, { quantite, prix_unitaire }) => total + quantite * prix_unitaire, 0);

export const QUANTITE_MAX = 999_999;

/** Ajoute des chiffres à une quantité. `remplacer` : la première touche efface la valeur proposée. */
export function saisirChiffres(quantite: number, chiffres: string, remplacer: boolean): number {
  const suivante = Number(`${remplacer ? "" : quantite}${chiffres}`);
  return suivante <= QUANTITE_MAX ? suivante : quantite;
}

/** Aujourd'hui et les six jours d'avant sont sur l'appareil (voir `services.py` côté serveur). */
const JOURS_SUR_L_APPAREIL = 7;

export function estSurLAppareil(jour: string, maintenant = new Date()): boolean {
  const premier = new Date(maintenant);
  premier.setUTCDate(premier.getUTCDate() - (JOURS_SUR_L_APPAREIL - 1));
  return jour >= jourDe(premier);
}

/**
 * Les ventes du serveur, plus les ventes et annulations saisies ici et pas encore confirmées.
 * Les plus récentes d'abord.
 */
export function projeterVentes(
  fiches: FicheLocale[],
  operations: OperationLocale[],
  auteur: string,
  nomsDesPrestations: Map<string, string>,
): VenteAffichee[] {
  const ventes = new Map<string, VenteAffichee>(
    fiches.map((fiche) => [fiche.id, { ...(fiche.donnees as unknown as Vente), enAttente: false }]),
  );
  for (const { type, donnees, statut, cree_le } of operations) {
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";
    if (type === "vente.creer") {
      const saisie = donnees as unknown as Schemas["VenteCreerRequest"];
      if (ventes.has(saisie.id)) continue;
      ventes.set(saisie.id, {
        ...saisie,
        cree_le,
        vendeur: auteur,
        appareil: "",
        total: calculerTotal(saisie.lignes),
        lignes: saisie.lignes.map((ligne) => ({
          ...ligne,
          designation: nomsDesPrestations.get(ligne.prestation_id) ?? "Prestation",
          prix_catalogue: ligne.prix_unitaire,
          taux_tva: 0,
          montant: ligne.quantite * ligne.prix_unitaire,
        })),
        annulation: null,
        enAttente,
      });
    }
    if (type === "vente.annuler") {
      const { id, motif } = donnees as unknown as Schemas["VenteAnnulerRequest"];
      const vente = ventes.get(id);
      if (vente && !vente.annulation) {
        ventes.set(id, { ...vente, annulation: { motif, par: auteur, cree_le }, enAttente });
      }
    }
  }
  return [...ventes.values()].sort((a, b) => Date.parse(b.cree_le) - Date.parse(a.cree_le));
}

/** Les chiffres d'une journée. Une vente annulée ne compte pas dans l'argent reçu. */
export function resumer(ventes: Vente[]) {
  const valides = ventes.filter((vente) => !vente.annulation);
  const additionner = (liste: Vente[]) => liste.reduce((total, vente) => total + vente.total, 0);
  return {
    total: additionner(valides),
    nombre: valides.length,
    annulees: ventes.length - valides.length,
    parMode: MODES.map((mode) => ({
      ...mode,
      total: additionner(valides.filter((vente) => vente.mode_paiement === mode.code)),
    })),
  };
}
