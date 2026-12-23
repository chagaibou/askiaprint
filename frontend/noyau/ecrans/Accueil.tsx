"use client";

import { useSession } from "../session";
import { Titre } from "../ui";

/** Une grille de tuiles : chaque module allumé apporte les siennes. */
export function Accueil() {
  const { moi, modules, peut } = useSession();
  const tuiles = modules.flatMap((module) => module.tuiles).filter((tuile) => peut(tuile.permission));
  return (
    <>
      <Titre>Bonjour {moi.nom}</Titre>
      <div className="grid gap-4 sm:grid-cols-2">
        {tuiles.map(({ code, composant: Composant }) => (
          <Composant key={code} />
        ))}
      </div>
    </>
  );
}
