import { useLiveQuery } from "dexie-react-hooks";
import { useSession } from "@/noyau/session";
import { projeterCaisses } from "./donnees";

/** Les caisses du dernier mois, disponibles sans internet. */
export function useCaisses() {
  const { base, moi } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () =>
        projeterCaisses(
          await base.fiches.where("jeu").equals("caisses").toArray(),
          await base.fiches.where("jeu").equals("ventes").toArray(),
          await base.fiches.where("jeu").equals("depenses").toArray(),
          await base.operations.orderBy("ordre").toArray(),
          moi.nom,
        ),
      ),
    [base, moi.nom],
  );
}
