import { useLiveQuery } from "dexie-react-hooks";
import { useSession } from "@/noyau/session";
import { projeterStock } from "./donnees";

/** Les articles, leur niveau et les saisies du dernier mois, disponibles sans internet. */
export function useStock() {
  const { base, moi } = useSession();
  const boutique = moi.boutiques[0].id;
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () => {
        const lire = (jeu: string) => base.fiches.where("jeu").equals(jeu).toArray();
        return projeterStock(
          {
            articles: await lire("stock_articles"),
            compositions: await lire("stock_compositions"),
            saisies: await lire("stock_saisies"),
            ventes: await lire("ventes"),
          },
          await base.operations.orderBy("ordre").toArray(),
          moi.nom,
          boutique,
        );
      }),
    [base, moi.nom, boutique],
  );
}
