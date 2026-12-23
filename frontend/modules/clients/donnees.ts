import type { Schemas } from "@/noyau/api/client";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

export type Client = Schemas["Client"];
export type SaisieClient = Pick<Client, "nom" | "telephone" | "note">;
export type ClientAffiche = Client & { enAttente: boolean };

/**
 * Les clients tels que la personne doit les voir : les fiches du serveur, plus ses propres
 * saisies pas encore confirmées. Une saisie refusée disparaît d'ici d'elle-même et reste
 * visible dans « Envois ».
 */
export function projeterClients(fiches: FicheLocale[], operations: OperationLocale[]): ClientAffiche[] {
  const clients = new Map<string, ClientAffiche>(
    fiches.map((fiche) => [fiche.id, { ...(fiche.donnees as unknown as Client), enAttente: false }]),
  );
  for (const { type, donnees, statut } of operations) {
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";
    if (type === "client.creer") {
      const creation = donnees as unknown as Schemas["ClientCreerRequest"];
      if (!clients.has(creation.id)) clients.set(creation.id, { ...creation, version: 1, enAttente });
    }
    if (type === "client.modifier") {
      const modification = donnees as unknown as Schemas["ClientModifierRequest"];
      const version = modification.version + 1;
      if ((clients.get(modification.id)?.version ?? 0) < version) {
        clients.set(modification.id, { ...modification, version, enAttente });
      }
    }
  }
  return [...clients.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

const simplifier = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f\s]/g, "")
    .toLowerCase();

/** « traore » trouve « Traoré », « 7600 » trouve « 76 00 ». */
export function chercher<T extends SaisieClient>(clients: T[], recherche: string): T[] {
  const terme = simplifier(recherche);
  return clients.filter((client) => simplifier(`${client.nom} ${client.telephone}`).includes(terme));
}
