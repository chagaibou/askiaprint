import { expect, it } from "vitest";
import { projeterImprimerie } from "@/noyau/imprimerie";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

const donnees = { id: "o1", nom: "AskiaTech", adresse: "", telephone: "", version: 1 };
const fiches: FicheLocale[] = [{ jeu: "imprimerie", id: "o1", donnees }];
const modification = (statut: OperationLocale["statut"]): OperationLocale => ({
  id: "op",
  type: "imprimerie.modifier",
  version: 1,
  donnees: { nom: "AskiaTech", adresse: "Bamako", telephone: "76 00 00 00", version: 1 },
  cree_le: "2026-12-28T10:00:00Z",
  statut,
});

it("montre tout de suite l'adresse saisie sans internet, sauf si elle est refusée", () => {
  expect(projeterImprimerie(fiches, [modification("en_attente")], "o1")).toMatchObject({
    adresse: "Bamako",
    version: 2,
    enAttente: true,
  });
  expect(projeterImprimerie(fiches, [modification("refusee")], "o1")).toMatchObject({ adresse: "", version: 1 });
  expect(projeterImprimerie([], [], "o1")).toBeNull();
});
