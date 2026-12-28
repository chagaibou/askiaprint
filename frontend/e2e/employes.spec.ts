import { expect, test } from "@playwright/test";
import { ajouterPrestation, seConnecter } from "./outils";

test("un vendeur ajouté par le propriétaire vend et tient la caisse, sans voir le reste", async ({ page, browser }) => {
  const suffixe = Date.now();
  const nom = `Awa ${suffixe}`;
  const telephone = String(suffixe).slice(-10);
  const copie = `Copie ${suffixe}`;
  await seConnecter(page);
  await ajouterPrestation(page, copie, "500");

  await page.getByRole("link", { name: "Employés", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByLabel("Nom").fill(nom);
  await page.getByLabel(/^Téléphone/).fill(telephone);
  await expect(page.getByRole("radio", { name: "Vendeur" })).toBeChecked();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  const provisoire = (await page.getByTestId("mot-de-passe").textContent()) ?? "";
  await page.getByRole("button", { name: "C’est noté" }).click();
  const fiche = page.getByRole("button", { name: nom });
  await expect(fiche).toContainText("Mot de passe à choisir");

  // Awa se connecte sur son téléphone et choisit son mot de passe.
  const awa = await (await browser.newContext()).newPage();
  const connecter = async (motDePasse: string) => {
    await awa.goto("/connexion");
    await awa.getByLabel("Téléphone ou e-mail").fill(telephone);
    await awa.getByLabel("Mot de passe").fill(motDePasse);
    await awa.getByRole("button", { name: "Se connecter" }).click();
  };
  await connecter(provisoire);
  await expect(awa.getByRole("heading", { name: `Bienvenue ${nom}` })).toBeVisible();
  await awa.getByLabel("Nouveau mot de passe").fill("papier-bleu-7");
  await awa.getByLabel("Encore une fois").fill("papier-bleu-7");
  await awa.getByRole("button", { name: "Enregistrer" }).click();
  await expect(awa.getByRole("heading", { name: `Bonjour ${nom}` })).toBeVisible();

  // Elle ne voit que la vente et la caisse.
  await expect(awa.getByRole("navigation", { name: "Menu" }).getByRole("link")).toHaveText([
    "Accueil",
    "Vendre",
    "Ventes",
    "Caisse",
    "Envois",
  ]);
  await awa.goto("/depenses");
  await expect(awa.getByText("Ton rôle ne donne pas accès à cet écran.")).toBeVisible();

  await awa.getByRole("link", { name: "Caisse", exact: true }).click();
  await awa.getByLabel("Espèces dans la caisse").fill("1000");
  await awa.getByRole("button", { name: "Ouvrir la caisse" }).click();
  await expect(awa.getByText("Ouverte", { exact: true })).toBeVisible();

  await awa.getByRole("link", { name: "Vendre", exact: true }).click();
  await awa.getByRole("button", { name: copie }).click();
  await awa.getByRole("button", { name: /^Encaisser 500\sFCFA$/ }).click();
  await awa.getByRole("link", { name: "Ventes", exact: true }).click();
  const vente = awa.getByRole("listitem").filter({ hasText: copie }).filter({ hasText: nom }).first();
  await expect(vente).toContainText(nom);
  await expect(vente).not.toContainText("En attente");

  // Elle annule sa vente, avec un motif, mais pas celle du propriétaire.
  await page.getByRole("link", { name: "Vendre", exact: true }).click();
  await page.getByRole("button", { name: copie }).click();
  await page.getByRole("button", { name: "3", exact: true }).click();
  await page.getByRole("button", { name: /^Encaisser 1\s500\sFCFA$/ }).click();
  await expect(page.getByRole("status").first()).toHaveText("À jour");
  await vente.getByRole("button", { name: "Annuler cette vente" }).click();
  await awa.getByLabel("Motif").fill("Client parti");
  await awa.getByRole("button", { name: "Annuler la vente" }).click();
  await expect(awa.getByText(new RegExp(`Annulée par ${nom} le .* : Client parti`))).toBeVisible();
  await awa.reload();
  const duPatron = awa.getByRole("listitem").filter({ hasText: `3 × ${copie}` }).first();
  await expect(duPatron).toBeVisible();
  await expect(duPatron.getByRole("button", { name: "Annuler cette vente" })).toHaveCount(0);

  // Elle compte et clôture, sans voir l'argent attendu ni l'écart. Le propriétaire les voit.
  await awa.getByRole("link", { name: "Caisse", exact: true }).click();
  await awa.getByRole("button", { name: "Clôturer la caisse" }).click();
  await awa.getByLabel("Espèces dans la caisse").fill("2000");
  await awa.getByRole("button", { name: "Clôturer", exact: true }).click();
  await expect(awa.getByText("Caisse fermée", { exact: true })).toBeVisible();
  await expect(awa.getByRole("main")).not.toContainText(/manque|en trop|Attendu/);
  // « À jour » peut dater d'avant le clic : on regarde ce qui reste à envoyer.
  await awa.getByRole("link", { name: "Envois", exact: true }).click();
  await expect(awa.getByText("Tout est enregistré sur le serveur.")).toBeVisible();
  await page.goto("/caisse");
  await expect(page.getByRole("listitem").filter({ hasText: `Par ${nom}` }).first()).toContainText(/il manque 500\sFCFA/);

  // Elle part : son compte est désactivé, sa vente reste à son nom.
  await page.goto("/employes");
  await expect(fiche).toContainText("Actif");
  await fiche.click();
  await page.getByRole("button", { name: "Désactiver le compte" }).click();
  await page.getByRole("button", { name: "Désactiver", exact: true }).click();
  await expect(fiche).toContainText("Désactivé");
  await awa.reload();
  await expect(awa).toHaveURL(/connexion/);
  await connecter("papier-bleu-7");
  await expect(awa.getByText("Identifiant ou mot de passe incorrect.")).toBeVisible();

  await page.getByRole("link", { name: "Ventes", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Client parti" }).first()).toContainText(nom);
  await page.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "a désactivé un employé" }).first()).toContainText(nom);
});
