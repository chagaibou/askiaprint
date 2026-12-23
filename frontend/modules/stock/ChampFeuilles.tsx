import { useState } from "react";
import { Champ } from "@/noyau/ui";

const FEUILLES_MAX = 10_000_000; // Même limite que le serveur.
const enNombre = (texte: string) => Number(texte.replace(/\D/g, ""));

/** Une quantité comptée en rames et en feuilles, rendue en feuilles. `null` : rien n'est saisi. */
export function ChampFeuilles({
  legende,
  parRame,
  depart = null,
  onValeur,
  autoFocus,
}: {
  legende: string;
  parRame: number;
  depart?: number | null;
  onValeur: (feuilles: number | null) => void;
  autoFocus?: boolean;
}) {
  const [rames, setRames] = useState(depart === null ? "" : String(Math.floor(depart / parRame)));
  const [feuilles, setFeuilles] = useState(depart === null ? "" : String(depart % parRame || ""));

  function changer(nouvellesRames: string, nouvellesFeuilles: string) {
    const total = enNombre(nouvellesRames) * parRame + enNombre(nouvellesFeuilles);
    if (total > FEUILLES_MAX) return;
    setRames(nouvellesRames);
    setFeuilles(nouvellesFeuilles);
    onValeur(nouvellesRames === "" && nouvellesFeuilles === "" ? null : total);
  }

  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legende}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Champ
          libelle={`Rames de ${parRame.toLocaleString("fr-FR")}`}
          inputMode="numeric"
          autoComplete="off"
          value={rames}
          onChange={(event) => changer(event.target.value.replace(/\D/g, ""), feuilles)}
          autoFocus={autoFocus}
        />
        <Champ
          libelle="Feuilles en plus"
          inputMode="numeric"
          autoComplete="off"
          value={feuilles}
          onChange={(event) => changer(rames, event.target.value.replace(/\D/g, ""))}
        />
      </div>
    </fieldset>
  );
}
