import { expect, type Page, test } from "@playwright/test";

const identifiant = process.env.E2E_IDENTIFIANT ?? "demo";
const motDePasse = process.env.E2E_MOT_DE_PASSE ?? "encre-cyan-42";

async function seConnecter(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Téléphone ou e-mail").fill(identifiant);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour/ })).toBeVisible();
}

async function ajouterClient(page: Page, nom: string) {
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByLabel("Nom").fill(nom);
  await page.getByLabel("Téléphone").fill("76 12 34 56");
  await page.getByRole("button", { name: "Enregistrer" }).click();
}

test("un client saisi sans internet arrive au serveur au retour du réseau", async ({ page, context, browser }) => {
  const nom = `Awa ${Date.now()}`;
  await seConnecter(page);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/clients"); // l'application s'ouvre même sans réseau
  await ajouterClient(page, nom);
  await expect(page.getByRole("button", { name: nom })).toContainText("En attente");
  await expect(page.getByRole("status")).toHaveText("Hors ligne · 1 en attente");
  await page.reload();
  await expect(page.getByRole("button", { name: nom })).toBeVisible();
  await page.getByRole("link", { name: "Envois", exact: true }).click();
  await expect(page.getByText(`Ajout du client ${nom}`)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "appareil T" }).first()).toContainText(`Nom : ${nom}`);

  const autreAppareil = await (await browser.newContext()).newPage();
  await seConnecter(autreAppareil);
  await autreAppareil.getByRole("link", { name: "Clients", exact: true }).click();
  await expect(autreAppareil.getByRole("button", { name: nom })).toBeVisible();
});

test("un conflit entre deux appareils est signalé puis corrigé", async ({ page, context, browser }) => {
  const nom = `Moussa ${Date.now()}`;
  await seConnecter(page);
  await page.getByRole("link", { name: "Clients", exact: true }).click();
  await ajouterClient(page, nom);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Clients", exact: true }).click();
  await expect(autre.getByRole("button", { name: nom })).toBeVisible();

  const noter = async (cible: Page, note: string) => {
    await cible.getByRole("button", { name: nom }).click();
    await cible.getByLabel("Note").fill(note);
    await cible.getByRole("button", { name: "Enregistrer" }).click();
  };
  await context.setOffline(true);
  await noter(page, "saisi hors ligne");
  await noter(autre, "saisi en ligne");
  await expect(autre.getByRole("button", { name: nom })).toContainText("saisi en ligne");
  await expect(autre.getByRole("button", { name: nom })).not.toContainText("En attente");
  await context.setOffline(false);

  await expect(page.getByRole("status")).toHaveText("1 à corriger");
  await page.getByRole("status").click();
  await expect(page.getByText("Cette fiche a été modifiée entre-temps")).toBeVisible();
  await page.getByRole("link", { name: "Corriger" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: nom })).toContainText("saisi hors ligne");
  await expect(page.getByRole("status")).toHaveText("À jour");
});
