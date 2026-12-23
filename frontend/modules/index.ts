import { NOYAU } from "@/noyau/manifeste";
import type { ManifesteModule } from "@/noyau/modules";
import { CLIENTS } from "./clients/manifeste";

/** Ajouter un module = ajouter une ligne ici. */
export const MODULES: ManifesteModule[] = [CLIENTS, NOYAU];

export function cheminsDesModules(): string[] {
  return MODULES.flatMap((module) => module.ecrans.map((ecran) => ecran.chemin));
}
