import { expect, test } from "@playwright/test";
import { ajouterPrestation, seConnecter } from "./outils";

test("le propriétaire voit une vente à prix changé dans son tableau de bord", async ({ page, context }) => {
  const copie = `Affiche ${Date.now()}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "500");

  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await page.getByLabel(`Prix de ${copie}`).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await page.getByRole("button", { name: "00", exact: true }).click();
  await page.getByRole("button", { name: /^Encaisser 800\sFCFA$/ }).click();
  await expect(page.getByRole("status")).toHaveText("À jour");

  await page.getByRole("link", { name: "Tableau", exact: true }).click();
  await page.getByRole("button", { name: "Voir le détail : Prix changés" }).click();
  const vente = page.getByRole("listitem").filter({ hasText: `2 × ${copie}` }).last();
  await expect(vente).toContainText(/à 400\sFCFA au lieu de 500\sFCFA/);

  await page.getByRole("button", { name: "7 jours" }).click();
  await expect(page.getByRole("group", { name: "Ventes par jour" }).getByRole("button")).toHaveCount(7);

  // Sans internet, les derniers chiffres restent, avec leur heure.
  await context.setOffline(true);
  await page.getByRole("button", { name: "Ce mois" }).click();
  await expect(page.getByText("Le tableau de bord se consulte avec une connexion internet.")).toBeVisible();
  await page.getByRole("button", { name: "7 jours" }).click();
  await expect(page.getByText(/Ces chiffres datent du/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/Ces chiffres datent du/)).toBeHidden();
});
