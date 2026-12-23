"use client";

import Link from "next/link";
import { Carte, Statut } from "@/noyau/ui";
import { etatStock, formaterFeuilles } from "./donnees";
import { useStock } from "./useStock";

export function TuileStock() {
  const stock = useStock();
  if (!stock) return null;
  const enService = stock.articles.filter(({ actif }) => actif);
  const bas = enService.filter((article) => etatStock(article) === "bas");
  const aCompter = enService.filter((article) => etatStock(article) === "a_compter");
  return (
    <Carte>
      <h2 className="text-sm text-texte-secondaire">Papier</h2>
      <p className="text-3xl font-semibold">
        {enService.length === 0 ? "À régler" : bas.length > 0 ? `${bas.length} bientôt fini${bas.length > 1 ? "s" : ""}` : "Assez"}
      </p>
      <ul className="text-sm">
        {bas.map(({ id, nom, feuilles, feuilles_par_rame }) => (
          <li key={id}>
            {nom} : {formaterFeuilles(feuilles, feuilles_par_rame)}
          </li>
        ))}
      </ul>
      {aCompter.length > 0 && <Statut ton="attente">À compter : {aCompter.map(({ nom }) => nom).join(", ")}</Statut>}
      <div>
        <Link href="/stock" className="mt-2 inline-flex min-h-12 items-center text-primaire underline">
          Voir le stock
        </Link>
      </div>
    </Carte>
  );
}
