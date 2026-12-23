"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { api, HorsLigne } from "@/noyau/api/client";
import { formaterDate, formaterMois, formaterMontant } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Champ, ChampMontant, Choix, Statut, Titre, Vide } from "@/noyau/ui";
import {
  type Categorie,
  CATEGORIES,
  decalerMois,
  type DepenseAffichee,
  libelleCategorie,
  libelleOrigine,
  moisDe,
  type Origine,
  ORIGINES,
  resumer,
} from "./donnees";
import { useDepenses } from "./useDepenses";

export function EcranDepenses() {
  const { peut } = useSession();
  const locales = useDepenses();
  const moisEnCours = moisDe(new Date());
  const [mois, setMois] = useState(moisEnCours);
  const [ajout, setAjout] = useState(false);
  const [aAnnuler, setAAnnuler] = useState<DepenseAffichee | null>(null);
  if (!locales) return null;

  if (ajout) return <FormulaireDepense onFermer={() => setAjout(false)} />;
  if (aAnnuler) return <FormulaireAnnulation depense={aAnnuler} onFermer={() => setAAnnuler(null)} />;

  const duMois = locales.filter(({ cree_le }) => moisDe(cree_le) === mois);
  const onAnnuler = peut("depenses.annuler") ? setAAnnuler : undefined;
  return (
    <>
      <Titre
        action={
          peut("depenses.creer") && (
            <Bouton
              onClick={() => {
                setMois(moisEnCours);
                setAjout(true);
              }}
            >
              Ajouter
            </Bouton>
          )
        }
      >
        Dépenses
      </Titre>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Bouton variante="secondaire" aria-label="Mois précédent" onClick={() => setMois(decalerMois(mois, -1))}>
          <ChevronLeft aria-hidden className="size-5" />
        </Bouton>
        <h2 aria-live="polite" className="font-medium first-letter:uppercase">
          {formaterMois(mois)}
        </h2>
        <Bouton
          variante="secondaire"
          aria-label="Mois suivant"
          disabled={mois >= moisEnCours}
          onClick={() => setMois(decalerMois(mois, 1))}
        >
          <ChevronRight aria-hidden className="size-5" />
        </Bouton>
      </div>
      {mois === moisEnCours ? (
        <Mois depenses={duMois} onAnnuler={onAnnuler} />
      ) : (
        <MoisAncien key={mois} mois={mois} locales={duMois} onAnnuler={onAnnuler} />
      )}
    </>
  );
}

/** Un mois passé n'est plus en entier sur l'appareil : on le demande au serveur. */
function MoisAncien({
  mois,
  locales,
  onAnnuler,
}: {
  mois: string;
  /** Ce que l'appareil a encore de ce mois. Plus à jour que le serveur : ses saisies y sont. */
  locales: DepenseAffichee[];
  onAnnuler?: (depense: DepenseAffichee) => void;
}) {
  const [recues, setRecues] = useState<DepenseAffichee[] | null>(null);
  const [message, setMessage] = useState("Chargement…");

  useEffect(() => {
    let actif = true;
    api.GET("/api/v1/depenses/", { params: { query: { mois: `${mois}-01` } } }).then(
      ({ data }) => {
        if (!actif) return;
        if (data) setRecues(data.map((depense) => ({ ...depense, enAttente: false })));
        else setMessage("Les dépenses n’ont pas pu être chargées.");
      },
      (erreur) => {
        if (!actif) return;
        setMessage(
          erreur instanceof HorsLigne
            ? "Les mois passés se consultent avec une connexion internet."
            : "Les dépenses n’ont pas pu être chargées.",
        );
      },
    );
    return () => {
      actif = false;
    };
  }, [mois]);

  if (!recues) return <Vide>{message}</Vide>;
  const surLAppareil = new Set(locales.map(({ id }) => id));
  const depenses = [...locales, ...recues.filter(({ id }) => !surLAppareil.has(id))].sort(
    (a, b) => Date.parse(b.cree_le) - Date.parse(a.cree_le),
  );
  return <Mois depenses={depenses} annulables={surLAppareil} onAnnuler={onAnnuler} />;
}

