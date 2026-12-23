"use client";

import Link from "next/link";
import { formaterMontant, jourDe } from "@/noyau/format";
import { Carte } from "@/noyau/ui";
import { resumer } from "./donnees";
import { useDepenses } from "./useDepenses";

export function TuileDepenses() {
  const aujourdHui = jourDe(new Date());
  const depenses = useDepenses();
  const { total, nombre, remis } = resumer((depenses ?? []).filter(({ cree_le }) => jourDe(cree_le) === aujourdHui));
  return (
    <Carte>
      <h2 className="text-sm text-texte-secondaire">Dépensé aujourd’hui</h2>
      <p className="text-3xl font-semibold">{depenses ? formaterMontant(total) : "…"}</p>
      <p className="text-sm text-texte-secondaire">
        {nombre} dépense{nombre > 1 && "s"}
      </p>
      {remis > 0 && <p className="text-sm">Remis au propriétaire : {formaterMontant(remis)}</p>}
      <Link href="/depenses" className="mt-2 inline-flex min-h-12 items-center text-primaire underline">
        Voir les dépenses
      </Link>
    </Carte>
  );
}
