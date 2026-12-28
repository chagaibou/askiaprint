import { expect, test } from "@playwright/test";
import { seConnecter } from "./outils";

test("une erreur imprévue est envoyée au serveur, même survenue hors ligne", async ({ page, context }) => {
  await seConnecter(page);
  await expect(page.getByRole("status")).toHaveText("À jour");
  await context.setOffline(true);
  await page.evaluate(() => setTimeout(() => { throw new Error("panne d'essai"); }));
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("askiaprint.erreurs")))
    .toContain("panne d'essai");

  const envoi = page.waitForResponse("**/api/v1/erreurs");
  await context.setOffline(false);
  expect((await envoi).status()).toBe(204);
});

test("un écran en panne le dit en français et propose de réessayer", async ({ page }) => {
  await seConnecter(page);
  await page.evaluate(() => localStorage.setItem("askiaprint.moi", "{"));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Un problème est survenu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
});
