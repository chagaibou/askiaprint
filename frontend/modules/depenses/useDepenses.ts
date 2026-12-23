import { useLiveQuery } from "dexie-react-hooks";
import { useSession } from "@/noyau/session";
import { projeterDepenses } from "./donnees";

/** Les dépenses des 31 derniers jours, disponibles sans internet. */
export function useDepenses() {
  const { base, moi } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () =>
        projeterDepenses(
          await base.fiches.where("jeu").equals("depenses").toArray(),
          await base.operations.orderBy("ordre").toArray(),
          moi.nom,
        ),
      ),
    [base, moi.nom],
  );
}
