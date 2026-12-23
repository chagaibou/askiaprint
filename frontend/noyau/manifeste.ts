import { CloudUpload, ScrollText } from "lucide-react";
import { EcranEnvois } from "./ecrans/EcranEnvois";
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
  ],
  tuiles: [],
  operations: {},
  journal: { actions: { "session.ouvrir": "s’est connecté(e)" }, champs: {} },
};
