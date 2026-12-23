import { HandCoins } from "lucide-react";
import { formaterMontant } from "@/noyau/format";
import type { ManifesteModule } from "@/noyau/modules";
import { type Depense, libelleCategorie, libelleOrigine } from "./donnees";
import { EcranDepenses } from "./EcranDepenses";
import { TuileDepenses } from "./TuileDepenses";

export const DEPENSES: ManifesteModule = {
  code: "depenses",
  ecrans: [
    {
      chemin: "/depenses",
      libelle: "Dépenses",
      icone: HandCoins,
      permission: "depenses.voir",
      composant: EcranDepenses,
    },
  ],
  tuiles: [{ code: "depenses.jour", permission: "depenses.voir", composant: TuileDepenses }],
  operations: {
    "depense.creer": {
      libelle: ({ donnees }) => `${libelleCategorie(donnees.categorie)} : ${formaterMontant(Number(donnees.montant))}`,
    },
    "depense.annuler": { libelle: ({ donnees }) => `Annulation d’une dépense : ${donnees.motif}` },
  },
  journal: {
    actions: {
      "depense.creer": "a noté une sortie d’argent",
      "depense.annuler": "a annulé une sortie d’argent",
    },
    champs: {
      categorie: { libelle: "Pour", ecrire: libelleCategorie },
      montant: { libelle: "Montant", ecrire: (valeur) => formaterMontant(Number(valeur)) },
      origine: { libelle: "Argent pris", ecrire: libelleOrigine },
      description: "Précision",
      annulation: { libelle: "Motif", ecrire: (valeur) => (valeur as NonNullable<Depense["annulation"]>).motif },
      // Déjà dans la phrase du journal, ou sans intérêt pour la personne.
      boutique_id: null,
      cree_le: null,
      par: null,
      source_type: null,
      source_id: null,
    },
  },
};
