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
  for (const { type, donnees, statut, cree_le } of operations) {
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";
    if (type === "depense.creer") {
      const saisie = donnees as unknown as Schemas["DepenseCreerRequest"];
      if (depenses.has(saisie.id)) continue;
      depenses.set(saisie.id, { ...saisie, cree_le, par: auteur, annulation: null, enAttente });
    }
    if (type === "depense.annuler") {
      const { id, motif } = donnees as unknown as Schemas["DepenseAnnulerRequest"];
      const depense = depenses.get(id);
      if (depense && !depense.annulation) {
        depenses.set(id, { ...depense, annulation: { motif, par: auteur, cree_le }, enAttente });
      }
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
