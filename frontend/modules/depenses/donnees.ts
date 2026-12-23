import type { Schemas } from "@/noyau/api/client";
import { jourDe } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

export type Depense = Schemas["Depense"];
export type Categorie = Depense["categorie"];
export type Origine = Depense["origine"];
export type DepenseAffichee = Depense & { enAttente: boolean };

/** Les vraies dépenses de l'imprimerie. L'argent remis au propriétaire n'en est pas une. */
export const CATEGORIES: { code: Categorie; libelle: string }[] = [
  { code: "toner", libelle: "Toner et encre" },
  { code: "papier", libelle: "Papier et fournitures" },
  { code: "entretien", libelle: "Entretien et réparation" },
  { code: "transport", libelle: "Transport" },
  { code: "energie", libelle: "Électricité et internet" },
  { code: "loyer", libelle: "Loyer" },
  { code: "salaires", libelle: "Salaires" },
  { code: "autre", libelle: "Autre" },
];

export const ORIGINES: { code: Origine; libelle: string }[] = [
  { code: "especes", libelle: "Espèces" },
  { code: "orange_money", libelle: "Orange Money" },
  { code: "moov_money", libelle: "Moov Money" },
  { code: "hors_caisse", libelle: "Hors caisse" },
];

export const libelleCategorie = (code: unknown) =>
  code === "remise"
    ? "Argent remis au propriétaire"
    : (CATEGORIES.find((categorie) => categorie.code === code)?.libelle ?? String(code));

export const libelleOrigine = (code: unknown) =>
  ORIGINES.find((origine) => origine.code === code)?.libelle ?? String(code);

/** « 2026-12 » : le mois à Bamako. */
export const moisDe = (date: Date | string) => jourDe(date).slice(0, 7);

export function decalerMois(mois: string, decalage: number): string {
  const [annee, numero] = mois.split("-").map(Number);
  return new Date(Date.UTC(annee, numero - 1 + decalage, 1)).toISOString().slice(0, 7);
}

/**
 * Ce qu'une opération fait aux dépenses. Un autre module peut en porter une : l'achat de papier
 * contient sa dépense, et l'annuler annule la dépense avec lui.
 */
export function lireOperation(
  { type, donnees }: Pick<OperationLocale, "type" | "donnees">,
  depenses: Iterable<Pick<Depense, "id" | "source_id">>,
): { creee?: Omit<Depense, "par" | "cree_le" | "annulation">; annulee?: string } {
  if (type === "depense.creer") {
    return { creee: { ...(donnees as unknown as Schemas["DepenseCreerRequest"]), source_type: "", source_id: null } };
  }
  if (type === "depense.annuler") return { annulee: donnees.id as string };
  if (donnees.depense) {
    const { id, boutique_id, montant } = donnees as { id: string; boutique_id: string; montant: number };
    const liee = donnees.depense as Schemas["DepenseLieeRequest"];
    return { creee: { ...liee, boutique_id, montant, source_type: type.split(".")[0], source_id: id } };
  }
  if (type.endsWith(".annuler")) {
    return { annulee: [...depenses].find(({ source_id }) => source_id && source_id === donnees.id)?.id };
  }
  return {};
}

/**
 * Les dépenses du serveur, plus les saisies et annulations d'ici pas encore confirmées.
 * Les plus récentes d'abord.
 */
export function projeterDepenses(
  fiches: FicheLocale[],
  operations: OperationLocale[],
  auteur: string,
): DepenseAffichee[] {
  const depenses = new Map<string, DepenseAffichee>(
    fiches.map((fiche) => [fiche.id, { ...(fiche.donnees as unknown as Depense), enAttente: false }]),
  );
  for (const operation of operations) {
    const { donnees, statut, cree_le } = operation;
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";
    const { creee, annulee } = lireOperation(operation, depenses.values());
    if (creee && !depenses.has(creee.id)) {
      depenses.set(creee.id, { ...creee, cree_le, par: auteur, annulation: null, enAttente });
    }
    const depense = annulee && depenses.get(annulee);
    if (depense && !depense.annulation) {
      const motif = donnees.motif as string;
      depenses.set(depense.id, { ...depense, annulation: { motif, par: auteur, cree_le }, enAttente });
    }
  }
  return [...depenses.values()].sort((a, b) => Date.parse(b.cree_le) - Date.parse(a.cree_le));
}

/** Les chiffres d'une période. Une dépense annulée ne compte pas ; une remise compte à part. */
export function resumer(depenses: Depense[]) {
  const valides = depenses.filter((depense) => !depense.annulation);
  const additionner = (liste: Depense[]) => liste.reduce((total, { montant }) => total + montant, 0);
  const charges = valides.filter(({ categorie }) => categorie !== "remise");
  return {
    total: additionner(charges),
    nombre: charges.length,
    remis: additionner(valides.filter(({ categorie }) => categorie === "remise")),
    // La plus lourde d'abord.
    parCategorie: CATEGORIES.map((categorie) => ({
      ...categorie,
      total: additionner(charges.filter((depense) => depense.categorie === categorie.code)),
    }))
      .filter(({ total }) => total > 0)
      .sort((a, b) => b.total - a.total),
  };
}
