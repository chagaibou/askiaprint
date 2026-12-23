import { describe, expect, it } from "vitest";
import { chercher, projeterClients } from "@/modules/clients/donnees";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

const awa = { id: "1", nom: "Awa", telephone: "76 00 00 00", note: "", version: 1 };
const fiche = (donnees = awa): FicheLocale => ({ jeu: "clients", id: donnees.id, donnees });

function operation(type: string, donnees: Record<string, unknown>, statut: OperationLocale["statut"] = "en_attente") {
  return { id: crypto.randomUUID(), type, version: 1, donnees, cree_le: "2026-12-23T10:00:00Z", statut };
}

describe("projeterClients", () => {
  it("montre une création pas encore envoyée", () => {
    const saisie = { id: awa.id, nom: awa.nom, telephone: awa.telephone, note: awa.note };
    expect(projeterClients([], [operation("client.creer", saisie)])).toEqual([{ ...awa, enAttente: true }]);
  });

  it("enchaîne deux modifications hors ligne", () => {
    const [client] = projeterClients(
      [fiche()],
      [
        operation("client.modifier", { ...awa, nom: "Awa T." }),
        operation("client.modifier", { ...awa, nom: "Awa Traoré", version: 2 }),
      ],
    );
    expect(client).toMatchObject({ nom: "Awa Traoré", version: 3, enAttente: true });
  });

  it("oublie une saisie refusée", () => {
    const [client] = projeterClients([fiche()], [operation("client.modifier", { ...awa, nom: "X" }, "refusee")]);
    expect(client.nom).toBe("Awa");
  });

  it("préfère la fiche du serveur quand elle est plus récente", () => {
    const [client] = projeterClients(
      [fiche({ ...awa, nom: "Serveur", version: 2 })],
      [operation("client.modifier", { ...awa, nom: "Local" }, "appliquee")],
    );
    expect(client).toMatchObject({ nom: "Serveur", enAttente: false });
  });
});

it("cherche sans tenir compte des accents ni des espaces", () => {
  const clients = [{ ...awa, nom: "Awa Traoré" }, { ...awa, nom: "Moussa", telephone: "66 11 22 33" }];
  expect(chercher(clients, "traore")).toHaveLength(1);
  expect(chercher(clients, "6611")[0].nom).toBe("Moussa");
});
