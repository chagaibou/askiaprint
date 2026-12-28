"use client";

import Link from "next/link";
import { formaterDate } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Carte } from "@/noyau/ui";
import { aExpliquer, caisseOuverte } from "./donnees";
import { Ecarts } from "./Ecart";
import { useCaisses } from "./useCaisses";

export function TuileCaisse() {
  const { moi, peut } = useSession();
  const caisses = useCaisses();
  if (!caisses) return null;
  const ouverte = caisseOuverte(caisses, moi.boutiques[0].id);
  const derniere = caisses.find((caisse) => caisse.cloture);
  return (
    <Carte>
      <h2 className="text-sm text-texte-secondaire">Caisse</h2>
      <p className="text-3xl font-semibold">{ouverte ? "Ouverte" : "Fermée"}</p>
      {ouverte && (
        <p className="text-sm text-texte-secondaire">
          Par {ouverte.ouverture.par}, le {formaterDate(ouverte.ouverture.le)}
        </p>
      )}
      {derniere?.cloture && (
        <div className="mt-2">
          <p className="text-sm text-texte-secondaire">Dernière clôture, le {formaterDate(derniere.cloture.le)}</p>
          {peut("caisse.controler") && (
            <>
              <Ecarts caisse={derniere} />
              {aExpliquer(derniere) && <p className="text-sm">Écart pas encore expliqué</p>}
            </>
          )}
        </div>
      )}
      <Link href="/caisse" className="mt-2 inline-flex min-h-12 items-center text-primaire underline">
        {ouverte ? "Voir la caisse" : "Ouvrir la caisse"}
      </Link>
    </Carte>
  );
}
