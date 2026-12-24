import { describe, expect, it } from "vitest";
import { projeterPrestations } from "@/modules/catalogue/donnees";
import { calculerMontants, estSousMinimum, estSurLAppareil, numeroRecu, projeterVentes, resumer, saisirChiffres, type Vente } from "@/modules/ventes/donnees";
import { formaterMontant, jourDe } from "@/noyau/format";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";

const prestations = new Map([["p1", { nom: "Photocopie A4", prix_unitaire: 25, prix_minimum: 20 }]]);
const saisie = {
  id: "v1",
  boutique_id: "b",
  mode_paiement: "especes",
  reference_externe: "",
  lignes: [{ prestation_id: "p1", quantite: 40, prix_unitaire: 25 }],
};

function operation(type: string, donnees: Record<string, unknown>, statut: OperationLocale["statut"] = "en_attente") {
  return { id: crypto.randomUUID(), type, version: 1, donnees, cree_le: "2026-12-23T10:00:00Z", statut };
}
const projeter = (fiches: FicheLocale[], operations: OperationLocale[]) =>
  projeterVentes(fiches, operations, "Awa", prestations);
const fiche = (vente: Vente): FicheLocale => ({ jeu: "ventes", id: vente.id, donnees: { ...vente } });

describe("projeterVentes", () => {
  it("montre une vente pas encore envoyée, avec son total", () => {
    const [vente] = projeter([], [operation("vente.creer", saisie)]);
    expect(vente).toMatchObject({ total: 1000, vendeur: "Awa", enAttente: true, annulation: null });
    expect(vente.lignes[0]).toMatchObject({ designation: "Photocopie A4", montant: 1000 });
  });

  it("annule une vente encore dans la file", () => {
    const [vente] = projeter(
      [],
      [operation("vente.creer", saisie), operation("vente.annuler", { id: "v1", motif: "Erreur" })],
    );
    expect(vente.annulation).toMatchObject({ motif: "Erreur", par: "Awa" });
    expect(resumer([vente])).toMatchObject({ total: 0, nombre: 0, annulees: 1 });
  });

  it("ne compte pas deux fois une vente déjà reçue du serveur", () => {
    const [recue] = projeter([], [operation("vente.creer", saisie, "appliquee")]);
    const ventes = projeter([fiche(recue)], [operation("vente.creer", saisie, "appliquee")]);
    expect(ventes).toHaveLength(1);
    expect(ventes[0].enAttente).toBe(false);
  });

  it("oublie une vente ou une annulation refusée", () => {
    expect(projeter([], [operation("vente.creer", saisie, "refusee")])).toEqual([]);
    const [vente] = projeter(
      [],
      [operation("vente.creer", saisie), operation("vente.annuler", { id: "v1", motif: "x" }, "refusee")],
    );
    expect(vente.annulation).toBeNull();
  });
});

it("sépare l'argent reçu par mode de paiement", () => {
  const ventes = projeter(
    [],
    [
      operation("vente.creer", saisie),
      operation("vente.creer", { ...saisie, id: "v2", mode_paiement: "orange_money" }),
    ],
  );
  expect(resumer(ventes).parMode.map((mode) => mode.total)).toEqual([1000, 1000, 0]);
});

it("signale les ventes à un autre prix que le tarif, sans les annulées", () => {
  const moinsCher = { ...saisie, lignes: [{ ...saisie.lignes[0], prix_unitaire: 15 }] };
  const ventes = projeter(
    [],
    [
      operation("vente.creer", saisie),
      operation("vente.creer", { ...moinsCher, id: "v2" }),
      operation("vente.creer", { ...moinsCher, id: "v3" }),
      operation("vente.annuler", { id: "v3", motif: "Erreur" }),
    ],
  );
  expect(ventes[0].lignes[0].prix_catalogue).toBe(25);
  expect(resumer(ventes)).toMatchObject({ total: 1600, prixChanges: 1, ecartTarifs: -400 });
  expect(ventes[0].lignes.map(estSousMinimum)).toEqual([ventes[0].total === 600]);
  expect(estSousMinimum({ prix_unitaire: 1, prix_minimum: null })).toBe(false);
});

it("saisit une quantité au pavé numérique", () => {
  expect(saisirChiffres(1, "4", true, 999_999)).toBe(4);
  expect(saisirChiffres(4, "00", false, 999_999)).toBe(400);
  expect(saisirChiffres(999_999, "1", false, 999_999)).toBe(999_999);
});

it("range les prestations : en vente, puis favoris, puis par nom", () => {
  const prestation = (id: string, nom: string, favori: boolean, actif = true): FicheLocale => ({
    jeu: "prestations",
    id,
    donnees: { id, nom, favori, actif, prix_unitaire: 25, version: 1 },
  });
  const fiches = [
    prestation("1", "Ancienne", true, false),
    prestation("2", "Affiche", false),
    prestation("3", "Reliure", true),
    prestation("4", "Copie", true),
  ];
  expect(projeterPrestations(fiches, []).map((p) => p.nom)).toEqual(["Copie", "Reliure", "Affiche", "Ancienne"]);
});

it("garde sept jours sur l'appareil, à l'heure de Bamako", () => {
  const maintenant = new Date("2026-12-23T00:30:00Z");
  expect(jourDe(maintenant)).toBe("2026-12-23");
  expect(estSurLAppareil("2026-12-17", maintenant)).toBe(true);
  expect(estSurLAppareil("2026-12-16", maintenant)).toBe(false);
});

it("écrit les montants sans coupure de ligne possible", () => {
  expect(formaterMontant(12500)).toMatch(/^12[\u00a0\u202f]500\u00a0FCFA$/);
});

it("ajoute la TVA seulement si elle est demandée, arrondie comme sur le serveur", () => {
  expect(calculerMontants(saisie.lignes, 0)).toEqual({ horsTaxe: 1000, tva: 0, total: 1000 });
  expect(calculerMontants([{ quantite: 41, prix_unitaire: 25 }], 18)).toEqual({ horsTaxe: 1025, tva: 185, total: 1210 });
  const ventes = projeter(
    [],
    [
      operation("vente.creer", { ...saisie, taux_tva: 18 }),
      operation("vente.creer", { ...saisie, id: "v2", taux_tva: 0 }),
      operation("vente.creer", { ...saisie, id: "v3", taux_tva: 18 }),
      operation("vente.annuler", { id: "v3", motif: "Erreur" }),
    ],
  );
  expect(resumer(ventes)).toMatchObject({ total: 2180, tva: 180 });
});

it("montre le numéro provisoire, puis le définitif", () => {
  const creation = operation("vente.creer", { ...saisie, numero_appareil: 12 });
  const [vente] = projeterVentes([], [creation], "Awa", prestations, "T2");
  expect(numeroRecu(vente)).toBe("Reçu provisoire T2-000012");
  const [recue] = projeter([fiche({ ...vente, numero: 45 })], [creation]);
  expect(numeroRecu(recue)).toBe("Reçu n° 000045");
  expect(recue.numero_provisoire).toBe("T2-000012");
});
