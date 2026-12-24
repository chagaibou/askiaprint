import { expect, test } from "@playwright/test";
import { ajouterPrestation, seConnecter } from "./outils";

test("un reçu avec TVA fait sans internet garde son numéro provisoire et reçoit le définitif", async ({ page, context }) => {
  const copie = `Copie ${Date.now()}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "1000");
  await expect(page.getByRole("status")).toHaveText("À jour");
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.goto("/vendre");
  await page.getByRole("button", { name: copie }).click();
  await expect(page.getByLabel("Ajouter la TVA (18 %)")).not.toBeChecked();
  await page.getByLabel("Ajouter la TVA (18 %)").check();
  await page.getByRole("button", { name: /^Encaisser 1\s180\sFCFA$/ }).click();
  await page.getByRole("link", { name: "Voir le reçu" }).click();

  const recu = page.getByRole("region", { name: "Reçu" });
  await expect(recu).toContainText(/Reçu provisoire T\d+-\d{6}/);
  await expect(recu).toContainText(/Total hors taxe1\s000\sFCFATVA 18 %180\sFCFATotal TTC1\s180\sFCFA/);
  const provisoire = (await recu.textContent())?.match(/T\d+-\d{6}/)?.[0] ?? "";

  // Sur le papier, seul le reçu sort.
  await page.emulateMedia({ media: "print" });
  await expect(recu).toBeVisible();
  await expect(page.getByRole("navigation")).toBeHidden();
  await expect(page.getByRole("button", { name: "Imprimer" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  await context.setOffline(false);
  await expect(recu).toContainText(/Reçu n° \d{6}/);
  await expect(recu).toContainText(`Numéro provisoire : ${provisoire}`);

  // La vente suivante n'a pas de TVA tant qu'on ne la demande pas.
  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: /^Encaisser 1\s000\sFCFA$/ }).click();
  await page.getByRole("link", { name: "Voir le reçu" }).click();
  await expect(recu).toContainText(/Reçu n° \d{6}/);
  await expect(recu).not.toContainText("TVA");
});
