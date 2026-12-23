import { describe, expect, it } from "vitest";
import { aExpliquer, type Caisse, caisseOuverte, lignesEnEcart, projeterCaisses, totalSorti } from "@/modules/caisse/donnees";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

const vente = (id: string, quantite: number, mode_paiement = "especes") => ({
  id,
  boutique_id: "b",
  mode_paiement,
  reference_externe: "",
  lignes: [{ prestation_id: "p1", quantite, prix_unitaire: 100 }],
});
const ouverture = { id: "c1", boutique_id: "b", fond: 10_000 };
const cloture = (especes: number, explication = "") => ({
  id: "c1",
  comptes: [{ moyen: "especes", montant: especes }],
  explication,
});

/** `heure` : l'heure de la saisie, le 23 décembre 2026. */
function operation(
  type: string,
  heure: number,
  donnees: Record<string, unknown>,
  statut: OperationLocale["statut"] = "en_attente",
): OperationLocale {
  const cree_le = new Date(Date.UTC(2026, 11, 23, heure)).toISOString();
  return { id: crypto.randomUUID(), type, version: 1, donnees, cree_le, statut };
}
const projeter = (operations: OperationLocale[], fiches: FicheLocale[] = [], ventes: FicheLocale[] = []) =>
  projeterCaisses(fiches, ventes, [], operations, "Awa");
const attendus = (caisse: Caisse) => Object.fromEntries(caisse.lignes.map((l) => [l.moyen, l.attendu]));
const fiche = ({ ...caisse }: Caisse): FicheLocale => ({ jeu: "caisses", id: caisse.id, donnees: caisse });

describe("projeterCaisses", () => {
  it("tient une journée entière sans internet", () => {
    const [caisse] = projeter([
      operation("caisse.ouvrir", 8, ouverture),
      operation("vente.creer", 9, vente("v1", 50)),
      operation("vente.creer", 10, vente("v2", 20, "orange_money")),
      operation("vente.creer", 11, vente("v3", 5)),
      operation("vente.annuler", 12, { id: "v3", motif: "Erreur" }),
      operation("caisse.cloturer", 18, cloture(14_500, "Monnaie mal rendue")),
    ]);
    expect(attendus(caisse)).toEqual({ especes: 15_000, orange_money: 2_000, moov_money: 0 });
    // Orange Money n'a pas été compté : c'est un écart, pas un oubli silencieux.
    expect(lignesEnEcart(caisse).map(({ moyen, ecart }) => [moyen, ecart])).toEqual([
      ["especes", -500],
      ["orange_money", -2_000],
    ]);
    expect(caisse).toMatchObject({ enAttente: true, cloture: { par: "Awa" } });
    expect(caisse.explications).toHaveLength(1);
  });

  it("ajoute aux chiffres du serveur seulement ce qu'il n'a pas encore reçu", () => {
    // Le serveur a déjà compté 3 000 FCFA venus d'autres appareils.
    const [ouverte] = projeter([operation("caisse.ouvrir", 8, ouverture)]);
    const recue = { ...ouverte, lignes: ouverte.lignes.map((l) => ({ ...l, attendu: l.attendu + 3_000 })) };
    const [caisse] = projeter(
      [operation("vente.creer", 9, vente("v1", 10)), operation("vente.creer", 9, vente("v2", 10), "refusee")],
      [fiche(recue)],
    );
    expect(attendus(caisse).especes).toBe(14_000);
    expect(caisse.enAttente).toBe(false);
  });

  it("déduit les dépenses et l'argent remis, même sans internet", () => {
    const depense = (id: string, montant: number, champs = {}) => ({
      id,
      boutique_id: "b",
      categorie: "toner",
      origine: "especes",
      montant,
      description: "",
      ...champs,
    });
    const [caisse] = projeter([
      operation("caisse.ouvrir", 8, ouverture),
      operation("vente.creer", 9, vente("v1", 50)),
      operation("depense.creer", 10, depense("d1", 4_000)),
      operation("depense.creer", 11, depense("d2", 6_000, { categorie: "remise" })),
      operation("depense.creer", 12, depense("d3", 900)),
      operation("depense.annuler", 13, { id: "d3", motif: "Erreur" }),
      operation("depense.creer", 14, depense("d4", 50_000, { origine: "hors_caisse" })),
      operation("depense.creer", 14, depense("d5", 700), "refusee"),
      operation("caisse.cloturer", 18, cloture(5_000)),
      operation("depense.creer", 19, depense("d6", 300)),
    ]);
    expect(attendus(caisse).especes).toBe(5_000);
    expect(totalSorti(caisse.lignes)).toBe(10_000);
    expect(lignesEnEcart(caisse)).toEqual([]);
    expect(caisse.caisse_fermee).toEqual({ nombre: 1, montant: -300 });
  });

  it("lit une caisse gardée sur l'appareil avant le module Dépenses", () => {
    const [ouverte] = projeter([operation("caisse.ouvrir", 8, ouverture)]);
    // JSON efface les champs `undefined`.
    const lignes = ouverte.lignes.map((ligne) => ({ ...ligne, sorti: undefined }));
    const ancienne = JSON.parse(JSON.stringify({ ...ouverte, lignes })) as Caisse;
    expect(totalSorti(projeter([], [fiche(ancienne)])[0].lignes)).toBe(0);
  });

  it("met à part les ventes faites caisse fermée", () => {
    const [caisse] = projeter([
      operation("vente.creer", 7, vente("v0", 1)),
      operation("caisse.ouvrir", 8, ouverture),
      operation("caisse.cloturer", 18, cloture(10_000)),
      operation("vente.creer", 19, vente("v1", 3)),
    ]);
    expect(lignesEnEcart(caisse)).toEqual([]);
    expect(caisse.caisse_fermee).toEqual({ nombre: 1, montant: 300 });
  });

  it("oublie une ouverture ou une clôture refusée", () => {
    expect(projeter([operation("caisse.ouvrir", 8, ouverture, "refusee")])).toEqual([]);
    const caisses = projeter([
      operation("caisse.ouvrir", 8, ouverture),
      operation("caisse.cloturer", 18, cloture(0), "refusee"),
    ]);
    expect(caisseOuverte(caisses, "b")?.id).toBe("c1");
    expect(caisseOuverte(caisses, "autre")).toBeUndefined();
  });

  it("demande une explication tant qu'il n'y en a pas", () => {
    const jour = [operation("caisse.ouvrir", 8, ouverture), operation("caisse.cloturer", 18, cloture(9_000))];
    expect(aExpliquer(projeter(jour)[0])).toBe(true);
    const expliquee = projeter([...jour, operation("caisse.expliquer", 19, { id: "c1", motif: "Toner" })]);
    expect(aExpliquer(expliquee[0])).toBe(false);
  });
});
