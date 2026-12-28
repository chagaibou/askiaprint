"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { api, HorsLigne } from "@/noyau/api/client";
import { formaterDate, formaterHeure, formaterMontant, jourDe } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Champ, Statut, Titre, Vide } from "@/noyau/ui";
import { aPrixChange, estSousMinimum, estSurLAppareil, formaterEcart, libelleMode, numeroRecu, peutAnnuler, resumer, type Vente, type VenteAffichee } from "./donnees";
import { Recu, RecuRecent } from "./Recu";
import { useVentesDuJour } from "./useVentes";

export function EcranVentes() {
  const router = useRouter();
  const recu = useSearchParams().get("recu");
  const aujourdHui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdHui);
  const [aAnnuler, setAAnnuler] = useState<VenteAffichee | null>(null);
  const surLAppareil = estSurLAppareil(jour);

  if (recu) return <RecuRecent id={recu} onFermer={() => router.replace("/ventes")} />;
  if (aAnnuler) return <FormulaireAnnulation vente={aAnnuler} onFermer={() => setAAnnuler(null)} />;
  return (
    <>
      <Titre>Ventes</Titre>
      <Champ
        libelle="Jour"
        type="date"
        value={jour}
        max={aujourdHui}
        onChange={(event) => event.target.value && setJour(event.target.value)}
      />
      <div className="mt-4">
        {surLAppareil ? (
          <VentesRecentes
            key={jour}
            jour={jour}
            onRecu={(vente) => router.push(`/ventes?recu=${vente.id}`)}
            onAnnuler={setAAnnuler}
          />
        ) : (
          <VentesAnciennes key={jour} jour={jour} />
        )}
      </div>
    </>
  );
}

interface Actions {
  onRecu: (vente: VenteAffichee) => void;
  onAnnuler?: (vente: VenteAffichee) => void;
}

function VentesRecentes({ jour, ...actions }: { jour: string } & Actions) {
  const ventes = useVentesDuJour(jour);
  return ventes ? <Journee ventes={ventes} {...actions} /> : null;
}

/** Au-delà d'une semaine, les ventes ne sont plus sur l'appareil : on les demande au serveur. */
function VentesAnciennes({ jour }: { jour: string }) {
  const [ventes, setVentes] = useState<Vente[] | null>(null);
  const [recu, setRecu] = useState<VenteAffichee | null>(null);
  const [message, setMessage] = useState("Chargement…");

  useEffect(() => {
    let actif = true;
    api.GET("/api/v1/ventes/", { params: { query: { jour } } }).then(
      ({ data }) => {
        if (!actif) return;
        if (data) setVentes(data);
        else setMessage("Les ventes n’ont pas pu être chargées.");
      },
      (erreur) => {
        if (!actif) return;
        setMessage(
          erreur instanceof HorsLigne
            ? "Les ventes de plus d’une semaine se consultent avec une connexion internet."
            : "Les ventes n’ont pas pu être chargées.",
        );
      },
    );
    return () => {
      actif = false;
    };
  }, [jour]);

  if (!ventes) return <Vide>{message}</Vide>;
  if (recu) return <Recu vente={recu} onFermer={() => setRecu(null)} />;
  return <Journee ventes={ventes.map((vente) => ({ ...vente, enAttente: false }))} onRecu={setRecu} />;
}

function Journee({ ventes, ...actions }: { ventes: VenteAffichee[] } & Actions) {
  if (ventes.length === 0) return <Vide>Aucune vente ce jour-là.</Vide>;
  const { total, tva, nombre, annulees, parMode, prixChanges, ecartTarifs } = resumer(ventes);
  return (
    <div className="space-y-4">
      <Carte>
        <p className="text-3xl font-semibold">{formaterMontant(total)}</p>
        <p className="text-sm text-texte-secondaire">
          {nombre} vente{nombre > 1 && "s"}
          {annulees > 0 && ` · ${annulees} annulée${annulees > 1 ? "s" : ""}`}
          {tva > 0 && ` · dont ${formaterMontant(tva)} de TVA`}
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          {parMode.map((mode) => (
            <div key={mode.code}>
              <dt className="text-texte-secondaire">{mode.libelle}</dt>
              <dd className="font-medium">{formaterMontant(mode.total)}</dd>
            </div>
          ))}
        </dl>
        {prixChanges > 0 && (
          <p className="mt-3 border-t border-trait pt-3 text-sm">
            {prixChanges} vente{prixChanges > 1 && "s"} à un autre prix que le tarif :{" "}
            <span className="font-medium whitespace-nowrap">
              {formaterEcart(ecartTarifs)}
            </span>
          </p>
        )}
      </Carte>
      <Carte bordABord>
        <ul className="divide-y divide-trait">
          {ventes.map((vente) => (
            <LigneVente key={vente.id} vente={vente} {...actions} />
          ))}
        </ul>
      </Carte>
    </div>
  );
}

