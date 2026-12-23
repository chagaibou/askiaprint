import type { Schemas } from "@/noyau/api/client";
import { simplifier } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";
import { projeterFiches } from "@/noyau/local/projection";

export type Client = Schemas["Client"];
export type SaisieClient = Pick<Client, "nom" | "telephone" | "note">;
export type ClientAffiche = Client & { enAttente: boolean };

export function projeterClients(fiches: FicheLocale[], operations: OperationLocale[]): ClientAffiche[] {
  return projeterFiches<Client>(fiches, operations, {
    creer: "client.creer",
    modifier: "client.modifier",
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** « traore » trouve « Traoré », « 7600 » trouve « 76 00 ». */
export function chercher<T extends SaisieClient>(clients: T[], recherche: string): T[] {
  const terme = simplifier(recherche);
  return clients.filter((client) => simplifier(`${client.nom} ${client.telephone}`).includes(terme));
}
