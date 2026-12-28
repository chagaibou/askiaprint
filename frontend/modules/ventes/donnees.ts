import type { Schemas } from "@/noyau/api/client";
import { formaterMontant, jourDe } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

/** `numero` : `null` tant que le serveur n'a pas donné le numéro définitif. */
export type Vente = Omit<Schemas["Vente"], "numero" | "vendeur_id"> & {
  numero: number | null;
  /** `null` : faite ici, pas encore confirmée. */
  vendeur_id: string | null;
};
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

/** Le taux normal au Mali. Le serveur n'accepte que lui, ou zéro. */
export const TAUX_TVA = 18;
export type TauxTva = NonNullable<Schemas["VenteCreerRequest"]["taux_tva"]>;

/** Les prix sont hors taxe : la TVA s'ajoute, arrondie au franc comme sur le serveur. */
export function calculerMontants(lignes: LigneChiffree[], taux: number) {
  const horsTaxe = calculerTotal(lignes);
  const tva = Math.floor((horsTaxe * taux + 50) / 100);
  return { horsTaxe, tva, total: horsTaxe + tva };
}

const surSixChiffres = (numero: number) => String(numero).padStart(6, "0");

/** « Reçu n° 000045 », ou « Reçu provisoire T2-000012 » avant la réponse du serveur. */
export function numeroRecu({ numero, numero_provisoire }: Pick<Vente, "numero" | "numero_provisoire">): string {
  if (numero !== null) return `Reçu n° ${surSixChiffres(numero)}`;
  return numero_provisoire ? `Reçu provisoire ${numero_provisoire}` : "Reçu sans numéro pour le moment";
}

/** Faux sans minimum, ou si l'appareil ne le connaît pas encore. */
export const estSousMinimum = (ligne: { prix_unitaire: number; prix_minimum?: number | null }) =>
  ligne.prix_minimum != null && ligne.prix_unitaire < ligne.prix_minimum;

/** Les plus grandes valeurs acceptées par le serveur. */
export const MAXIMUMS = { quantite: 999_999, prix_unitaire: 100_000_000 };

/** Ajoute des chiffres à un nombre. `remplacer` : la première touche efface la valeur proposée. */
export function saisirChiffres(valeur: number, chiffres: string, remplacer: boolean, maximum: number): number {
  const suivante = Number(`${remplacer ? "" : valeur}${chiffres}`);
  return suivante <= maximum ? suivante : valeur;
}

type LigneVendue = Vente["lignes"][number];

/** Le prix a été changé à la vente, ou le tarif a changé pendant que l'appareil était hors ligne. */
export const aPrixChange = (ligne: LigneVendue) => ligne.prix_unitaire !== ligne.prix_catalogue;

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
  prestations: Map<string, { nom: string; prix_unitaire: number; prix_minimum?: number | null }>,
  /** Le code de l'appareil (« T2 »), pour le numéro provisoire. */
  appareil = "",
): VenteAffichee[] {
  const ventes = new Map<string, VenteAffichee>(
    fiches.map((fiche) => [
      fiche.id,
      // Une fiche reçue avant l'arrivée des reçus n'a pas de numéro.
      { numero: null, numero_provisoire: null, ...(fiche.donnees as unknown as Partial<Vente>), enAttente: false } as VenteAffichee,
    ]),
  );
  for (const { type, donnees, statut, cree_le } of operations) {
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";
    if (type === "vente.creer") {
      const saisie = donnees as unknown as Schemas["VenteCreerRequest"];
      if (ventes.has(saisie.id)) continue;
      const { lignes, numero_appareil, taux_tva = 0, ...reste } = saisie;
      const { tva, total } = calculerMontants(lignes, taux_tva);
      ventes.set(saisie.id, {
        ...reste,
        numero: null,
        numero_provisoire: numero_appareil
          ? [appareil, surSixChiffres(numero_appareil)].filter(Boolean).join("-")
          : null,
        cree_le,
        vendeur_id: null,
        vendeur: auteur,
        appareil,
        total,
        montant_tva: tva,
        lignes: lignes.map((ligne) => ({
          ...ligne,
          designation: prestations.get(ligne.prestation_id)?.nom ?? "Prestation",
          prix_catalogue: prestations.get(ligne.prestation_id)?.prix_unitaire ?? ligne.prix_unitaire,
          prix_minimum: prestations.get(ligne.prestation_id)?.prix_minimum ?? null,
          taux_tva,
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

/** Chacun annule ses ventes ; seuls les responsables annulent celles des autres. */
export function peutAnnuler(vente: Vente, moi: string, peut: (permission: string) => boolean): boolean {
  if (vente.annulation || !peut("ventes.annuler")) return false;
  return vente.vendeur_id === null || vente.vendeur_id === moi || peut("ventes.annuler_toutes");
}

/** Les chiffres d'une journée. Une vente annulée ne compte pas dans l'argent reçu. */
export function resumer(ventes: Vente[]) {
  const valides = ventes.filter((vente) => !vente.annulation);
  const additionner = (liste: Vente[]) => liste.reduce((total, vente) => total + vente.total, 0);
  return {
    total: additionner(valides),
    /** La part du total à reverser à l'État. */
    tva: valides.reduce((tva, vente) => tva + (vente.montant_tva ?? 0), 0),
    nombre: valides.length,
    annulees: ventes.length - valides.length,
    prixChanges: valides.filter((vente) => vente.lignes.some(aPrixChange)).length,
    // Négatif : on a vendu moins cher que les tarifs.
    ecartTarifs: valides
      .flatMap((vente) => vente.lignes)
      .reduce((ecart, ligne) => ecart + ligne.quantite * (ligne.prix_unitaire - ligne.prix_catalogue), 0),
    parMode: MODES.map((mode) => ({
      ...mode,
      total: additionner(valides.filter((vente) => vente.mode_paiement === mode.code)),
    })),
  };
}

/** « -400 FCFA » ou « +400 FCFA » par rapport aux tarifs. */
export const formaterEcart = (ecart: number) => `${ecart > 0 ? "+" : ""}${formaterMontant(ecart)}`;
