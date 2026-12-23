"use client";

import { useCallback, useEffect, useState } from "react";
import { api, HorsLigne, type Schemas } from "../api/client";
import { formaterDate } from "../format";
import { useSession } from "../session";
import { Bouton, Carte, Titre, Vide } from "../ui";

type Entree = Schemas["EntreeAudit"];

/** Le journal reste sur le serveur : c'est la preuve, il n'est jamais copié sur l'appareil. */
export function EcranJournal() {
  const { modules } = useSession();
  const actions = Object.assign({}, ...modules.map((module) => module.journal.actions));
  const champs = Object.assign({}, ...modules.map((module) => module.journal.champs));
  const [entrees, setEntrees] = useState<Entree[]>([]);
  const [suivante, setSuivante] = useState<number | null>(null);
  const [message, setMessage] = useState("Chargement…");

  const charger = useCallback(async (page: number) => {
    try {
      const { data } = await api.GET("/api/v1/journal", { params: { query: { page } } });
      if (!data) return setMessage("Le journal n’a pas pu être chargé.");
      setEntrees((avant) => {
        const connues = new Set(avant.map((entree) => entree.id));
        return [...avant, ...data.entrees.filter((entree) => !connues.has(entree.id))];
      });
      setSuivante(data.suivante);
      setMessage(data.entrees.length ? "" : "Aucune action pour le moment.");
    } catch (erreur) {
      if (!(erreur instanceof HorsLigne)) throw erreur;
      setMessage("Le journal se consulte avec une connexion internet.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void charger(1);
  }, [charger]);

  return (
    <>
      <Titre>Journal</Titre>
      {message && <Vide>{message}</Vide>}
      {entrees.length > 0 && (
        <Carte bordABord>
          <ul className="divide-y divide-trait">
            {entrees.map((entree) => (
              <li key={entree.id} className="p-4">
                <p>
                  <span className="font-medium">{entree.acteur_nom}</span> {actions[entree.action] ?? entree.action}
                </p>
                <Changements avant={entree.avant} apres={entree.apres} libelles={champs} />
                <p className="text-sm text-texte-secondaire">
                  {formaterDate(entree.survenu_le)}
                  {entree.appareil && ` · appareil ${entree.appareil}`}
                </p>
              </li>
            ))}
          </ul>
        </Carte>
      )}
      {suivante && (
        <Bouton variante="secondaire" className="mt-4 w-full" onClick={() => void charger(suivante)}>
          Voir plus ancien
        </Bouton>
      )}
    </>
  );
}

function Changements({
  avant,
  apres,
  libelles,
}: {
  avant: unknown;
  apres: unknown;
  libelles: Record<string, string>;
}) {
  const ancien = (avant ?? {}) as Record<string, unknown>;
  const nouveau = (apres ?? {}) as Record<string, unknown>;
  const champs = Object.keys(nouveau).filter(
    (champ) => !["id", "version"].includes(champ) && (nouveau[champ] || "") !== (ancien[champ] || ""),
  );
  return (
    <ul className="text-sm">
      {champs.map((champ) => (
        <li key={champ}>
          {libelles[champ] ?? champ} : {ancien[champ] ? <s>{String(ancien[champ])}</s> : null} {String(nouveau[champ] || "(vide)")}
        </li>
      ))}
    </ul>
  );
}
