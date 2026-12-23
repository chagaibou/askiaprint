"use client";

import Link from "next/link";
import { Carte, Statut } from "@/noyau/ui";
import { etatStock, formaterQuantite } from "./donnees";
import { useStock } from "./useStock";

/** Au-delà, la tuile prendrait tout l’écran du téléphone. */
const LIGNES = 4;

export function TuileStock() {
  const stock = useStock();
  if (!stock) return null;
  const enService = stock.articles.filter(({ actif }) => actif);
  const bas = enService.filter((article) => etatStock(article) === "bas");
  const aCompter = enService.filter((article) => etatStock(article) === "a_compter");
  return (
    <Carte>
      <h2 className="text-sm text-texte-secondaire">Stock</h2>
      <p className="text-3xl font-semibold">
        {enService.length === 0 ? "À régler" : bas.length > 0 ? `${bas.length} bientôt fini${bas.length > 1 ? "s" : ""}` : "Assez"}
      </p>
      <ul className="text-sm">
        {bas.slice(0, LIGNES).map((article) => (
          <li key={article.id}>
            {article.nom} : {formaterQuantite(article.feuilles, article)}
          </li>
        ))}
        {bas.length > LIGNES && <li>et {bas.length - LIGNES} de plus</li>}
      </ul>
      {aCompter.length > 0 && (
        <Statut ton="attente">
          {aCompter.length} article{aCompter.length > 1 && "s"} à compter
        </Statut>
      )}
      <div>
        <Link href="/stock" className="mt-2 inline-flex min-h-12 items-center text-primaire underline">
          Voir le stock
        </Link>
      </div>
    </Carte>
  );
}
