import { NOYAU } from "@/noyau/manifeste";
import type { ManifesteModule } from "@/noyau/modules";
import { CAISSE } from "./caisse/manifeste";
import { CATALOGUE } from "./catalogue/manifeste";
import { CLIENTS } from "./clients/manifeste";
import { DEPENSES } from "./depenses/manifeste";
import { STOCK } from "./stock/manifeste";
import { TABLEAU } from "./tableau/manifeste";
import { VENTES } from "./ventes/manifeste";

/** Ajouter un module = ajouter une ligne ici. */
export const MODULES: ManifesteModule[] = [TABLEAU, VENTES, DEPENSES, CAISSE, STOCK, CATALOGUE, CLIENTS, NOYAU];

export function cheminsDesModules(): string[] {
  return MODULES.flatMap((module) => module.ecrans.map((ecran) => ecran.chemin));
}
