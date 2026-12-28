import { useLiveQuery } from "dexie-react-hooks";
import type { Schemas } from "./api/client";
import type { FicheLocale, OperationLocale } from "./local/base";
import { projeterFiches } from "./local/projection";
import { useSession } from "./session";

export type SaisieImprimerie = Schemas["ImprimerieModifierRequest"];
export type Imprimerie = SaisieImprimerie & { id: string };

/** La fiche du serveur, avec un changement fait ici et pas encore envoyé. */
export function projeterImprimerie(fiches: FicheLocale[], operations: OperationLocale[], id: string) {
  // Une modification ne cite pas l'imprimerie : c'est toujours celle de la personne connectée.
  const siennes = operations.map((operation) => ({ ...operation, donnees: { ...operation.donnees, id } }));
  const types = { creer: "", modifier: "imprimerie.modifier" };
  return projeterFiches<Imprimerie>(fiches, siennes, types).find((imprimerie) => imprimerie.id === id) ?? null;
}

/** `undefined` : lecture en cours. `null` : pas encore reçue sur cet appareil. */
export function useImprimerie() {
  const { base, moi } = useSession();
  return useLiveQuery(
    () =>
      base.transaction("r", base.fiches, base.operations, async () =>
        projeterImprimerie(
          await base.fiches.where("jeu").equals("imprimerie").toArray(),
          await base.operations.orderBy("ordre").toArray(),
          moi.organisation.id,
        ),
      ),
    [base, moi.organisation.id],
  );
}
