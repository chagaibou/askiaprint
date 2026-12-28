import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { OperationLocale } from "./local/base";

export interface Ecran {
  chemin: string;
  libelle: string;
  icone: LucideIcon;
  /** Aucune permission : visible par toute personne connectée. */
  permission?: string;
  /** Ouvert par un lien, sans prendre de place dans le menu. */
  horsMenu?: boolean;
  composant: ComponentType;
}

export interface Tuile {
  code: string;
  permission?: string;
  composant: ComponentType;
}

export interface DescriptionOperation {
  /** Phrase simple pour le caissier : « Ajout du client Awa Traoré ». */
  libelle: (operation: OperationLocale) => string;
  /** Écran où refaire une saisie refusée par le serveur. */
  lienCorrection?: (operation: OperationLocale) => string;
}

/** Ce qu'un module apporte à l'application. Le pendant de `manifeste.py` côté serveur. */
export interface ManifesteModule {
  code: string;
  ecrans: Ecran[];
  tuiles: Tuile[];
  operations: Record<string, DescriptionOperation>;
  /** Traduit les actions et les champs du journal en français courant. */
  journal: { actions: Record<string, string>; champs: Record<string, ChampJournal> };
}

/** Un libellé, ou un libellé et la façon d'écrire la valeur, ou `null` pour ne rien montrer. */
export type ChampJournal = string | { libelle: string; ecrire: (valeur: unknown) => string } | null;
