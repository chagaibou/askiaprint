import { ChartColumn } from "lucide-react";
import type { ManifesteModule } from "@/noyau/modules";
import { EcranTableau } from "./EcranTableau";

export const TABLEAU: ManifesteModule = {
  code: "tableau",
  ecrans: [
    {
      chemin: "/tableau",
      // Court : « Tableau de bord » prendrait deux lignes dans le menu du téléphone.
      libelle: "Tableau",
      icone: ChartColumn,
      permission: "tableau.voir",
      composant: EcranTableau,
    },
  ],
  tuiles: [],
  operations: {},
  journal: { actions: {}, champs: {} },
};
