import type { Schemas } from "@/noyau/api/client";
import type { operations } from "@/noyau/api/schema";
import { formaterMontant } from "@/noyau/format";

export type Tableau = Schemas["Tableau"];
export type Periode = operations["tableau_retrieve"]["parameters"]["query"]["periode"];
export type JourVentes = Schemas["JourVentes"];

/** `avant` : la période de comparaison, dans une phrase. Même règle que `periodes.py`. */
export const PERIODES: { code: Periode; libelle: string; avant: string }[] = [
  { code: "jour", libelle: "Aujourd’hui", avant: "hier à la même heure" },
  { code: "semaine", libelle: "7 jours", avant: "les 7 jours d’avant" },
  { code: "mois", libelle: "Ce mois", avant: "le mois dernier à la même date" },
  { code: "mois_dernier", libelle: "Mois dernier", avant: "le mois d’avant" },
];

/** « 12 % de plus qu’hier à la même heure (45 000 FCFA) ». */
export function comparer(montant: number, avant: number, quand: string): string {
  const reference = `${quand.startsWith("hier") ? "qu’" : "que "}${quand} (${formaterMontant(avant)})`;
  if (avant === 0) return `Rien ${quand}`;
  if (montant === avant) return `Autant ${reference}`;
  const ecart = Math.abs(montant - avant) / avant;
  const sens = montant > avant ? "plus" : "moins";
  // « 900 % de plus » ne parle à personne.
  if (montant >= 3 * avant) return `${Math.floor(montant / avant)} fois plus ${reference}`;
  const pourcentage = Math.round(ecart * 100);
  return `${pourcentage === 0 ? "Un peu" : `${pourcentage} %`} de ${sens} ${reference}`;
}

/** Le haut du graphique : le premier nombre rond qui contient la plus grande valeur. */
export function hautDeLAxe(maximum: number): number {
  if (maximum <= 0) return 0;
  const puissance = 10 ** Math.floor(Math.log10(maximum));
  return [1, 2, 4, 5, 6, 8, 10].map((pas) => pas * puissance).find((rond) => rond >= maximum)!;
}

/** « 45 000 » reste entier, « 1 200 000 » devient « 1,2 M » : la place manque sur un téléphone. */
export const formaterAxe = (valeur: number) =>
  valeur >= 1_000_000
    ? `${(valeur / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M`
    : valeur.toLocaleString("fr-FR");

/** « ven. 18/12 », à partir de « 2026-12-18 ». */
export function formaterJour(jour: string): string {
  const [, mois, numero] = jour.split("-");
  const nom = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "short" }).format(new Date(`${jour}T00:00:00Z`));
  return `${nom} ${numero}/${mois}`;
}

/** Les premières lignes, puis le reste réuni : une longue liste ne se lit pas. */
export function garderLesPremieres<Ligne extends { total: number }>(lignes: Ligne[], nombre: number) {
  // Réunir une seule ligne ne gagnerait pas de place.
  const premieres = lignes.length <= nombre + 1 ? lignes : lignes.slice(0, nombre);
  const suite = lignes.slice(premieres.length);
  return { premieres, autres: { nombre: suite.length, total: suite.reduce((somme, { total }) => somme + total, 0) } };
}
