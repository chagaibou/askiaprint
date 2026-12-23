import { expect, test } from "@playwright/test";
import { ajouterPrestation, seConnecter } from "./outils";

test("acheter, vendre et compter du papier sans internet garde stock, dépenses et caisse d'accord", async ({
  page,
  context,
  browser,
}) => {
  const suffixe = Date.now();
  const papier = `A4 ${suffixe}`;
  const copie = `Copie ${suffixe}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "25");
  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  await page.getByLabel("Espèces dans la caisse").fill("50000");
  await page.getByRole("button", { name: "Ouvrir la caisse" }).click();
  await expect(page.getByRole("heading", { name: "Reçu depuis l’ouverture" })).toBeVisible();

  // Un papier, avec deux rames au départ, et la prestation qui le consomme.
  await page.getByRole("link", { name: "Stock", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByLabel("Nom").fill(papier);
  await page.getByRole("group", { name: "Papier présent maintenant" }).getByLabel("Rames de 500").fill("2");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: papier })).toContainText("2 rames");
  await page.getByRole("button", { name: /^(Régler|Voir)$/ }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: papier, exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: copie })).toContainText(`${papier} : 1 feuille`);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/stock");
  await page.getByRole("button", { name: papier }).click();
  await page.getByRole("button", { name: "Noter un achat" }).click();
  await page.getByLabel("Rames de 500").fill("10");
  await page.getByLabel("Prix total, en FCFA").fill("25000");
  await expect(page.getByText(/Soit 2\s500\sFCFA la rame/)).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("12 rames", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await page.getByRole("button", { name: "0", exact: true }).click();
  await page.getByRole("button", { name: /^Encaisser/ }).click();
  await expect(page.getByText(/Vente enregistrée/)).toBeVisible();

  // L'achat est déjà une dépense, sortie de la caisse une seule fois : 50 000 + 1 000 - 25 000.
  await page.getByRole("link", { name: "Dépenses", exact: true }).click();
  const depense = page.getByRole("listitem").filter({ hasText: papier });
  await expect(depense).toHaveCount(1);
  await expect(depense).toContainText("annule l’achat dans « Stock »");
  await expect(depense.getByRole("button", { name: "Annuler" })).toHaveCount(0);
  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  await expect(page.getByText(/Dépensé ou remis au propriétaire : 25\s000\sFCFA/)).toBeVisible();
  await page.getByRole("button", { name: "Clôturer la caisse" }).click();
  await page.getByLabel("Espèces dans la caisse").fill("26000");
  await page.getByRole("button", { name: "Comparer avec les ventes" }).click();
  await expect(page.getByText("Caisse juste")).toBeVisible();
  await page.getByRole("button", { name: "Clôturer", exact: true }).click();

  // 6 000 - 40 = 5 960 feuilles attendues, 5 950 comptées.
  await page.getByRole("link", { name: "Stock", exact: true }).click();
  await page.getByRole("button", { name: papier }).click();
  await page.getByRole("button", { name: "Compter", exact: true }).click();
  await page.getByLabel("Rames de 500").fill("11");
  await page.getByLabel("Feuilles en plus").fill("450");
  await page.getByRole("button", { name: "Comparer" }).click();
  await expect(page.getByText("Manque 10 feuilles")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer le comptage" }).click();
  await expect(page.getByText("11 rames et 450 feuilles").first()).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Hors ligne · 4 en attente");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");

  // Un autre appareil reçoit la même chose, calculée par le serveur.
  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Stock", exact: true }).click();
  await expect(autre.getByRole("button", { name: papier })).toContainText("11 rames et 450 feuilles");
  await autre.getByRole("button", { name: papier }).click();
  await expect(autre.getByRole("listitem").filter({ hasText: "Comptage" }).first()).toContainText("Manque 10 feuilles");
  const achat = autre.getByRole("listitem").filter({ hasText: "Achat" });
  await expect(achat).toContainText(/25\s000\sFCFA · Espèces/);

  // Annuler l'achat annule sa dépense. Le comptage, lui, reste le point de départ.
  await achat.getByRole("button", { name: "Annuler" }).click();
  await autre.getByLabel("Motif").fill("Saisi deux fois");
  await autre.getByRole("button", { name: "Confirmer l’annulation" }).click();
  await expect(achat).toContainText("Annulé par Demo : Saisi deux fois");
  await expect(autre.getByRole("status")).toHaveText("À jour");
  await expect(autre.getByText("11 rames et 450 feuilles").first()).toBeVisible();
  await autre.getByRole("link", { name: "Dépenses", exact: true }).click();
  await expect(autre.getByRole("listitem").filter({ hasText: papier })).toContainText("Annulée par");
});
