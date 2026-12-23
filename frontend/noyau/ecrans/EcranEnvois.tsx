"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { formaterDate } from "../format";
import type { OperationLocale } from "../local/base";
import { useSession } from "../session";
import { Bouton, Carte, Statut, Titre, Vide } from "../ui";

export function EcranEnvois() {
  const { base, modules, synchroniserMaintenant } = useSession();
  const operations = useLiveQuery(
    () => base.operations.where("statut").anyOf("en_attente", "refusee").sortBy("ordre"),
    [base],
  );
  const descriptions = Object.assign({}, ...modules.map((module) => module.operations));

  async function retirer(operation: OperationLocale) {
    await base.operations.where("id").equals(operation.id).delete();
  }

  return (
    <>
      <Titre
        action={
          <Bouton variante="secondaire" onClick={() => void synchroniserMaintenant()}>
            Envoyer maintenant
          </Bouton>
        }
      >
        Envois
      </Titre>
      {operations?.length === 0 && <Vide>Tout est enregistré sur le serveur.</Vide>}
      <ul className="space-y-3">
        {operations?.map((operation) => {
          const description = descriptions[operation.type];
          const lien = description?.lienCorrection?.(operation);
          return (
            <Carte key={operation.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{description?.libelle(operation) ?? operation.type}</p>
                {operation.statut === "refusee" ? (
                  <Statut ton="alerte">Refusé</Statut>
                ) : (
                  <Statut ton="attente">En attente</Statut>
                )}
              </div>
              <p className="text-sm text-texte-secondaire">{formaterDate(operation.cree_le)}</p>
              {operation.statut === "refusee" && (
                <>
                  <p className="mt-2">{operation.motif}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {lien && (
                      <Link
                        href={lien}
                        className="inline-flex min-h-12 items-center rounded-lg bg-primaire px-4 font-medium text-white"
                      >
                        Corriger
                      </Link>
                    )}
                    <Bouton variante="secondaire" onClick={() => void retirer(operation)}>
                      Abandonner cette saisie
                    </Bouton>
                  </div>
                </>
              )}
            </Carte>
          );
        })}
      </ul>
    </>
  );
}
