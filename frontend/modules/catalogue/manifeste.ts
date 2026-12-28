import { Tags } from "lucide-react";
import { formaterMontant } from "@/noyau/format";
import type { OperationLocale } from "@/noyau/local/base";
import type { ManifesteModule } from "@/noyau/modules";
import { EcranTarifs } from "./EcranTarifs";

const lienCorrection = (operation: OperationLocale) => `/tarifs?reprendre=${operation.id}`;
const ouiNon = (valeur: unknown) => (valeur ? "oui" : "non");

export const CATALOGUE: ManifesteModule = {
  code: "catalogue",
  ecrans: [
    {
      chemin: "/tarifs",
      libelle: "Tarifs",
      icone: Tags,
      permission: "catalogue.consulter",
      composant: EcranTarifs,
    },
  ],
  tuiles: [],
  operations: {
    "prestation.creer": { libelle: ({ donnees }) => `Ajout de la prestation ${donnees.nom}`, lienCorrection },
    "prestation.modifier": {
      libelle: ({ donnees }) => `Modification de la prestation ${donnees.nom}`,
      lienCorrection,
    },
  },
  journal: {
    actions: {
      "prestation.creer": "a ajouté une prestation",
      "prestation.modifier": "a modifié une prestation",
    },
    champs: {
      nom: "Nom",
      prix_unitaire: { libelle: "Prix", ecrire: (valeur) => formaterMontant(Number(valeur)) },
      prix_minimum: { libelle: "Prix minimum", ecrire: (valeur) => formaterMontant(Number(valeur)) },
      favori: { libelle: "Favori", ecrire: ouiNon },
      actif: { libelle: "En vente", ecrire: ouiNon },
    },
  },
};
