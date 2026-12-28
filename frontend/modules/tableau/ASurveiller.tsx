"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { aExpliquer } from "@/modules/caisse/donnees";
import { Ecarts } from "@/modules/caisse/Ecart";
import { decrireEcart, etatStock, formaterQuantite } from "@/modules/stock/donnees";
import { useStock } from "@/modules/stock/useStock";
import { aPrixChange, estSousMinimum, formaterEcart, type Vente } from "@/modules/ventes/donnees";
import { formaterDate, formaterMontant } from "@/noyau/format";
import { Carte, Statut } from "@/noyau/ui";
import type { Tableau } from "./donnees";

const pluriel = (nombre: number) => (nombre > 1 ? "s" : "");

/** Ce qui demande l'œil du propriétaire. Une rubrique sans rien à dire reste écrite, en vert. */
export function ASurveiller({ tableau }: { tableau: Tableau }) {
  const { ventes, caisse, stock } = tableau;
  const { annulations } = ventes;
  return (
    <section aria-labelledby="a-surveiller" className="space-y-3">
      <h2 id="a-surveiller" className="font-semibold">
        À surveiller
      </h2>
      <Carte bordABord>
        <ul className="divide-y divide-trait">
          <Rubrique
            titre="Prix changés"
            resume={
              ventes.prix_changes > 0
                ? `${ventes.prix_changes} vente${pluriel(ventes.prix_changes)} : ${formaterEcart(ventes.ecart_tarifs)} par rapport aux tarifs`
                : null
            }
            calme="Tout a été vendu au tarif"
            lignes={ventes.dernieres_a_prix_change.map((vente) => (
              <VenteAPrixChange key={vente.id} vente={vente} />
            ))}
            total={ventes.prix_changes}
          >
            {ventes.sous_minimum > 0 && (
              <Statut ton="alerte">
                {ventes.sous_minimum} sous le prix minimum
              </Statut>
            )}
          </Rubrique>
          <Rubrique
            titre="Ventes annulées"
            resume={
              annulations.nombre > 0
                ? `${annulations.nombre} annulation${pluriel(annulations.nombre)} : ${formaterMontant(annulations.montant)}`
                : null
            }
            calme="Aucune annulation"
            lignes={annulations.dernieres.map((vente) => (
              <li key={vente.id} className="py-2">
                <p>
                  {formaterMontant(vente.total)} · {decrireLignes(vente)}
                </p>
                <p>
                  {vente.annulation!.par} : {vente.annulation!.motif}
                </p>
                <p className="text-texte-secondaire">
                  Annulée le {formaterDate(vente.annulation!.cree_le)}, vendue le {formaterDate(vente.cree_le)} par {vente.vendeur}
                </p>
              </li>
            ))}
            total={annulations.nombre}
          />
          {caisse && (
            <Rubrique
              titre="Caisse"
              resume={
                caisse.en_ecart.length > 0
                  ? `${caisse.en_ecart.length} clôture${pluriel(caisse.en_ecart.length)} avec un écart, sur ${caisse.clotures}`
                  : null
              }
              vide={caisse.clotures === 0}
              calme={caisse.clotures > 0 ? "Toutes les caisses sont justes" : "Aucune clôture"}
              lignes={caisse.en_ecart.map((fiche) => (
                <li key={fiche.id} className="py-2">
                  <p className="text-texte-secondaire">
                    Clôturée le {formaterDate(fiche.cloture!.le)} par {fiche.cloture!.par}
                  </p>
                  <Ecarts caisse={fiche} />
                  {aExpliquer(fiche) && <p>Écart pas encore expliqué</p>}
                  {fiche.explications.map(({ par, motif }, rang) => (
                    <p key={rang}>
                      {par} : {motif}
                    </p>
                  ))}
                </li>
              ))}
              total={caisse.en_ecart.length}
            />
          )}
          {stock && <RubriqueStock comptages={stock.comptages_en_ecart} />}
        </ul>
      </Carte>
    </section>
  );
}

