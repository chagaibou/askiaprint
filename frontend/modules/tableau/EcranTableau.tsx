"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { libelleCategorie } from "@/modules/depenses/donnees";
import { formaterEcart, MODES } from "@/modules/ventes/donnees";
import { formaterDate, formaterMontant } from "@/noyau/format";
import { Carte, Choix, Titre, Vide } from "@/noyau/ui";
import { ASurveiller } from "./ASurveiller";
import { comparer, garderLesPremieres, type Periode, PERIODES, type Tableau } from "./donnees";
import { useTableau } from "./useTableau";
import { VentesParJour } from "./VentesParJour";

export function EcranTableau() {
  const [periode, setPeriode] = useState<Periode>("jour");
  const { lecture, message } = useTableau(periode);
  // Pendant un changement de période, les anciens chiffres restent en place, estompés.
  const enRetard = lecture?.periode !== periode;
  return (
    <>
      <Titre>Tableau de bord</Titre>
      <Choix
        libelle="Période"
        options={PERIODES}
        valeur={periode}
        onValeur={setPeriode}
        className="grid-cols-2 sm:grid-cols-4"
      />
      <div className="mt-4 space-y-4">
        {message && (
          <Vide>
            <p>{message}</p>
            {lecture && !enRetard && <p>Ces chiffres datent du {formaterDate(lecture.le)}.</p>}
            <Link href="/" className="inline-flex min-h-12 items-center text-primaire underline">
              Voir la journée sur l’accueil
            </Link>
          </Vide>
        )}
        {!lecture && !message && <Vide>Chargement…</Vide>}
        {lecture && !(message && enRetard) && (
          <div aria-busy={enRetard} className={`space-y-4 ${enRetard ? "opacity-50" : ""}`}>
            <Chiffres key={lecture.periode} tableau={lecture.tableau} periode={lecture.periode} />
          </div>
        )}
      </div>
    </>
  );
}

function Chiffres({ tableau, periode }: { tableau: Tableau; periode: Periode }) {
  const { ventes, depenses, avant } = tableau;
  const quand = PERIODES.find(({ code }) => code === periode)!.avant;
  return (
    <>
      <Carte>
        <h2 className="text-sm text-texte-secondaire">Vendu</h2>
        <p className="text-4xl font-semibold">{formaterMontant(ventes.total)}</p>
        <p className="text-sm">{comparer(ventes.total, avant.ventes, quand)}</p>
        <p className="text-sm text-texte-secondaire">
          {ventes.nombre} vente{ventes.nombre > 1 && "s"}
        </p>
        {ventes.montant_tva > 0 && <p className="text-sm">Dont TVA à reverser : {formaterMontant(ventes.montant_tva)}</p>}
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          {MODES.map(({ code, libelle }) => (
            <div key={code}>
              <dt className="text-texte-secondaire">{libelle}</dt>
              <dd className="font-medium">
                {formaterMontant(ventes.par_mode.find(({ mode_paiement }) => mode_paiement === code)?.total ?? 0)}
              </dd>
            </div>
          ))}
        </dl>
        {ventes.par_jour.length > 1 && <VentesParJour jours={ventes.par_jour} />}
      </Carte>
      {depenses && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Carte>
            <h2 className="text-sm text-texte-secondaire">Dépensé</h2>
            <p className="text-3xl font-semibold">{formaterMontant(depenses.total)}</p>
            <p className="text-sm">{comparer(depenses.total, avant.depenses ?? 0, quand)}</p>
            {depenses.remis > 0 && (
              <p className="text-sm">Remis au propriétaire, à part : {formaterMontant(depenses.remis)}</p>
            )}
          </Carte>
          <Carte>
            <h2 className="text-sm text-texte-secondaire">Ventes moins dépenses</h2>
            <p className="text-3xl font-semibold">{formaterMontant(ventes.total - ventes.montant_tva - depenses.total)}</p>
            <p className="text-sm text-texte-secondaire">
              {ventes.montant_tva > 0 && "TVA déjà retirée. "}Ce n’est pas le bénéfice : un achat de papier compte en entier le jour où il est payé.
            </p>
          </Carte>
        </div>
      )}
      <ASurveiller tableau={tableau} />
      <Repartition
        id="prestations"
        titre={ventes.montant_tva > 0 ? "Ce qui se vend le mieux, hors TVA" : "Ce qui se vend le mieux"}
        lignes={ventes.par_prestation.map(({ prestation_id, nom, quantite, total }) => ({
          code: prestation_id,
          libelle: nom,
          precision: `quantité ${quantite.toLocaleString("fr-FR")}`,
          total,
        }))}
      />
      <Repartition
        id="vendeurs"
        titre="Par vendeur"
        lignes={ventes.par_vendeur.map(({ nom, total, nombre, prix_changes, ecart_tarifs }, rang) => ({
          code: String(rang),
          libelle: nom,
          precision:
            `${nombre} vente${nombre > 1 ? "s" : ""}` +
            (prix_changes > 0 ? `, dont ${prix_changes} à prix changé (${formaterEcart(ecart_tarifs)})` : ""),
          total,
        }))}
      />
      {depenses && (
        <Repartition
          id="depenses"
          titre="Où part l’argent"
          lignes={depenses.par_categorie.map(({ categorie, total }) => ({
            code: categorie,
            libelle: libelleCategorie(categorie),
            total,
          }))}
        />
      )}
    </>
  );
}

const LIGNES = 5;

/** Une barre par ligne, de la plus grande à la plus petite. Le montant est toujours écrit. */
function Repartition({
  id,
  titre,
  lignes,
}: {
  id: string;
  titre: ReactNode;
  lignes: { code: string; libelle: string; precision?: string; total: number }[];
}) {
  if (lignes.length === 0) return null;
  const { premieres, autres } = garderLesPremieres(lignes, LIGNES);
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-semibold">
        {titre}
      </h2>
      <Carte>
        <ul className="space-y-3">
          {premieres.map(({ code, libelle, precision, total }) => (
            <li key={code}>
              <div className="flex justify-between gap-3">
                <span className="min-w-0 wrap-anywhere">{libelle}</span>
                <span className="shrink-0 font-medium">{formaterMontant(total)}</span>
              </div>
              <div
                aria-hidden
                className="my-1 h-2 rounded-r bg-primaire"
                style={{ width: `${(total / premieres[0].total) * 100}%` }}
              />
              {precision && <p className="text-sm text-texte-secondaire">{precision}</p>}
            </li>
          ))}
        </ul>
        {autres.nombre > 0 && (
          <p className="mt-3 flex justify-between gap-3 border-t border-trait pt-3 text-sm">
            <span>{autres.nombre} autres</span>
            <span className="font-medium">{formaterMontant(autres.total)}</span>
          </p>
        )}
      </Carte>
    </section>
  );
}
