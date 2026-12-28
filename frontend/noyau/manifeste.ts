import { CloudUpload, ScrollText, Store } from "lucide-react";
import { EcranEnvois } from "./ecrans/EcranEnvois";
import { EcranImprimerie } from "./ecrans/EcranImprimerie";
import { EcranJournal } from "./ecrans/EcranJournal";
import type { ManifesteModule } from "./modules";

export const NOYAU: ManifesteModule = {
  code: "noyau",
  ecrans: [
    { chemin: "/envois", libelle: "Envois", icone: CloudUpload, composant: EcranEnvois },
    {
      chemin: "/journal",
      libelle: "Journal",
      icone: ScrollText,
      permission: "audit.voir",
      composant: EcranJournal,
    },
    {
      chemin: "/imprimerie",
      libelle: "Imprimerie",
      icone: Store,
      permission: "imprimerie.gerer",
      composant: EcranImprimerie,
    },
  ],
  tuiles: [],
  operations: {
    "imprimerie.modifier": {
      libelle: () => "Modification du nom ou des coordonnées de l’imprimerie",
      lienCorrection: (operation) => `/imprimerie?reprendre=${operation.id}`,
    },
  },
  journal: {
    actions: {
      "session.ouvrir": "s’est connecté(e)",
      "imprimerie.modifier": "a modifié les informations de l’imprimerie",
    },
    champs: { nom: "Nom", adresse: "Adresse", telephone: "Téléphone" },
  },
};
