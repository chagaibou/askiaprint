import { expect, test } from "@playwright/test";
import { seConnecter } from "./outils";

test("le vendeur change le prix sans internet, et cela se voit dans les ventes", async ({ page, context }) => {
  const copie = `Copie ${Date.now()}`;
  await seConnecter(page);
  await page.getByRole("link", { name: "Tarifs", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByLabel("Nom").fill(copie);
  await page.getByLabel("Prix à l’unité, en FCFA").fill("25");
  await page.getByLabel("Prix minimum (facultatif)").fill("10");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("À jour");

  await context.setOffline(true);
  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await page.getByRole("button", { name: "00", exact: true }).click();
  await page.getByLabel(`Prix de ${copie}`).click();
  await page.getByRole("button", { name: "1", exact: true }).click();
  await page.getByRole("button", { name: "5", exact: true }).click();
  await expect(page.getByLabel(`Quantité de ${copie}`)).toHaveValue("200");
  await expect(page.getByText(/^Tarif : 25\sFCFA$/)).toBeVisible();
  await page.getByRole("button", { name: /^Encaisser 3\s000\sFCFA$/ }).click();

  await page.getByRole("link", { name: "Ventes", exact: true }).click();
  const vente = page.getByRole("listitem").filter({ hasText: "FCFA" }).filter({ hasText: `200 × ${copie}` }).first();
  await expect(vente).toContainText(/à 15\sFCFA au lieu de 25\sFCFA/);
  await expect(vente).toContainText("En attente");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await expect(vente).not.toContainText("En attente");
  await expect(vente).toContainText(/à 15\sFCFA au lieu de 25\sFCFA/);
  await page.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByText(/200 × .* à 15\sFCFA \(tarif 25\sFCFA\)/).first()).toBeVisible();

  // Le tarif, lui, n'a pas bougé.
  await page.getByRole("link", { name: "Tarifs", exact: true }).click();
  await expect(page.getByRole("button", { name: copie })).toContainText(/25\sFCFA/);

  // Un gérant ne peut pas descendre sous le minimum.
  await page.route("**/api/v1/moi", async (route) => {
    const reponse = await route.fetch();
    const moi = await reponse.json();
    const permissions = moi.permissions.filter((code: string) => code !== "ventes.sous_minimum");
    await route.fulfill({ response: reponse, json: { ...moi, permissions } });
  });
  const profil = page.waitForResponse("**/api/v1/moi");
  await page.goto("/vendre");
  await profil;
  await page.getByRole("button", { name: copie }).click();
  await page.getByLabel(`Prix de ${copie}`).click();
  await page.getByRole("button", { name: "9", exact: true }).click();
  await expect(page.getByText(/Prix minimum : 10\sFCFA/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Encaisser/ })).toBeDisabled();
  await page.getByRole("button", { name: "Effacer" }).click();
  await page.getByRole("button", { name: "1", exact: true }).click();
  await page.getByRole("button", { name: "0", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Encaisser 10\sFCFA$/ })).toBeEnabled();
});
