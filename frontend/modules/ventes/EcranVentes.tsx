"use client";

import { type FormEvent, useEffect, useState } from "react";
import { api, HorsLigne } from "@/noyau/api/client";
import { formaterHeure, formaterMontant, jourDe } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Champ, Statut, Titre, Vide } from "@/noyau/ui";
import { estSurLAppareil, libelleMode, resumer, type Vente, type VenteAffichee } from "./donnees";
import { useVentesDuJour } from "./useVentes";

export function EcranVentes() {
  const { peut } = useSession();
  const aujourdHui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdHui);
  const [aAnnuler, setAAnnuler] = useState<VenteAffichee | null>(null);
  const surLAppareil = estSurLAppareil(jour);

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
          <VentesRecentes key={jour} jour={jour} onAnnuler={peut("ventes.annuler") ? setAAnnuler : undefined} />
        ) : (
          <VentesAnciennes key={jour} jour={jour} />
        )}
      </div>
    </>
  );
}

function VentesRecentes({ jour, onAnnuler }: { jour: string; onAnnuler?: (vente: VenteAffichee) => void }) {
  const ventes = useVentesDuJour(jour);
  return ventes ? <Journee ventes={ventes} onAnnuler={onAnnuler} /> : null;
}

/** Au-delà d'une semaine, les ventes ne sont plus sur l'appareil : on les demande au serveur. */
function VentesAnciennes({ jour }: { jour: string }) {
  const [ventes, setVentes] = useState<Vente[] | null>(null);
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
  return <Journee ventes={ventes.map((vente) => ({ ...vente, enAttente: false }))} />;
}

function Journee({ ventes, onAnnuler }: { ventes: VenteAffichee[]; onAnnuler?: (vente: VenteAffichee) => void }) {
  if (ventes.length === 0) return <Vide>Aucune vente ce jour-là.</Vide>;
  const { total, nombre, annulees, parMode } = resumer(ventes);
  return (
    <div className="space-y-4">
      <Carte>
        <p className="text-3xl font-semibold">{formaterMontant(total)}</p>
        <p className="text-sm text-texte-secondaire">
          {nombre} vente{nombre > 1 && "s"}
          {annulees > 0 && ` · ${annulees} annulée${annulees > 1 ? "s" : ""}`}
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          {parMode.map((mode) => (
            <div key={mode.code}>
              <dt className="text-texte-secondaire">{mode.libelle}</dt>
              <dd className="font-medium">{formaterMontant(mode.total)}</dd>
            </div>
          ))}
        </dl>
      </Carte>
      <Carte bordABord>
        <ul className="divide-y divide-trait">
          {ventes.map((vente) => (
            <LigneVente key={vente.id} vente={vente} onAnnuler={onAnnuler} />
          ))}
        </ul>
      </Carte>
    </div>
  );
}

function LigneVente({ vente, onAnnuler }: { vente: VenteAffichee; onAnnuler?: (vente: VenteAffichee) => void }) {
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
          {annulation && <Statut ton="alerte">Annulée</Statut>}
          {vente.enAttente && <Statut ton="attente">En attente</Statut>}
        </div>
      </div>
      {lignes
        .filter((ligne) => ligne.prix_unitaire !== ligne.prix_catalogue)
        .map((ligne, rang) => (
          <p key={rang} className="mt-1 text-sm">
            {ligne.designation} : vendue à {formaterMontant(ligne.prix_unitaire)}, tarif du serveur{" "}
            {formaterMontant(ligne.prix_catalogue)}
          </p>
        ))}
      {annulation ? (
        <p className="mt-1 text-sm">
          Annulée par {annulation.par} : {annulation.motif}
        </p>
      ) : (
        onAnnuler && (
          <button
            type="button"
            onClick={() => onAnnuler(vente)}
            className="inline-flex min-h-12 cursor-pointer items-center text-sm text-primaire underline"
          >
            Annuler cette vente
          </button>
        )
      )}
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
