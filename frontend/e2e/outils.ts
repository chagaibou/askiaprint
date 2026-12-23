import { expect, type Page } from "@playwright/test";

const identifiant = process.env.E2E_IDENTIFIANT ?? "demo";
const motDePasse = process.env.E2E_MOT_DE_PASSE ?? "encre-cyan-42";

export async function seConnecter(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Téléphone ou e-mail").fill(identifiant);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour/ })).toBeVisible();
}
