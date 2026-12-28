import { useState } from "react";
import { Champ } from "@/noyau/ui";
import { CONDITIONNEMENTS, estConditionne, majuscule, type Mesure, UNITES } from "./donnees";

const QUANTITE_MAX = 10_000_000; // Même limite que le serveur.
const chiffres = (texte: string) => texte.replace(/\D/g, "");

/** Une quantité comptée en lots et en unités (« 6 rames et 120 feuilles »), rendue en unités. `null` : rien n'est saisi. */
export function ChampQuantite({
  legende,
  mesure,
  depart = null,
  onValeur,
  autoFocus,
}: {
  legende: string;
  mesure: Mesure;
  depart?: number | null;
  onValeur: (quantite: number | null) => void;
  autoFocus?: boolean;
}) {
  const enLots = estConditionne(mesure);
  const par = enLots ? mesure.feuilles_par_rame : 1;
  const [lots, setLots] = useState(depart === null || !enLots ? "" : String(Math.floor(depart / par)));
  const [unites, setUnites] = useState(depart === null ? "" : enLots ? String(depart % par || "") : String(depart));

  function changer(nouveauxLots: string, nouvellesUnites: string) {
    const total = Number(nouveauxLots) * par + Number(nouvellesUnites);
    if (total > QUANTITE_MAX) return;
    setLots(nouveauxLots);
    setUnites(nouvellesUnites);
    onValeur(nouveauxLots === "" && nouvellesUnites === "" ? null : total);
  }

  const unite = UNITES[mesure.unite];
  const lot = CONDITIONNEMENTS[mesure.conditionnement];
  const total = Number(lots) * par + Number(unites);
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legende}</legend>
      <div className="grid grid-cols-2 items-end gap-2">
        {enLots && (
          <Champ
            libelle={`Nombre de ${lot.plusieurs} (1\u00a0${lot.un} = ${par.toLocaleString("fr-FR")} ${unite.plusieurs})`}
            inputMode="numeric"
            autoComplete="off"
            value={lots}
            onChange={(event) => changer(chiffres(event.target.value), unites)}
            autoFocus={autoFocus}
          />
        )}
        <Champ
          libelle={enLots ? `${majuscule(unite.plusieurs)} en plus` : `Nombre de ${unite.plusieurs}`}
          inputMode="numeric"
          autoComplete="off"
          value={unites}
          onChange={(event) => changer(lots, chiffres(event.target.value))}
          autoFocus={autoFocus && !enLots}
        />
      </div>
      {enLots && (lots !== "" || unites !== "") && (
        <p className="mt-1 text-sm text-texte-secondaire" aria-live="polite">
          Total : {total.toLocaleString("fr-FR")} {total > 1 ? unite.plusieurs : unite.un}
        </p>
      )}
    </fieldset>
  );
}
