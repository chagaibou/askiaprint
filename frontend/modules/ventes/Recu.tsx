"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Printer } from "lucide-react";
import Link from "next/link";
import { formaterDate, formaterMontant } from "@/noyau/format";
import { useImprimerie } from "@/noyau/imprimerie";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Statut, Titre, Vide } from "@/noyau/ui";
import { libelleMode, numeroRecu, type VenteAffichee } from "./donnees";
import { useVentes } from "./useVentes";

/** Le reçu d'une vente encore sur l'appareil : son numéro définitif s'affiche dès qu'il arrive. */
export function RecuRecent({ id, onFermer }: { id: string; onFermer: () => void }) {
  const { base } = useSession();
  const ventes = useVentes();
  const refusee = useLiveQuery(
    () => base.operations.where("statut").equals("refusee").filter(({ donnees }) => donnees.id === id).count(),
    [base, id],
  );
  if (!ventes || refusee === undefined) return null;
  const vente = ventes.find((candidate) => candidate.id === id);
  if (vente) return <Recu vente={vente} onFermer={onFermer} />;
  return (
    <Vide>
      <p>{refusee ? "Cette vente est à corriger dans « Envois »." : "Ce reçu n’est pas sur cet appareil."}</p>
      <Bouton variante="secondaire" className="mt-3" onClick={onFermer}>
        Voir les ventes
      </Bouton>
    </Vide>
  );
}

export function Recu({ vente, onFermer }: { vente: VenteAffichee; onFermer: () => void }) {
  const { moi, peut } = useSession();
  const imprimerie = useImprimerie();
  const boutique = moi.boutiques.length > 1 && moi.boutiques.find(({ id }) => id === vente.boutique_id)?.nom;
  const tva = vente.montant_tva ?? 0;
  return (
    <>
      <div className="print:hidden">
        <Titre
          action={
            <Bouton onClick={() => window.print()}>
              <Printer aria-hidden className="size-5" />
              Imprimer
            </Bouton>
          }
        >
          Reçu
        </Titre>
      </div>
      <Carte aria-label="Reçu" className="mx-auto max-w-sm space-y-3 print:m-0 print:rounded-none print:border-0 print:p-0">
        <div className="text-center">
          <p className="text-lg font-semibold wrap-anywhere">{imprimerie?.nom ?? moi.organisation.nom}</p>
          {boutique && <p className="text-sm">{boutique}</p>}
          {imprimerie?.adresse && <p className="text-sm wrap-anywhere">{imprimerie.adresse}</p>}
          {imprimerie?.telephone && <p className="text-sm wrap-anywhere">Tél. {imprimerie.telephone}</p>}
        </div>
        <div className="border-y border-dashed border-trait py-2 text-sm">
          <p className="text-base font-semibold">{numeroRecu(vente)}</p>
          {vente.numero !== null && vente.numero_provisoire && <p>Numéro provisoire : {vente.numero_provisoire}</p>}
          <p>Le {formaterDate(vente.cree_le)}</p>
          <p>Vendeur : {vente.vendeur}</p>
        </div>
        {vente.annulation && (
          <p className="border-2 border-alerte p-2 text-center font-semibold text-alerte">
            ANNULÉ : {vente.annulation.motif}
          </p>
        )}
        <ul className="space-y-1 text-sm">
          {vente.lignes.map((ligne, rang) => (
            <li key={rang}>
              <p className="font-medium wrap-anywhere">{ligne.designation}</p>
              <p className="flex justify-between gap-3">
                <span>
                  {ligne.quantite.toLocaleString("fr-FR")} × {formaterMontant(ligne.prix_unitaire)}
                </span>
                <span className="whitespace-nowrap">{formaterMontant(ligne.montant)}</span>
              </p>
            </li>
          ))}
        </ul>
        <dl className="border-t border-dashed border-trait pt-2">
          {tva > 0 && (
            <>
              <Somme libelle="Total hors taxe" montant={vente.total - tva} />
              <Somme libelle={`TVA ${vente.lignes[0].taux_tva} %`} montant={tva} />
            </>
          )}
          <Somme libelle={tva > 0 ? "Total TTC" : "Total"} montant={vente.total} fort />
        </dl>
        <p className="text-sm">
          Payé en {libelleMode(vente.mode_paiement)}
          {vente.reference_externe && ` · ${vente.reference_externe}`}
        </p>
      </Carte>
      <div className="mx-auto mt-4 max-w-sm space-y-3 print:hidden">
        {vente.numero === null && (
          <div>
            <Statut ton="attente">Numéro provisoire</Statut>
            <p className="text-sm text-texte-secondaire">
              Tu peux déjà imprimer. Le numéro définitif arrive avec la connexion, et le provisoire reste écrit dessous.
            </p>
          </div>
        )}
        {imprimerie && !(imprimerie.adresse && imprimerie.telephone) && peut("imprimerie.gerer") && (
          <Link href="/imprimerie" className="inline-flex min-h-12 items-center text-primaire underline">
            Ajouter l’adresse et le téléphone de l’imprimerie
          </Link>
        )}
        <Bouton variante="secondaire" className="w-full" onClick={onFermer}>
          Voir les ventes
        </Bouton>
      </div>
    </>
  );
}

function Somme({ libelle, montant, fort }: { libelle: string; montant: number; fort?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${fort ? "text-lg font-semibold" : "text-sm"}`}>
      <dt>{libelle}</dt>
      <dd className="whitespace-nowrap">{formaterMontant(montant)}</dd>
    </div>
  );
}