function RubriqueStock({ comptages }: { comptages: NonNullable<Tableau["stock"]>["comptages_en_ecart"] }) {
  const stock = useStock();
  if (!stock) return null;
  const enService = stock.articles.filter(({ actif }) => actif);
  const bas = enService.filter((article) => etatStock(article) === "bas");
  const aCompter = enService.filter((article) => etatStock(article) === "a_compter").length;
  const articles = new Map(stock.articles.map((article) => [article.id, article]));
  return (
    <>
      <Rubrique
        titre="Comptages du stock"
        resume={comptages.length > 0 ? `${comptages.length} comptage${pluriel(comptages.length)} avec un écart` : null}
        calme="Aucun écart"
        lignes={comptages.map(({ id, article_id, designation, quantite, attendu, cree_le, par, motif }) => {
          const article = articles.get(article_id);
          const ecart = quantite - (attendu ?? quantite);
          return (
            <li key={id} className="py-2">
              <p>
                {designation} : {article ? decrireEcart(ecart, article, true) : ecart.toLocaleString("fr-FR")}
              </p>
              {motif && <p>{motif}</p>}
              <p className="text-texte-secondaire">
                Compté le {formaterDate(cree_le)} par {par}
              </p>
            </li>
          );
        })}
        total={comptages.length}
      />
      <Rubrique
        titre="Stock en ce moment"
        resume={
          bas.length > 0 || aCompter > 0
            ? [bas.length > 0 && `${bas.length} bientôt fini${pluriel(bas.length)}`, aCompter > 0 && `${aCompter} à compter`]
                .filter(Boolean)
                .join(", ")
            : null
        }
        vide={enService.length === 0}
        calme={enService.length > 0 ? "Il y en a assez" : "Aucun article"}
        lignes={bas.map((article) => (
          <li key={article.id} className="py-2">
            {article.nom} : {formaterQuantite(article.feuilles, article)}
          </li>
        ))}
        total={bas.length}
        action={
          <Link href="/stock" className="inline-flex min-h-12 items-center text-sm text-primaire underline">
            Voir le stock
          </Link>
        }
      />
    </>
  );
}

function Rubrique({
  titre,
  resume,
  calme,
  vide,
  lignes,
  total,
  action,
  children,
}: {
  titre: string;
  /** `null` : rien à signaler. */
  resume: string | null;
  calme: string;
  /** Rien à signaler parce qu’il n’y a rien eu : ni bon, ni mauvais. */
  vide?: boolean;
  lignes: ReactNode[];
  /** Le serveur n'envoie que les dernières lignes. */
  total: number;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <li className="p-4">
      <h3 className="text-sm text-texte-secondaire">{titre}</h3>
      {resume ? <p className="font-medium">{resume}</p> : <Statut ton={vide ? "neutre" : "succes"}>{calme}</Statut>}
      {children && <div>{children}</div>}
      <div className="flex flex-wrap gap-x-6">
        {lignes.length > 0 && (
          <button
            type="button"
            aria-expanded={ouvert}
            aria-label={`${ouvert ? "Cacher" : "Voir"} le détail : ${titre}`}
            onClick={() => setOuvert(!ouvert)}
            className="flex min-h-12 cursor-pointer items-center text-sm text-primaire underline"
          >
            {ouvert ? "Cacher le détail" : "Voir le détail"}
          </button>
        )}
        {action}
      </div>
      {ouvert && (
        <>
          <ul className="divide-y divide-trait text-sm">{lignes}</ul>
          {total > lignes.length && (
            <p className="pt-2 text-sm text-texte-secondaire">
              Les {lignes.length} plus récentes sur {total}. Les autres sont dans « Ventes », jour par jour.
            </p>
          )}
        </>
      )}
    </li>
  );
}

const decrireLignes = ({ lignes }: Vente) =>
  lignes.map(({ quantite, designation }) => `${quantite.toLocaleString("fr-FR")} × ${designation}`).join(", ");

function VenteAPrixChange({ vente }: { vente: Vente }) {
  return (
    <li className="py-2">
      {vente.lignes.filter(aPrixChange).map((ligne, rang) => (
        <div key={rang}>
          <p>
            {ligne.quantite.toLocaleString("fr-FR")} × {ligne.designation}, à {formaterMontant(ligne.prix_unitaire)} au lieu de{" "}
            {formaterMontant(ligne.prix_catalogue)}
          </p>
          {estSousMinimum(ligne) && (
            <Statut ton="alerte">Sous le minimum de {formaterMontant(ligne.prix_minimum ?? 0)}</Statut>
          )}
        </div>
      ))}
      <p className="text-texte-secondaire">
        {formaterDate(vente.cree_le)} · {vente.vendeur}
      </p>
    </li>
  );
}
