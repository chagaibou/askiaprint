import { expect, test } from "@playwright/test";
import { ajouterPrestation, seConnecter } from "./outils";

test("les coordonnées saisies sans internet s'impriment sur le reçu, ici et ailleurs", async ({ page, context, browser }) => {
  const copie = `Copie ${Date.now()}`;
  const adresse = `Hamdallaye, rue ${Date.now()}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "25");
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/imprimerie");
  await page.getByLabel("Adresse").fill(adresse);
  await page.getByLabel("Téléphone").fill("76 12 34 56");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("C’est enregistré.")).toBeVisible();

  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: /^Encaisser/ }).click();
  await page.getByRole("link", { name: "Voir le reçu" }).click();
  const recu = page.getByRole("region", { name: "Reçu" });
  await expect(recu).toContainText(adresse);
  await expect(recu).toContainText("Tél. 76 12 34 56");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await expect(recu).toContainText(adresse);

  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Ventes", exact: true }).click();
  await autre
    .getByRole("listitem")
    .filter({ hasText: copie })
    .getByRole("button", { name: /^Reçu n°/ })
    .click();
  await expect(autre.getByRole("region", { name: "Reçu" })).toContainText(adresse);
});
