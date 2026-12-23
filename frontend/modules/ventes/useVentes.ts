import { useLiveQuery } from "dexie-react-hooks";
import { projeterPrestations } from "@/modules/catalogue/donnees";
import { jourDe } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { projeterVentes } from "./donnees";

/** Les ventes d'un des sept derniers jours, disponibles sans internet. */
export function useVentesDuJour(jour: string) {
  const { base, moi } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () => {
        const operations = await base.operations.orderBy("ordre").toArray();
        const prestations = projeterPrestations(
          await base.fiches.where("jeu").equals("prestations").toArray(),
          operations,
        );
        const ventes = projeterVentes(
          await base.fiches.where("jeu").equals("ventes").toArray(),
          operations,
          moi.nom,
          new Map(prestations.map((prestation) => [prestation.id, prestation])),
        );
        return ventes.filter((vente) => jourDe(vente.cree_le) === jour);
      }),
    [base, moi.nom, jour],
  );
}
