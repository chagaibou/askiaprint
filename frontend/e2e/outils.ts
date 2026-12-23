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

export async function ajouterPrestation(page: Page, nom: string, prix: string) {
  await page.getByRole("link", { name: "Tarifs", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByLabel("Nom").fill(nom);
  await page.getByLabel("Prix à l’unité, en FCFA").fill(prix);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: nom })).toBeVisible();
  await expect(page.getByRole("button", { name: nom })).not.toContainText("En attente");
}
