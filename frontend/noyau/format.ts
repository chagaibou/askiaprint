const FUSEAU = "Africa/Bamako";

function parties(iso: string): (type: string) => string | undefined {
  const morceaux = new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  return (type) => morceaux.find((partie) => partie.type === type)?.value;
}

/** « 20/12/2026 à 14 h 30 », à l'heure de Bamako. */
export function formaterDate(iso: string): string {
  const lire = parties(iso);
  return `${lire("day")}/${lire("month")}/${lire("year")} à ${formaterHeure(iso)}`;
}

/** « 14 h 30 », à l'heure de Bamako. */
export function formaterHeure(iso: string): string {
  const lire = parties(iso);
  return `${lire("hour")} h ${lire("minute")}`;
}

/** « 2026-12-20 » : le jour à Bamako, quel que soit le réglage de l'appareil. */
export function jourDe(date: Date | string): string {
  const lire = parties(new Date(date).toISOString());
  return `${lire("year")}-${lire("month")}-${lire("day")}`;
}

/** « décembre 2026 », à partir de « 2026-12 ». */
export function formaterMois(mois: string): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(`${mois}-01T00:00:00Z`),
  );
}

/** « 12 500 FCFA », avec des espaces insécables. */
export function formaterMontant(montant: number): string {
  return `${montant.toLocaleString("fr-FR")}\u00a0FCFA`;
}

/** Pour chercher sans tenir compte des accents, des espaces ni des majuscules. */
export function simplifier(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f\s]/g, "")
    .toLowerCase();
}
