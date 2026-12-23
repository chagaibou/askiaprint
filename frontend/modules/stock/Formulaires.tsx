"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { type Origine, ORIGINES } from "@/modules/depenses/donnees";
import { formaterDate, formaterMontant } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Case, Champ, ChampMontant, Choix, Titre } from "@/noyau/ui";
import { ChampFeuilles } from "./ChampFeuilles";
import {
  type ArticleAffiche,
  decrireEcart,
  ecartComptage,
  formaterFeuilles,
  NATURES,
  type SaisieAffichee,
} from "./donnees";

/** Le cadre commun : titre, champs, « Enregistrer » et « Retour ». */
export function Formulaire({
  titre,
  bouton = "Enregistrer",
  complet = true,
  onEnregistrer,
  onFermer,
  children,
}: {
  titre: string;
  bouton?: string;
  complet?: boolean;
  onEnregistrer: () => Promise<void>;
  onFermer: () => void;
  children: ReactNode;
}) {
  const [enCours, setEnCours] = useState(false);

  async function soumettre(event: FormEvent) {
    event.preventDefault();
    setEnCours(true);
    try {
      await onEnregistrer();
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>{titre}</Titre>
      <Carte>
        <form onSubmit={soumettre} className="space-y-4">
          {children}
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={enCours || !complet}>
              {bouton}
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

const Aide = ({ children }: { children: ReactNode }) => <p className="text-sm text-texte-secondaire">{children}</p>;

export function FormulaireArticle({ article, onFermer }: { article: ArticleAffiche | null; onFermer: () => void }) {
  const { moi, ecrire } = useSession();
  const [nom, setNom] = useState(article?.nom ?? "");
  const [parRame, setParRame] = useState(article?.feuilles_par_rame ?? 500);
  const [seuil, setSeuil] = useState<number | null>(article ? article.seuil : 1_000);
  const [present, setPresent] = useState<number | null>(null);
  const [actif, setActif] = useState(article?.actif ?? true);

  async function enregistrer() {
    const saisie = { nom: nom.trim(), feuilles_par_rame: parRame, seuil, actif };
    if (article) {
      await ecrire("article.modifier", { id: article.id, version: article.version, ...saisie });
      return;
    }
    const id = crypto.randomUUID();
    await ecrire("article.creer", { id, ...saisie });
    if (present !== null) {
      await ecrire("stock.compter", {
        id: crypto.randomUUID(),
        boutique_id: moi.boutiques[0].id,
        article_id: id,
        quantite: present,
        motif: "",
      });
    }
  }

  return (
    <Formulaire
      titre={article ? "Modifier le papier" : "Nouveau papier"}
      complet={nom.trim() !== "" && parRame > 0}
      onEnregistrer={enregistrer}
      onFermer={onFermer}
    >
      <Champ
        libelle="Nom"
        value={nom}
        onChange={(event) => setNom(event.target.value)}
        maxLength={120}
        placeholder="A4 80 g"
        required
        autoFocus
      />
      <Champ
        libelle="Feuilles dans une rame"
        inputMode="numeric"
        value={parRame || ""}
        onChange={(event) => {
          const nombre = Number(event.target.value.replace(/\D/g, ""));
          if (nombre <= 100_000) setParRame(nombre);
        }}
        required
      />
      {parRame > 0 && (
        <>
          {!article && (
            <>
              <ChampFeuilles key={`present-${parRame}`} legende="Papier présent maintenant" parRame={parRame} onValeur={setPresent} />
              <Aide>Compte aussi la rame ouverte. Tu peux laisser vide et compter plus tard.</Aide>
            </>
          )}
          <ChampFeuilles
            key={`seuil-${parRame}`}
            legende="Me prévenir quand il reste"
            parRame={parRame}
            depart={seuil}
            onValeur={setSeuil}
          />
        </>
      )}
      {article && (
        <Case libelle="En service" checked={actif} onChange={(event) => setActif(event.target.checked)} />
      )}
    </Formulaire>
  );
}

type Paiement = Origine | "aucune";
const PAIEMENTS: { code: Paiement; libelle: string }[] = [...ORIGINES, { code: "aucune", libelle: "Pas de dépense" }];
const AIDES: Partial<Record<Paiement, string>> = {
  hors_caisse: "Une dépense est notée, mais la caisse ne bouge pas : le propriétaire a payé de sa poche, par exemple.",
  aucune:
    "Seul le papier est noté. C’est le bon choix si l’achat est déjà dans « Dépenses », ou s’il sera payé plus tard. Le jour du paiement, note-le dans « Dépenses ».",
};

export function FormulaireAchat({ article, onFermer }: { article: ArticleAffiche; onFermer: () => void }) {
  const { moi, ecrire } = useSession();
  const [quantite, setQuantite] = useState<number | null>(null);
  const [montant, setMontant] = useState<number | null>(null);
  const [fournisseur, setFournisseur] = useState("");
  const [paiement, setPaiement] = useState<Paiement>("especes");
  const parRame = article.feuilles_par_rame;

  return (
    <Formulaire
      titre={`Achat : ${article.nom}`}
      complet={Boolean(quantite && montant)}
      onFermer={onFermer}
      onEnregistrer={() =>
        ecrire("achat.creer", {
          id: crypto.randomUUID(),
          boutique_id: moi.boutiques[0].id,
          article_id: article.id,
          quantite,
          montant,
          fournisseur: fournisseur.trim(),
          depense:
            paiement === "aucune"
              ? null
              : {
                  id: crypto.randomUUID(),
                  categorie: "papier",
                  origine: paiement,
                  description: `${article.nom}, ${formaterFeuilles(quantite ?? 0, parRame)}`,
                },
        })
      }
    >
      <ChampFeuilles legende="Quantité reçue" parRame={parRame} onValeur={setQuantite} autoFocus />
      <ChampMontant libelle="Prix total, en FCFA" valeur={montant} onValeur={setMontant} required />
      {quantite && montant ? (
        <Aide>Soit {formaterMontant(Math.round((montant * parRame) / quantite))} la rame.</Aide>
      ) : null}
      <Champ
        libelle="Fournisseur (facultatif)"
        value={fournisseur}
        onChange={(event) => setFournisseur(event.target.value)}
        maxLength={120}
      />
      <div>
        <p className="mb-1 text-sm font-medium">Argent pris dans</p>
        <Choix
          libelle="Argent pris dans"
          options={PAIEMENTS}
          valeur={paiement}
          onValeur={setPaiement}
          className="grid-cols-2 sm:grid-cols-3"
        />
      </div>
      <Aide>
        {AIDES[paiement] ??
          "La dépense s’écrit toute seule et la caisse est diminuée. Ne la note pas une deuxième fois dans « Dépenses »."}
      </Aide>
    </Formulaire>
  );
}

type Sortie = "perte" | "usage_interne";
const SORTIES: { code: Sortie; libelle: string }[] = [
  { code: "perte", libelle: NATURES.perte },
  { code: "usage_interne", libelle: NATURES.usage_interne },
];

export function FormulaireSortie({ article, onFermer }: { article: ArticleAffiche; onFermer: () => void }) {
  const { moi, ecrire } = useSession();
  const [nature, setNature] = useState<Sortie>("perte");
  const [quantite, setQuantite] = useState<number | null>(null);
  const [motif, setMotif] = useState("");

  return (
    <Formulaire
      titre={`Sortie : ${article.nom}`}
      complet={Boolean(quantite)}
      onFermer={onFermer}
      onEnregistrer={() =>
        ecrire("stock.sortir", {
          id: crypto.randomUUID(),
          boutique_id: moi.boutiques[0].id,
          article_id: article.id,
          nature,
          quantite,
          motif: motif.trim(),
        })
      }
    >
      <Choix libelle="Type de sortie" options={SORTIES} valeur={nature} onValeur={setNature} className="grid-cols-2" />
      <ChampFeuilles legende="Quantité sortie" parRame={article.feuilles_par_rame} onValeur={setQuantite} autoFocus />
      <Champ
        libelle="Précision (facultatif)"
        value={motif}
        onChange={(event) => setMotif(event.target.value)}
        maxLength={300}
        placeholder={nature === "perte" ? "Bourrage de la machine" : "Affiches de la boutique"}
      />
      <Aide>Le papier des ventes sort tout seul. Note ici seulement le reste.</Aide>
    </Formulaire>
  );
}

export function FormulaireComptage({ article, onFermer }: { article: ArticleAffiche; onFermer: () => void }) {
  const { moi, ecrire } = useSession();
  const [quantite, setQuantite] = useState<number | null>(null);
  const [motif, setMotif] = useState("");
  const [compare, setCompare] = useState(false);
  const parRame = article.feuilles_par_rame;
  const premier = !article.compte_le;
  const ecart = (quantite ?? 0) - article.feuilles;

  if (!compare && !premier) {
    // On compte avant de voir le chiffre attendu, comme pour la caisse.
    return (
      <>
        <Titre>Compter : {article.nom}</Titre>
        <Carte>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setCompare(true);
            }}
            className="space-y-4"
          >
            <ChampFeuilles legende="Papier présent" parRame={parRame} depart={quantite} onValeur={setQuantite} autoFocus />
            <Aide>Compte les rames fermées, puis la rame ouverte et le papier resté dans les machines.</Aide>
            <div className="flex flex-wrap gap-2">
              <Bouton type="submit" disabled={quantite === null}>
                Comparer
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

  return (
    <Formulaire
      titre={`Compter : ${article.nom}`}
      bouton="Enregistrer le comptage"
      complet={quantite !== null}
      onFermer={onFermer}
      onEnregistrer={() =>
        ecrire("stock.compter", {
          id: crypto.randomUUID(),
          boutique_id: moi.boutiques[0].id,
          article_id: article.id,
          quantite,
          motif: motif.trim(),
        })
      }
    >
      {premier ? (
        <>
          <ChampFeuilles legende="Papier présent" parRame={parRame} onValeur={setQuantite} autoFocus />
          <Aide>C’est le premier comptage de ce papier : il donne le stock de départ.</Aide>
        </>
      ) : (
        <>
          <p className={`text-2xl font-semibold ${ecart < 0 ? "text-alerte" : ""}`}>{decrireEcart(ecart, parRame)}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-texte-secondaire">Compté</dt>
              <dd className="font-medium">{formaterFeuilles(quantite ?? 0, parRame)}</dd>
            </div>
            <div>
              <dt className="text-texte-secondaire">Attendu</dt>
              <dd className="font-medium">{formaterFeuilles(article.feuilles, parRame)}</dd>
            </div>
          </dl>
          {ecart !== 0 && (
            <Champ
              libelle="Pourquoi ? (facultatif)"
              value={motif}
              onChange={(event) => setMotif(event.target.value)}
              maxLength={300}
            />
          )}
          <button
            type="button"
            onClick={() => setCompare(false)}
            className="inline-flex min-h-12 cursor-pointer items-center text-sm text-primaire underline"
          >
            Recompter
          </button>
        </>
      )}
    </Formulaire>
  );
}

export function FormulaireAnnulation({
  saisie,
  article,
  onFermer,
}: {
  saisie: SaisieAffichee;
  article: ArticleAffiche;
  onFermer: () => void;
}) {
  const { ecrire } = useSession();
  const [motif, setMotif] = useState("");
  const ecart = ecartComptage(saisie);
  return (
    <Formulaire
      titre="Annuler la saisie"
      bouton="Confirmer l’annulation"
      complet={motif.trim() !== ""}
      onFermer={onFermer}
      onEnregistrer={() => ecrire("stock.annuler", { id: saisie.id, motif: motif.trim() })}
    >
      <p className="text-2xl font-semibold">
        {NATURES[saisie.nature]} : {formaterFeuilles(saisie.quantite, article.feuilles_par_rame)}
      </p>
      <Aide>
        {article.nom} · {formaterDate(saisie.cree_le)}
      </Aide>
      <Champ libelle="Motif" value={motif} onChange={(event) => setMotif(event.target.value)} maxLength={300} required autoFocus />
      <Aide>
        {saisie.origine && "La dépense de cet achat est annulée aussi. "}
        {saisie.origine && saisie.origine !== "hors_caisse" && "L’argent est compté comme revenu dans la caisse maintenant. "}
        {ecart !== null && "Le niveau revient à celui d’avant ce comptage. "}
        La ligne restera visible, barrée, avec ton nom et le motif.
      </Aide>
    </Formulaire>
  );
}
