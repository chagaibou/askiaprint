import { Layers } from "lucide-react";
import type { Schemas } from "@/noyau/api/client";
import { formaterMontant } from "@/noyau/format";
import type { ManifesteModule } from "@/noyau/modules";
import { CONDITIONNEMENTS, type Conditionnement, FAMILLES, NATURES, type Nature, type Saisie, type Unite, UNITES } from "./donnees";
import { EcranStock } from "./EcranStock";
import { TuileStock } from "./TuileStock";

const enNombre = (valeur: unknown) => Number(valeur).toLocaleString("fr-FR");

export const STOCK: ManifesteModule = {
  code: "stock",
  ecrans: [{ chemin: "/stock", libelle: "Stock", icone: Layers, permission: "stock.voir", composant: EcranStock }],
  tuiles: [{ code: "stock.niveaux", permission: "stock.voir", composant: TuileStock }],
  operations: {
    "article.creer": { libelle: ({ donnees }) => `Ajout de l’article ${donnees.nom}` },
    "article.modifier": { libelle: ({ donnees }) => `Modification de l’article ${donnees.nom}` },
    "composition.definir": { libelle: () => "Ce que consomme une prestation" },
    "achat.creer": {
      libelle: ({ donnees }) =>
        `Achat pour le stock, quantité ${enNombre(donnees.quantite)}, ${formaterMontant(Number(donnees.montant))}`,
    },
    "stock.sortir": {
      libelle: ({ donnees }) => `${NATURES[donnees.nature as Nature]} : ${enNombre(donnees.quantite)}`,
    },
    "stock.compter": { libelle: ({ donnees }) => `Comptage du stock : ${enNombre(donnees.quantite)}` },
    "stock.annuler": { libelle: ({ donnees }) => `Annulation d’une saisie de stock : ${donnees.motif}` },
  },
  journal: {
    actions: {
      "article.creer": "a ajouté un article au stock",
      "article.modifier": "a modifié un article du stock",
      "composition.definir": "a réglé ce que consomme une prestation",
      "achat.creer": "a noté un achat pour le stock",
      "stock.sortir": "a noté une sortie de stock",
      "stock.compter": "a compté le stock",
      "stock.annuler": "a annulé une saisie de stock",
    },
    champs: {
      nom: "Nom",
      prestation: "Prestation",
      designation: "Article",
      famille: {
        libelle: "Famille",
        ecrire: (valeur) => FAMILLES.find(({ code }) => code === valeur)?.libelle ?? String(valeur),
      },
      unite: { libelle: "Unité", ecrire: (valeur) => UNITES[valeur as Unite].un },
      conditionnement: { libelle: "Acheté par", ecrire: (valeur) => CONDITIONNEMENTS[valeur as Conditionnement].un },
      feuilles_par_rame: { libelle: "Unités par lot", ecrire: enNombre },
      seuil: { libelle: "Alerte à", ecrire: enNombre },
      actif: { libelle: "En service", ecrire: (valeur) => (valeur ? "oui" : "non") },
      lignes: {
        libelle: "Consomme",
        ecrire: (valeur) =>
          (valeur as Schemas["Composition"]["lignes"])
            .map(({ designation, feuilles, pour }) => `${designation}, ${feuilles} pour ${pour}`)
            .join(" ; "),
      },
      nature: { libelle: "Type", ecrire: (valeur) => NATURES[valeur as Nature] },
      quantite: { libelle: "Quantité", ecrire: enNombre },
      attendu: { libelle: "Attendu", ecrire: enNombre },
      montant: { libelle: "Montant", ecrire: (valeur) => formaterMontant(Number(valeur)) },
      fournisseur: "Fournisseur",
      motif: "Motif",
      annulation: { libelle: "Annulée", ecrire: (valeur) => (valeur as NonNullable<Saisie["annulation"]>).motif },
      // Déjà dans la phrase du journal, ou sans intérêt pour la personne.
      article_id: null,
      boutique_id: null,
      origine: null,
      premier: null,
      cree_le: null,
      par: null,
    },
  },
};
