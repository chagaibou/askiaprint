import { expect, type Page, test } from "@playwright/test";
import { seConnecter } from "./outils";

async function ajouterPrestation(page: Page, nom: string, prix: string) {
  await page.getByRole("link", { name: "Tarifs", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByLabel("Nom").fill(nom);
  await page.getByLabel("Prix à l’unité, en FCFA").fill(prix);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: nom })).toBeVisible();
}

test("une vente et son annulation faites sans internet arrivent au serveur", async ({ page, context, browser }) => {
  const copie = `Copie ${Date.now()}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "25");
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/vendre");
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await page.getByRole("button", { name: "0", exact: true }).click();
  await expect(page.getByLabel(`Quantité de ${copie}`)).toHaveValue("40");
  await page.getByRole("button", { name: "Orange Money" }).click();
  await page.getByLabel("Numéro de transaction").fill("OM-123");
  await page.getByRole("button", { name: /^Encaisser 1\s000\sFCFA$/ }).click();
  await expect(page.getByText(/Vente enregistrée : 1\s000\sFCFA, Orange Money/)).toBeVisible();

  // Une deuxième vente, annulée avant même d'être envoyée.
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: /^Encaisser 25\sFCFA$/ }).click();
  await page.getByRole("link", { name: "Ventes", exact: true }).click();
  const erreur = page.getByRole("listitem").filter({ hasText: `1 × ${copie}` }).filter({ hasText: "Espèces" });
  await erreur.getByRole("button", { name: "Annuler cette vente" }).click();
  await page.getByLabel("Motif").fill("Client parti");
  await page.getByRole("button", { name: "Annuler la vente" }).click();
  await expect(erreur).toContainText("Annulée par Demo : Client parti");
  await expect(page.getByRole("status")).toHaveText("Hors ligne · 3 en attente");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");

  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Ventes", exact: true }).click();
  const recue = autre.getByRole("listitem").filter({ hasText: `40 × ${copie}` }).filter({ hasText: "OM-123" });
  await expect(recue).toContainText(/1\s000\sFCFA/);
  await expect(recue).not.toContainText("En attente");
  await expect(
    autre.getByRole("listitem").filter({ hasText: `1 × ${copie}` }).filter({ hasText: "Client parti" }),
  ).toBeVisible();
  await autre.getByRole("link", { name: "Journal" }).click();
  await expect(autre.getByText(`Détail : 40 × ${copie}`)).toBeVisible();
});

test("une vente refusée se reprend sans rien ressaisir", async ({ page }) => {
  const copie = `Copie ${Date.now()}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "50");
  await expect(page.getByRole("status")).toHaveText("À jour");

  // Le serveur refuse la première vente reçue, puis répond normalement.
  await page.route(
    "**/api/v1/synchronisation/operations",
    async (route) => {
      const [{ id }] = route.request().postDataJSON().operations;
      await route.fulfill({ json: { resultats: [{ id, statut: "refusee", motif: "Refus simulé." }] } });
    },
    { times: 1 },
  );
  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "3", exact: true }).click();
  await page.getByRole("button", { name: /^Encaisser/ }).click();
  await expect(page.getByRole("status")).toHaveText("1 à corriger");

  await page.getByRole("status").click();
  await expect(page.getByText("Refus simulé.")).toBeVisible();
  await page.getByRole("link", { name: "Corriger" }).click();
  await expect(page.getByLabel(`Quantité de ${copie}`)).toHaveValue("3");
  await page.getByRole("button", { name: /^Encaisser 150\sFCFA$/ }).click();
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.getByRole("link", { name: "Ventes", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `3 × ${copie}` }).first()).toBeVisible();
});
