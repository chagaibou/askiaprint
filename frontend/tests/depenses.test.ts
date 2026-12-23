import { describe, expect, it } from "vitest";
import { type Categorie, decalerMois, type Depense, moisDe, projeterDepenses, resumer } from "@/modules/depenses/donnees";
import { formaterMois } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

const saisie = (id: string, categorie: Categorie, montant: number) => ({
  id,
  boutique_id: "b",
  categorie,
  origine: "especes",
  montant,
  description: "",
});

function operation(
  type: string,
  heure: number,
  donnees: Record<string, unknown>,
  statut: OperationLocale["statut"] = "en_attente",
): OperationLocale {
  const cree_le = new Date(Date.UTC(2026, 11, 23, heure)).toISOString();
  return { id: crypto.randomUUID(), type, version: 1, donnees, cree_le, statut };
}

describe("projeterDepenses", () => {
  it("montre les saisies en attente, sans les refusées, la plus récente d'abord", () => {
    const depenses = projeterDepenses(
      [],
      [
        operation("depense.creer", 9, saisie("d1", "toner", 5_000), "appliquee"),
        operation("depense.creer", 10, saisie("d2", "loyer", 100)),
        operation("depense.creer", 11, saisie("d3", "loyer", 100), "refusee"),
      ],
      "Awa",
    );
    expect(depenses.map(({ id, par, enAttente }) => [id, par, enAttente])).toEqual([
      ["d2", "Awa", true],
      ["d1", "Awa", false],
    ]);
  });

  it("annule une dépense venue du serveur", () => {
    const donnees = { ...saisie("d1", "toner", 5_000), cree_le: "2026-12-23T09:00:00Z", par: "Moussa", annulation: null };
    const fiches: FicheLocale[] = [{ jeu: "depenses", id: "d1", donnees }];
    const [depense] = projeterDepenses(fiches, [operation("depense.annuler", 10, { id: "d1", motif: "Doublon" })], "Awa");
    expect(depense).toMatchObject({ par: "Moussa", enAttente: true, annulation: { par: "Awa", motif: "Doublon" } });
  });
});

it("compte à part l'argent remis au propriétaire, et oublie les annulées", () => {
  const depenses = projeterDepenses(
    [],
    [
      operation("depense.creer", 8, saisie("d1", "transport", 1_000)),
      operation("depense.creer", 9, saisie("d2", "toner", 5_000)),
      operation("depense.creer", 10, saisie("d3", "remise", 20_000)),
      operation("depense.creer", 11, saisie("d4", "loyer", 9_000)),
      operation("depense.annuler", 12, { id: "d4", motif: "Erreur" }),
    ],
    "Awa",
  ) as Depense[];
  const { total, nombre, remis, parCategorie } = resumer(depenses);
  expect({ total, nombre, remis }).toEqual({ total: 6_000, nombre: 2, remis: 20_000 });
  expect(parCategorie.map(({ code, total: montant }) => [code, montant])).toEqual([
    ["toner", 5_000],
    ["transport", 1_000],
  ]);
});

it("change de mois, d'année comprise", () => {
  expect(moisDe("2026-12-31T23:30:00Z")).toBe("2026-12");
  expect(decalerMois("2026-12", 1)).toBe("2027-01");
  expect(decalerMois("2026-01", -1)).toBe("2025-12");
  expect(formaterMois("2026-12")).toBe("décembre 2026");
});
