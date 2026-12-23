import { expect, test } from "@playwright/test";
import { seConnecter } from "./outils";

test("un achat et une remise au propriétaire, sans internet, laissent la caisse juste", async ({ page, context, browser }) => {
  const suffixe = Date.now();
  await seConnecter(page);
  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  await page.getByLabel("Espèces dans la caisse").fill("50000");
  await page.getByRole("button", { name: "Ouvrir la caisse" }).click();
  await expect(page.getByRole("heading", { name: "Reçu depuis l’ouverture" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/depenses");
  const noter = async (montant: string, precision: string, choix: string) => {
    await page.getByRole("button", { name: "Ajouter" }).click();
    await page.getByRole("button", { name: choix, exact: true }).click();
    await page.getByLabel("Montant, en FCFA").fill(montant);
    await page.getByLabel("Précision").fill(precision);
    await page.getByRole("button", { name: "Enregistrer" }).click();
  };
  await noter("15000", `Toner ${suffixe}`, "Toner et encre");
  const toner = page.getByRole("listitem").filter({ hasText: `Toner ${suffixe}` });
  await expect(toner).toContainText(/15\s000\sFCFA/);
  await expect(toner).toContainText("En attente");
  await noter("20000", `Remise ${suffixe}`, "Remis au propriétaire");
  await noter("900", `Erreur ${suffixe}`, "Transport");
  const erreur = page.getByRole("listitem").filter({ hasText: `Erreur ${suffixe}` });
  await erreur.getByRole("button", { name: "Annuler" }).click();
  await page.getByLabel("Motif").fill("Saisie deux fois");
  await page.getByRole("button", { name: "Confirmer l’annulation" }).click();
  await expect(erreur).toContainText("Annulée par");

  // 50 000 - 15 000 - 20 000 : la caisse le sait déjà, hors ligne.
  await page.getByRole("link", { name: "Caisse", exact: true }).click();
  await expect(page.getByText(/Dépensé ou remis au propriétaire : 35\s000\sFCFA/)).toBeVisible();
  await page.getByRole("button", { name: "Clôturer la caisse" }).click();
  await page.getByLabel("Espèces dans la caisse").fill("15000");
  await page.getByRole("button", { name: "Comparer avec les ventes" }).click();
  await expect(page.getByText("Caisse juste")).toBeVisible();
  await expect(page.getByText(/35\s000\sFCFA dépensés ou remis au propriétaire, déjà déduits/)).toBeVisible();
  await page.getByRole("button", { name: "Clôturer", exact: true }).click();
  await expect(page.getByText("Caisse fermée", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Hors ligne · 5 en attente");

  await context.setOffline(false);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await expect(page.getByRole("listitem").filter({ hasText: /15\s000\sFCFA en espèces/ }).first()).toContainText("Caisse juste");

  // Un autre appareil reçoit tout du serveur.
  const autre = await (await browser.newContext()).newPage();
  await seConnecter(autre);
  await autre.getByRole("link", { name: "Dépenses", exact: true }).click();
  const recue = autre.getByRole("listitem").filter({ hasText: `Toner ${suffixe}` });
  await expect(recue).toContainText(/15\s000\sFCFA/);
  await expect(recue).not.toContainText("En attente");
  await autre.getByRole("button", { name: "Mois précédent" }).click();
  // Demandé au serveur, qui répond.
  await expect(autre.getByText("Aucune dépense ce mois-là.")).toBeVisible();
});
