/** « 20/12/2026 à 14 h 30 », à l'heure de Bamako. */
export function formaterDate(iso: string): string {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Bamako",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const lire = (type: string) => parties.find((partie) => partie.type === type)?.value;
  return `${lire("day")}/${lire("month")}/${lire("year")} à ${lire("hour")} h ${lire("minute")}`;
}
