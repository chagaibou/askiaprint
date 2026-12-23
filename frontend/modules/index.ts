import { NOYAU } from "@/noyau/manifeste";
import type { ManifesteModule } from "@/noyau/modules";
import { CATALOGUE } from "./catalogue/manifeste";
import { CLIENTS } from "./clients/manifeste";
import { VENTES } from "./ventes/manifeste";

/** Ajouter un module = ajouter une ligne ici. */
export const MODULES: ManifesteModule[] = [VENTES, CATALOGUE, CLIENTS, NOYAU];

export function cheminsDesModules(): string[] {
  return MODULES.flatMap((module) => module.ecrans.map((ecran) => ecran.chemin));
}
