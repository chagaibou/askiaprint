import { describe, expect, it } from "vitest";
import { projeterCaisses } from "@/modules/caisse/donnees";
import { projeterDepenses } from "@/modules/depenses/donnees";
import { decrireEcart, ecartComptage, etatStock, estSuivi, formaterQuantite, type Mesure, projeterStock } from "@/modules/stock/donnees";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

const heure = (h: number) => new Date(Date.UTC(2026, 11, 23, h)).toISOString();
const operation = (
  type: string,
  h: number,
  donnees: Record<string, unknown>,
  statut: OperationLocale["statut"] = "en_attente",
): OperationLocale => ({ id: crypto.randomUUID(), type, version: 1, donnees, cree_le: heure(h), statut });

const fiche = (jeu: string, donnees: { id: string } & Record<string, unknown>): FicheLocale => ({ jeu, id: donnees.id, donnees });
const article = (feuilles: number, compte_le: string | null = heure(8)) =>
  fiche("stock_articles", {
    id: "a4",
    nom: "A4",
    feuilles_par_rame: 500,
    seuil: 500,
    actif: true,
    version: 1,
    niveaux: [{ boutique_id: "b", feuilles, compte_le }],
  });
const compositions = [
  fiche("stock_compositions", { id: "p1", version: 1, lignes: [{ article_id: "a4", designation: "A4", feuilles: 1, pour: 2 }] }),
];

const lieu = { boutique_id: "b", article_id: "a4" };
const vente = (id: string, quantite: number) => ({
  id,
  boutique_id: "b",
  mode_paiement: "especes",
  reference_externe: "",
  lignes: [{ prestation_id: "p1", quantite, prix_unitaire: 25 }],
});
const achat = {
  id: "s1",
  ...lieu,
  quantite: 1_000,
  montant: 5_000,
  fournisseur: "",
  depense: { id: "d1", categorie: "papier", origine: "especes", description: "A4, 2 rames" },
};

const projeter = (operations: OperationLocale[], articles = [article(1_000)], saisies: FicheLocale[] = []) =>
  projeterStock({ articles, compositions, saisies, ventes: [] }, operations, "Awa", "b");
const niveau = (...arguments_: Parameters<typeof projeter>) => projeter(...arguments_).articles[0].feuilles;

describe("projeterStock", () => {
  it("sort le papier des ventes d'ici, arrondi à la feuille, et le remet si on annule", () => {
    const vendue = operation("vente.creer", 10, vente("v1", 5));
    expect(niveau([vendue])).toBe(997);
    expect(niveau([vendue, operation("vente.annuler", 11, { id: "v1", motif: "Erreur" })])).toBe(1_000);
    expect(niveau([{ ...vendue, statut: "refusee" }])).toBe(1_000);
  });

  it("ne compte pas une vente faite avant un comptage arrivé d'un autre téléphone", () => {
    expect(niveau([operation("vente.creer", 7, vente("v1", 100))])).toBe(1_000);
  });

  it("compare un comptage à ce qui était attendu, puis repart de lui", () => {
    const stock = projeter([
      operation("achat.creer", 9, achat),
      operation("stock.sortir", 10, { id: "s2", ...lieu, nature: "perte", quantite: 20, motif: "" }),
      operation("stock.compter", 11, { id: "s3", ...lieu, quantite: 1_900, motif: "" }),
      operation("vente.creer", 12, vente("v1", 10)),
    ]);
    expect(stock.saisies.map(({ id }) => id)).toEqual(["s3", "s2", "s1"]);
    expect(ecartComptage(stock.saisies[0])).toBe(-80);
    expect(stock.articles[0].feuilles).toBe(1_895);
  });

  it("annuler un comptage rend l'ancien niveau, sans perdre ce qui a suivi", () => {
    const operations = [
      operation("stock.compter", 11, { id: "s3", ...lieu, quantite: 10, motif: "" }),
      operation("vente.creer", 12, vente("v1", 10)),
      operation("stock.annuler", 13, { id: "s3", motif: "Erreur" }),
    ];
    expect(niveau(operations)).toBe(995);
  });

  it("un papier ajouté sans internet a son stock de départ", () => {
    const { articles, saisies } = projeter(
      [
        operation("article.creer", 9, { id: "a4", nom: "A4", feuilles_par_rame: 500, seuil: null, actif: true }),
        operation("stock.compter", 9, { id: "s1", ...lieu, quantite: 700, motif: "" }),
      ],
      [],
    );
    expect(articles[0]).toMatchObject({ feuilles: 700, enAttente: true });
    expect([saisies[0].premier, ecartComptage(saisies[0])]).toEqual([true, null]);
  });

  it("garde le niveau quand on modifie la fiche", () => {
    const modification = { id: "a4", nom: "A4 blanc", feuilles_par_rame: 500, seuil: 1_000, actif: true, version: 1 };
    const [papier] = projeter([operation("article.modifier", 9, modification)]).articles;
    expect(papier).toMatchObject({ nom: "A4 blanc", feuilles: 1_000 });
    expect(etatStock(papier)).toBe("bas");
  });
});

