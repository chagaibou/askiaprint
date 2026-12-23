import type { FicheLocale, OperationLocale } from "./base";

/**
 * Les fiches telles que la personne doit les voir : celles du serveur, plus ses propres
 * saisies pas encore confirmées. Une saisie refusée disparaît d'ici d'elle-même et reste
 * visible dans « Envois ».
 */
export function projeterFiches<T extends { id: string; version: number }>(
  fiches: FicheLocale[],
  operations: OperationLocale[],
  types: { creer: string; modifier: string },
): (T & { enAttente: boolean })[] {
  const projetees = new Map<string, T & { enAttente: boolean }>(
    fiches.map((fiche) => [fiche.id, { ...(fiche.donnees as unknown as T), enAttente: false }]),
  );
  for (const { type, donnees, statut } of operations) {
    if (statut === "refusee") continue;
    const saisie = donnees as unknown as T;
    const enAttente = statut === "en_attente";
    if (type === types.creer && !projetees.has(saisie.id)) {
      projetees.set(saisie.id, { ...saisie, version: 1, enAttente });
    }
    if (type === types.modifier) {
      const version = saisie.version + 1;
      if ((projetees.get(saisie.id)?.version ?? 0) < version) {
        projetees.set(saisie.id, { ...saisie, version, enAttente });
      }
    }
  }
  return [...projetees.values()];
}