function Mois({
  depenses,
  annulables,
  onAnnuler,
}: {
  depenses: DepenseAffichee[];
  /** Absent : toutes. */
  annulables?: Set<string>;
  onAnnuler?: (depense: DepenseAffichee) => void;
}) {
  if (depenses.length === 0) return <Vide>Aucune dépense ce mois-là.</Vide>;
  const { total, nombre, remis, parCategorie } = resumer(depenses);
  return (
    <div className="space-y-4">
      <Carte>
        <p className="text-3xl font-semibold">{formaterMontant(total)}</p>
        <p className="text-sm text-texte-secondaire">
          {nombre} dépense{nombre > 1 && "s"}
        </p>
        {parCategorie.length > 1 && (
          <dl className="mt-3 space-y-1 text-sm">
            {parCategorie.map(({ code, libelle, total: montant }) => (
              <div key={code} className="flex justify-between gap-3">
                <dt className="text-texte-secondaire">{libelle}</dt>
                <dd className="font-medium">{formaterMontant(montant)}</dd>
              </div>
            ))}
          </dl>
        )}
        {remis > 0 && (
          <p className="mt-3 flex justify-between gap-3 border-t border-trait pt-3 text-sm">
            <span>Remis au propriétaire, à part</span>
            <span className="font-medium">{formaterMontant(remis)}</span>
          </p>
        )}
      </Carte>
      <Carte bordABord>
        <ul className="divide-y divide-trait">
          {depenses.map((depense) => (
            <LigneDepense
              key={depense.id}
              depense={depense}
              onAnnuler={!annulables || annulables.has(depense.id) ? onAnnuler : undefined}
            />
          ))}
        </ul>
      </Carte>
    </div>
  );
}

function LigneDepense({
  depense,
  onAnnuler,
}: {
  depense: DepenseAffichee;
  onAnnuler?: (depense: DepenseAffichee) => void;
}) {
  const { annulation } = depense;
  const barre = annulation ? "line-through" : "";
  return (
    <li className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`font-medium ${barre}`}>{libelleCategorie(depense.categorie)}</p>
          {depense.description && <p className={`wrap-anywhere ${barre}`}>{depense.description}</p>}
          <p className="text-sm text-texte-secondaire">
            {formaterDate(depense.cree_le)} · {depense.par} · {libelleOrigine(depense.origine)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <p className={`font-semibold ${barre}`}>{formaterMontant(depense.montant)}</p>
          {annulation && <Statut ton="alerte">Annulée</Statut>}
          {depense.enAttente && <Statut ton="attente">En attente</Statut>}
        </div>
      </div>
      {annulation ? (
        <p className="mt-1 text-sm">
          Annulée par {annulation.par} : {annulation.motif}
        </p>
      ) : depense.source_type ? (
        // Annulée seule, l'argent reviendrait et l’article resterait dans le stock.
        <p className="mt-1 text-sm text-texte-secondaire">Pour l’annuler, annule l’achat dans « Stock ».</p>
      ) : (
        onAnnuler && (
          <button
            type="button"
            onClick={() => onAnnuler(depense)}
            className="inline-flex min-h-12 cursor-pointer items-center text-sm text-primaire underline"
          >
            Annuler
          </button>
        )
      )}
    </li>
  );
}

type Nature = "depense" | "remise";
const NATURES: { code: Nature; libelle: string }[] = [
  { code: "depense", libelle: "Une dépense" },
  { code: "remise", libelle: "Remis au propriétaire" },
];