describe("un achat sans internet", () => {
  const annulation = operation("stock.annuler", 11, { id: "s1", motif: "Erreur" });
  const caisse = (operations: OperationLocale[]) =>
    projeterCaisses(
      [],
      [],
      [],
      [operation("caisse.ouvrir", 8, { id: "c1", boutique_id: "b", fond: 20_000 }), ...operations],
      "Awa",
    )[0].lignes[0];

  it("est une dépense, et sort de la caisse une seule fois", () => {
    const operations = [operation("achat.creer", 9, achat)];
    expect(projeterDepenses([], operations, "Awa")).toMatchObject([
      { id: "d1", montant: 5_000, categorie: "papier", source_type: "achat", source_id: "s1", annulation: null },
    ]);
    expect(caisse(operations)).toMatchObject({ attendu: 15_000, sorti: 5_000 });
  });

  it("emporte sa dépense quand on l'annule", () => {
    const operations = [operation("achat.creer", 9, achat), annulation];
    expect(projeterDepenses([], operations, "Awa")[0].annulation).toMatchObject({ motif: "Erreur" });
    expect(caisse(operations)).toMatchObject({ attendu: 20_000, sorti: 0 });
    expect(niveau(operations)).toBe(1_000);
  });

  it("ne touche ni aux dépenses ni à la caisse s'il est déjà noté", () => {
    const operations = [operation("achat.creer", 9, { ...achat, depense: null })];
    expect(projeterDepenses([], [...operations, annulation], "Awa")).toEqual([]);
    expect(caisse(operations)).toMatchObject({ attendu: 20_000 });
  });
});

it("écrit les quantités dans l'unité de l'article", () => {
  const a4: Mesure = { unite: "feuille", conditionnement: "rame", feuilles_par_rame: 500 };
  const anneau: Mesure = { unite: "piece", conditionnement: "boite", feuilles_par_rame: 100 };
  const colle: Mesure = { unite: "tube", conditionnement: "unite", feuilles_par_rame: 1 };
  expect(formaterQuantite(3_120, a4)).toBe("6 rames et 120 feuilles");
  expect(formaterQuantite(500, a4)).toBe("1 rame");
  expect(formaterQuantite(0, a4)).toBe("0 feuille");
  expect(formaterQuantite(-40, a4)).toBe("-40 feuilles");
  expect(formaterQuantite(205, anneau)).toBe("2 boîtes et 5 pièces");
  expect(formaterQuantite(3, colle)).toBe("3 tubes");
  expect([-1, 0, 500].map((ecart) => decrireEcart(ecart, a4, true))).toEqual([
    "Manque 1 feuille",
    "Stock juste",
    "1 rame en trop",
  ]);
  // Personne ne dit quand un tube est fini : la baisse n'est pas un manque.
  expect(decrireEcart(-2, colle, false)).toBe("Utilisé : 2 tubes");
});

it("une reliure sort ses plastiques et son anneau, la colle reste à compter", () => {
  const creer = (id: string, unite: string) =>
    operation("article.creer", 8, { id, nom: id, famille: "reliure", unite, conditionnement: "boite", feuilles_par_rame: 100, seuil: null, actif: true });
  const lignes = [
    { article_id: "plastique", feuilles: 2, pour: 1 },
    { article_id: "anneau", feuilles: 1, pour: 1 },
  ];
  const stock = projeter(
    [
      creer("plastique", "piece"),
      creer("anneau", "piece"),
      creer("colle", "tube"),
      operation("composition.definir", 9, { id: "p1", version: 1, lignes }),
      operation("vente.creer", 10, vente("v1", 3)),
    ],
    [],
  );
  expect(stock.articles.map((article) => [article.id, article.feuilles, estSuivi(article, stock)])).toEqual([
    ["anneau", -3, true],
    ["colle", 0, false],
    ["plastique", -6, true],
  ]);
});

it("lit comme du papier une fiche reçue avant les autres articles", () => {
  expect(projeter([]).articles[0]).toMatchObject({ famille: "papier", unite: "feuille", conditionnement: "rame" });
});
