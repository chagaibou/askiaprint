import { describe, expect, it } from "vitest";
import { comparer, formaterAxe, formaterJour, garderLesPremieres, hautDeLAxe } from "@/modules/tableau/donnees";

/** Les espaces insécables gênent la lecture des tests. */
const lire = (texte: string) => texte.replace(/\s/g, " ");

describe("comparer", () => {
  it.each([
    [1120, 1000, "12 % de plus qu’hier (1 000 FCFA)"],
    [500, 1000, "50 % de moins qu’hier (1 000 FCFA)"],
    [0, 1000, "100 % de moins qu’hier (1 000 FCFA)"],
    [1000, 1000, "Autant qu’hier (1 000 FCFA)"],
    [1001, 1000, "Un peu de plus qu’hier (1 000 FCFA)"],
    [3500, 1000, "3 fois plus qu’hier (1 000 FCFA)"],
    [1000, 0, "Rien hier"],
  ])("%i contre %i", (montant, avant, phrase) => {
    expect(lire(comparer(montant, avant, "hier"))).toBe(phrase);
  });

  it("ne fait l'élision que devant « hier »", () => {
    expect(lire(comparer(500, 1000, "le mois d’avant"))).toBe("50 % de moins que le mois d’avant (1 000 FCFA)");
  });
});

it("arrondit le haut du graphique", () => {
  expect([0, 7, 45_000, 100_000, 100_001, 850_000].map(hautDeLAxe)).toEqual([0, 8, 50_000, 100_000, 200_000, 1_000_000]);
  expect([45_000, 1_250_000].map(formaterAxe).map(lire)).toEqual(["45 000", "1,25 M"]);
});

it("écrit le jour", () => {
  expect(formaterJour("2026-12-18")).toBe("ven. 18/12");
});

it("réunit les dernières lignes, sauf s'il n'y en a qu'une", () => {
  const lignes = [5, 4, 3, 2].map((total) => ({ total }));
  expect(garderLesPremieres(lignes, 3)).toEqual({ premieres: lignes, autres: { nombre: 0, total: 0 } });
  expect(garderLesPremieres(lignes, 2)).toEqual({ premieres: lignes.slice(0, 2), autres: { nombre: 2, total: 5 } });
});
