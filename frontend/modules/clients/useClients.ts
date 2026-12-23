import { useLiveQuery } from "dexie-react-hooks";
import { useSession } from "@/noyau/session";
import { projeterClients } from "./donnees";

export function useClients() {
  const { base } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () =>
        projeterClients(
          await base.fiches.where("jeu").equals("clients").toArray(),
          await base.operations.orderBy("ordre").toArray(),
        ),
      ),
    [base],
  );
}
