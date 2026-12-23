import { useLiveQuery } from "dexie-react-hooks";
import { useSession } from "@/noyau/session";
import { projeterPrestations } from "./donnees";

/** Toutes les prestations, y compris celles retirées de la vente (`actif` à faux). */
export function usePrestations() {
  const { base } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () =>
        projeterPrestations(
          await base.fiches.where("jeu").equals("prestations").toArray(),
          await base.operations.orderBy("ordre").toArray(),
        ),
      ),
    [base],
  );
}
