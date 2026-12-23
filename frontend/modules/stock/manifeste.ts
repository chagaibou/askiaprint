import { Layers } from "lucide-react";
import type { Schemas } from "@/noyau/api/client";
import { formaterMontant } from "@/noyau/format";
import type { ManifesteModule } from "@/noyau/modules";
import { NATURES, type Nature, type Saisie } from "./donnees";
import { EcranStock } from "./EcranStock";
import { TuileStock } from "./TuileStock";

const enFeuilles = (valeur: unknown) => `${Number(valeur).toLocaleString("fr-FR")} feuilles`;

export const STOCK: ManifesteModule = {
  code: "stock",
  ecrans: [{ chemin: "/stock", libelle: "Stock", icone: Layers, permission: "stock.voir", composant: EcranStock }],
  tuiles: [{ code: "stock.niveaux", permission: "stock.voir", composant: TuileStock }],
  operations: {
    "article.creer": { libelle: ({ donnees }) => `Ajout du papier ${donnees.nom}` },
    "article.modifier": { libelle: ({ donnees }) => `Modification du papier ${donnees.nom}` },
    "composition.definir": { libelle: () => "Papier utilisé par une prestation" },
    "achat.creer": {
      libelle: ({ donnees }) =>
        `Achat de papier : ${enFeuilles(donnees.quantite)}, ${formaterMontant(Number(donnees.montant))}`,
    },
    "stock.sortir": {
      libelle: ({ donnees }) => `${NATURES[donnees.nature as Nature]} : ${enFeuilles(donnees.quantite)}`,
    },
    "stock.compter": { libelle: ({ donnees }) => `Comptage du papier : ${enFeuilles(donnees.quantite)}` },
    "stock.annuler": { libelle: ({ donnees }) => `Annulation d’une saisie de stock : ${donnees.motif}` },
  },
  journal: {
    actions: {
      "article.creer": "a ajouté un papier",
      "article.modifier": "a modifié un papier",
      "composition.definir": "a réglé le papier d’une prestation",
      "achat.creer": "a noté un achat de papier",
      "stock.sortir": "a sorti du papier",
      "stock.compter": "a compté le papier",
      "stock.annuler": "a annulé une saisie de stock",
    },
    champs: {
      nom: "Nom",
      prestation: "Prestation",
      designation: "Papier",
      feuilles_par_rame: { libelle: "Feuilles par rame", ecrire: String },
      seuil: { libelle: "Alerte à", ecrire: enFeuilles },
      actif: { libelle: "En service", ecrire: (valeur) => (valeur ? "oui" : "non") },
      lignes: {
        libelle: "Papier",
        ecrire: (valeur) =>
          (valeur as Schemas["Composition"]["lignes"])
            .map(({ designation, feuilles, pour }) => `${designation}, ${feuilles} feuille(s) pour ${pour}`)
            .join(" ; "),
      },
      nature: { libelle: "Type", ecrire: (valeur) => NATURES[valeur as Nature] },
      quantite: { libelle: "Quantité", ecrire: enFeuilles },
      attendu: { libelle: "Attendu", ecrire: enFeuilles },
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
