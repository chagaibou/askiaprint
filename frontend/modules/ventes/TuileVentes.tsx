"use client";

import Link from "next/link";
import { formaterMontant, jourDe } from "@/noyau/format";
import { Carte } from "@/noyau/ui";
import { resumer } from "./donnees";
import { useVentesDuJour } from "./useVentes";

export function TuileVentes() {
  const ventes = useVentesDuJour(jourDe(new Date()));
  const { total, nombre, annulees } = resumer(ventes ?? []);
  return (
    <Carte>
      <h2 className="text-sm text-texte-secondaire">Vendu aujourd’hui</h2>
      <p className="text-3xl font-semibold">{ventes ? formaterMontant(total) : "…"}</p>
      <p className="text-sm text-texte-secondaire">
        {nombre} vente{nombre > 1 && "s"}
        {annulees > 0 && ` · ${annulees} annulée${annulees > 1 ? "s" : ""}`}
      </p>
      <Link href="/ventes" className="mt-2 inline-flex min-h-12 items-center text-primaire underline">
        Voir les ventes
      </Link>
    </Carte>
  );
}
