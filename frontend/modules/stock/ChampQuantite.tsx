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

  const nomUnites = majuscule(UNITES[mesure.unite].plusieurs);
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legende}</legend>
      <div className="grid grid-cols-2 gap-2">
        {enLots && (
          <Champ
            libelle={`${majuscule(CONDITIONNEMENTS[mesure.conditionnement].plusieurs)} de ${par.toLocaleString("fr-FR")}`}
            inputMode="numeric"
            autoComplete="off"
            value={lots}
            onChange={(event) => changer(chiffres(event.target.value), unites)}
            autoFocus={autoFocus}
          />
        )}
        <Champ
          libelle={enLots ? `${nomUnites} en plus` : nomUnites}
          inputMode="numeric"
          autoComplete="off"
          value={unites}
          onChange={(event) => changer(lots, chiffres(event.target.value))}
          autoFocus={autoFocus && !enLots}
        />
      </div>
    </fieldset>
  );
}