function FormulaireDepense({ onFermer }: { onFermer: () => void }) {
  const { moi, peut, ecrire } = useSession();
  const [nature, setNature] = useState<Nature>("depense");
  const [montant, setMontant] = useState<number | null>(null);
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const [description, setDescription] = useState("");
  const [origine, setOrigine] = useState<Origine>("especes");
  const [enCours, setEnCours] = useState(false);
  const remise = nature === "remise";
  const choisie = remise ? "remise" : categorie;

  function changerNature(suivante: Nature) {
    setNature(suivante);
    // Ce qui est remis au propriétaire vient forcément de la caisse.
    if (suivante === "remise" && origine === "hors_caisse") setOrigine("especes");
  }

  async function soumettre(event: FormEvent) {
    event.preventDefault();
    setEnCours(true);
    try {
      await ecrire("depense.creer", {
        id: crypto.randomUUID(),
        boutique_id: moi.boutiques[0].id,
        categorie: choisie,
        origine,
        montant,
        description: description.trim(),
      });
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>Argent sorti</Titre>
      <Carte>
        <form onSubmit={soumettre} className="space-y-4">
          <Choix libelle="Type de sortie" options={NATURES} valeur={nature} onValeur={changerNature} className="grid-cols-2" />
          <ChampMontant libelle="Montant, en FCFA" valeur={montant} onValeur={setMontant} required autoFocus />
          {!remise && (
            <div>
              <p className="mb-1 text-sm font-medium">Pour quoi ?</p>
              <Choix
                libelle="Pour quoi"
                options={CATEGORIES}
                valeur={categorie}
                onValeur={setCategorie}
                className="grid-cols-2"
              />
            </div>
          )}
          {(choisie === "papier" || choisie === "toner") && peut("stock.acheter") && (
            <p className="rounded-lg border border-attente p-3 text-sm">
              Papier, toner, plastiques, colle… ? Note plutôt l’achat dans{" "}
              <Link href="/stock" className="text-primaire underline">
                Stock
              </Link>{" "}
              : il entre dans le stock et la dépense s’écrit toute seule. Ne la note pas ici aussi.
            </p>
          )}
          <Champ
            libelle={choisie === "autre" ? "À quoi l’argent a servi" : "Précision (facultatif)"}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={200}
            pattern={choisie === "autre" ? ".*\\S.*" : undefined}
            required={choisie === "autre"}
          />
          <div>
            <p className="mb-1 text-sm font-medium">Argent pris dans</p>
            <Choix
              libelle="Argent pris dans"
              options={remise ? ORIGINES.filter(({ code }) => code !== "hors_caisse") : ORIGINES}
              valeur={origine}
              onValeur={setOrigine}
              className={remise ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}
            />
          </div>
          <p className="text-sm text-texte-secondaire">
            {origine === "hors_caisse"
              ? "La caisse ne bouge pas. C’est le bon choix si le propriétaire a payé de sa poche, ou si la caisse de ce jour-là est déjà clôturée."
              : "Note-la au moment où l’argent sort : la caisse en cours est diminuée tout de suite."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={enCours || !montant || !choisie}>
              Enregistrer
            </Bouton>
            <Bouton variante="secondaire" onClick={onFermer}>
              Retour
            </Bouton>
          </div>
        </form>
      </Carte>
    </>
  );
}

function FormulaireAnnulation({ depense, onFermer }: { depense: DepenseAffichee; onFermer: () => void }) {
  const { ecrire } = useSession();
  const [enCours, setEnCours] = useState(false);

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const motif = String(new FormData(event.currentTarget).get("motif")).trim();
    setEnCours(true);
    try {
      await ecrire("depense.annuler", { id: depense.id, motif });
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>Annuler la sortie d’argent</Titre>
      <Carte>
        <p className="text-3xl font-semibold">{formaterMontant(depense.montant)}</p>
        <p className="mb-4 text-sm text-texte-secondaire">
          {formaterDate(depense.cree_le)} · {libelleCategorie(depense.categorie)}
        </p>
        <form onSubmit={soumettre} className="space-y-4">
          <Champ libelle="Motif" name="motif" maxLength={300} pattern=".*\S.*" required autoFocus />
          <p className="text-sm text-texte-secondaire">
            {depense.origine !== "hors_caisse" && "L’argent est compté comme revenu dans la caisse maintenant. "}
            La ligne restera visible, barrée, avec ton nom et le motif.
          </p>
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={enCours}>
              Confirmer l’annulation
            </Bouton>
            <Bouton variante="secondaire" onClick={onFermer}>
              Retour
            </Bouton>
          </div>
        </form>
      </Carte>
    </>
  );
}
