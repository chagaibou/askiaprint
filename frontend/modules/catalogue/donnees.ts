import type { Schemas } from "@/noyau/api/client";
import { simplifier } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";
import { projeterFiches } from "@/noyau/local/projection";

export type Prestation = Schemas["Prestation"];
export type SaisiePrestation = Pick<Prestation, "nom" | "prix_unitaire" | "prix_minimum" | "favori" | "actif">;
export type PrestationAffichee = Prestation & { enAttente: boolean };

/** En vente d'abord, puis les favoris, puis par nom. */
export function projeterPrestations(fiches: FicheLocale[], operations: OperationLocale[]): PrestationAffichee[] {
  return projeterFiches<Prestation>(fiches, operations, {
    creer: "prestation.creer",
    modifier: "prestation.modifier",
  }).sort(
    (a, b) =>
      Number(b.actif) - Number(a.actif) || Number(b.favori) - Number(a.favori) || a.nom.localeCompare(b.nom, "fr"),
  );
}

export function chercherPrestations<T extends Pick<Prestation, "nom">>(prestations: T[], recherche: string): T[] {
  const terme = simplifier(recherche);
  return prestations.filter((prestation) => simplifier(prestation.nom).includes(terme));
}
