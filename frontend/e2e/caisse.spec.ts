import { expect, type Page, test } from "@playwright/test";
import { ajouterPrestation, seConnecter } from "./outils";

async function ouvrirLaCaisse(page: Page, fond: string) {
  await page.getByLabel("Espèces dans la caisse").fill(fond);
  await page.getByRole("button", { name: "Ouvrir la caisse" }).click();
  await expect(page.getByRole("heading", { name: "Reçu depuis l’ouverture" })).toBeVisible();
}

test("une journée de caisse sans internet, avec un écart expliqué", async ({ page, context, browser }) => {
  const suffixe = Date.now();
  const copie = `Copie ${suffixe}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "500");
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/caisse");
  await ouvrirLaCaisse(page, "10000");

  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await page.getByRole("button", { name: /^Encaisser 2\s000\sFCFA$/ }).click();
  await expect(page.getByText(/Vente enregistrée/)).toBeVisible();

  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  await expect(page.getByRole("main")).toContainText(/2\s000\sFCFA/);
  await page.getByRole("button", { name: "Clôturer la caisse" }).click();
  await page.getByLabel("Espèces dans la caisse").fill("11500");
  await page.getByRole("button", { name: "Comparer avec les ventes" }).click();
  await expect(page.getByText(/il manque 500\sFCFA/)).toBeVisible();
  // Pas de clôture sans explication.
  await page.getByRole("button", { name: "Clôturer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Clôturer la caisse" })).toBeVisible();
  await page.getByLabel("Pourquoi cet écart").fill(`Monnaie ${suffixe}`);
  await page.getByRole("button", { name: "Clôturer", exact: true }).click();
  await expect(page.getByText("Caisse fermée", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Hors ligne · 3 en attente");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");

  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Caisse", exact: true }).click();
  const recue = autre.getByRole("listitem").filter({ hasText: `Monnaie ${suffixe}` });
  await expect(recue).toContainText(/Espèces : il manque 500\sFCFA/);
  await expect(recue).not.toContainText("En attente");
  await autre.getByRole("link", { name: "Journal" }).click();
  await expect(autre.getByText(/Compté :\s+Espèces 11\s500\sFCFA \(il manque 500\sFCFA\)/).first()).toBeVisible();
});

test("la vente d'un téléphone hors ligne corrige une caisse déjà clôturée", async ({ page, context, browser }) => {
  const suffixe = Date.now();
  const copie = `Copie ${suffixe}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "700");
  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  await ouvrirLaCaisse(page, "5000");
  // L'ouverture est arrivée au serveur : l'autre appareil la recevra.
  await expect(page.getByText("Ouverte", { exact: true })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);

  // Ce téléphone perd le réseau et vend ; l'argent est dans le tiroir.
  await context.setOffline(true);
  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: /^Encaisser 700\sFCFA$/ }).click();
  await expect(page.getByText(/Vente enregistrée/)).toBeVisible();

  // Un autre appareil clôture sans connaître cette vente.
  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Caisse", exact: true }).click();
  await autre.getByRole("button", { name: "Clôturer la caisse" }).click();
  await autre.getByLabel("Espèces dans la caisse").fill("5700");
  await autre.getByRole("button", { name: "Comparer avec les ventes" }).click();
  await expect(autre.getByText(/700\sFCFA en trop/)).toBeVisible();
  await autre.getByLabel("Pourquoi cet écart").fill(`Je ne sais pas ${suffixe}`);
  await autre.getByRole("button", { name: "Clôturer", exact: true }).click();
  // La clôture doit arriver au serveur avant la vente : « À jour » peut dater d'avant le clic.
  const cloture = autre.getByRole("listitem").filter({ hasText: `Je ne sais pas ${suffixe}` });
  await expect(cloture).toBeVisible();
  await expect(cloture).not.toContainText("En attente");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  const corrigee = page.getByRole("listitem").filter({ hasText: `Je ne sais pas ${suffixe}` });
  await expect(corrigee).toContainText("Caisse juste");
  await expect(corrigee).toContainText("1 opération reçue après la clôture");
});
