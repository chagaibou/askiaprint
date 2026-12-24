import { useLiveQuery } from "dexie-react-hooks";
import { projeterPrestations } from "@/modules/catalogue/donnees";
import { jourDe } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { projeterVentes } from "./donnees";

/** Les ventes des sept derniers jours, disponibles sans internet. */
export function useVentes() {
  const { base, moi } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, base.meta, async () => {
        const operations = await base.operations.orderBy("ordre").toArray();
        const prestations = projeterPrestations(
          await base.fiches.where("jeu").equals("prestations").toArray(),
          operations,
        );
        const appareil = (await base.meta.get("appareil"))?.valeur as string | undefined;
        return projeterVentes(
          await base.fiches.where("jeu").equals("ventes").toArray(),
          operations,
          moi.nom,
          new Map(prestations.map((prestation) => [prestation.id, prestation])),
          appareil,
        );
      }),
    [base, moi.nom],
  );
}

export function useVentesDuJour(jour: string) {
  return useVentes()?.filter((vente) => jourDe(vente.cree_le) === jour);
}