const STYLE_ACTION = "inline-flex min-h-12 cursor-pointer items-center text-sm text-primaire underline";

function LigneVente({ vente, onRecu, onAnnuler }: { vente: VenteAffichee } & Actions) {
  const { moi, peut } = useSession();
  const { annulation, lignes } = vente;
  const barre = annulation ? "line-through" : "";
  return (
    <li className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <ul className={barre}>
            {lignes.map((ligne, rang) => (
              <li key={rang}>
                {ligne.quantite.toLocaleString("fr-FR")} × {ligne.designation}
                {aPrixChange(ligne) && (
                  <span className="block text-sm">
                    à {formaterMontant(ligne.prix_unitaire)} au lieu de {formaterMontant(ligne.prix_catalogue)}
                  </span>
                )}
                {estSousMinimum(ligne) && (
                  <span className="block">
                    <Statut ton="alerte">Sous le minimum de {formaterMontant(ligne.prix_minimum ?? 0)}</Statut>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="text-sm text-texte-secondaire">
            {formaterHeure(vente.cree_le)} · {vente.vendeur} · {libelleMode(vente.mode_paiement)}
            {vente.reference_externe && ` · ${vente.reference_externe}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <p className={`font-semibold ${barre}`}>{formaterMontant(vente.total)}</p>
          {(vente.montant_tva ?? 0) > 0 && (
            <p className="text-sm text-texte-secondaire">dont TVA {formaterMontant(vente.montant_tva ?? 0)}</p>
          )}
          {annulation && <Statut ton="alerte">Annulée</Statut>}
          {vente.enAttente && <Statut ton="attente">En attente</Statut>}
        </div>
      </div>
      {annulation && (
        <p className="mt-1 text-sm">
          Annulée par {annulation.par} le {formaterDate(annulation.cree_le)} : {annulation.motif}
        </p>
      )}
      <div className="flex flex-wrap gap-x-6">
        <button type="button" onClick={() => onRecu(vente)} className={STYLE_ACTION}>
          {numeroRecu(vente)}
        </button>
        {onAnnuler && peutAnnuler(vente, moi.id, peut) && (
          <button type="button" onClick={() => onAnnuler(vente)} className={STYLE_ACTION}>
            Annuler cette vente
          </button>
        )}
      </div>
    </li>
  );
}

function FormulaireAnnulation({ vente, onFermer }: { vente: VenteAffichee; onFermer: () => void }) {
  const { ecrire } = useSession();
  const [enCours, setEnCours] = useState(false);

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const motif = String(new FormData(event.currentTarget).get("motif")).trim();
    setEnCours(true);
    try {
      await ecrire("vente.annuler", { id: vente.id, motif });
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>Annuler la vente</Titre>
      <Carte>
        <p className="text-3xl font-semibold">{formaterMontant(vente.total)}</p>
        <p className="mb-4 text-sm text-texte-secondaire">
          {formaterHeure(vente.cree_le)} · {vente.lignes.map((l) => `${l.quantite} × ${l.designation}`).join(", ")}
        </p>
        <form onSubmit={soumettre} className="space-y-4">
          <Champ libelle="Motif" name="motif" maxLength={300} pattern=".*\S.*" required autoFocus />
          <p className="text-sm text-texte-secondaire">La vente restera visible, barrée, avec ton nom et le motif.</p>
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={enCours}>
              Annuler la vente
            </Bouton>
            <Bouton variante="secondaire" onClick={onFermer}>
              Garder la vente
            </Bouton>
          </div>
        </form>
      </Carte>
    </>
  );
}
