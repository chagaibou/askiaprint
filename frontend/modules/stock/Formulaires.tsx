"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { type Origine, ORIGINES } from "@/modules/depenses/donnees";
import { formaterDate, formaterMontant } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Case, Champ, ChampMontant, Choix, Titre } from "@/noyau/ui";
import { ChampQuantite } from "./ChampQuantite";
import {
  type ArticleAffiche,
  type Conditionnement,
  CONDITIONNEMENTS,
  decrireEcart,
  ecartComptage,
  estConditionne,
  FAMILLES,
  type Famille,
  formaterQuantite,
  majuscule,
  type Mesure,
  NATURES,
  type SaisieAffichee,
  UNITES,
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

const enOptions = <Code extends string>(noms: Record<Code, { un: string }>) =>
  (Object.entries(noms) as [Code, { un: string }][]).map(([code, { un }]) => ({ code, libelle: majuscule(un) }));
const OPTIONS_UNITES = enOptions(UNITES);
const OPTIONS_CONDITIONNEMENTS = enOptions(CONDITIONNEMENTS);

export function FormulaireArticle({ article, onFermer }: { article: ArticleAffiche | null; onFermer: () => void }) {
  const { moi, ecrire } = useSession();
  const depart = article ?? FAMILLES[0].depart;
  const [nom, setNom] = useState(article?.nom ?? "");
  const [famille, setFamille] = useState<Famille>(article?.famille ?? "papier");
  const [unite, setUnite] = useState(depart.unite);
  const [conditionnement, setConditionnement] = useState(depart.conditionnement);
  const [parLot, setParLot] = useState(depart.feuilles_par_rame);
  const [seuil, setSeuil] = useState(depart.seuil);
  const [present, setPresent] = useState<number | null>(null);
  const [actif, setActif] = useState(article?.actif ?? true);
  const enLots = conditionnement !== "unite";
  const mesure: Mesure = { unite, conditionnement, feuilles_par_rame: enLots ? parLot : 1 };
  // Les quantités se relisent de zéro quand la façon de compter change.
  const cle = Object.values(mesure).join("/");

  function changerFamille(suivante: Famille) {
    setFamille(suivante);
    if (article) return;
    // Un nouvel article prend la façon de compter la plus courante de sa famille.
    const habitude = FAMILLES.find(({ code }) => code === suivante)!.depart;
    setUnite(habitude.unite);
    changerMesure(habitude.conditionnement, habitude.feuilles_par_rame);
    setSeuil(habitude.seuil);
  }

  function changerMesure(suivant: Conditionnement, par: number) {
    setConditionnement(suivant);
    setParLot(par);
    setPresent(null);
  }

  async function enregistrer() {
    const saisie = { nom: nom.trim(), famille, ...mesure, seuil, actif };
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
      titre={article ? "Modifier l’article" : "Nouvel article"}
      complet={nom.trim() !== "" && mesure.feuilles_par_rame > 0}
      onEnregistrer={enregistrer}
      onFermer={onFermer}
    >
      <Choix libelle="Famille" options={FAMILLES} valeur={famille} onValeur={changerFamille} className="grid-cols-2" />
      <Champ
        libelle="Nom"
        value={nom}
        onChange={(event) => setNom(event.target.value)}
        maxLength={120}
        placeholder={EXEMPLES[famille]}
        required
        autoFocus
      />
      <div>
        <p className="mb-1 text-sm font-medium">On l’utilise par</p>
        <Choix
          libelle="On l’utilise par"
          options={OPTIONS_UNITES}
          valeur={unite}
          onValeur={(suivante) => {
            setUnite(suivante);
            setPresent(null);
          }}
          className="grid-cols-3 sm:grid-cols-4"
        />
      </div>
      <div>
        <p className="mb-1 text-sm font-medium">On l’achète par</p>
        <Choix
          libelle="On l’achète par"
          options={OPTIONS_CONDITIONNEMENTS}
          valeur={conditionnement}
          onValeur={(suivant) => changerMesure(suivant, parLot > 1 ? parLot : 100)}
          className="grid-cols-3 sm:grid-cols-5"
        />
      </div>
      {enLots && (
        <Champ
          libelle={`${majuscule(UNITES[unite].plusieurs)} par ${CONDITIONNEMENTS[conditionnement].un}`}
          inputMode="numeric"
          value={parLot || ""}
          onChange={(event) => {
            const nombre = Number(event.target.value.replace(/\D/g, ""));
            if (nombre <= 100_000) changerMesure(conditionnement, nombre);
          }}
          required
        />
      )}
      {mesure.feuilles_par_rame > 0 && (
        <>
          {!article && (
            <>
              <ChampQuantite key={`present-${cle}`} legende="Présent maintenant" mesure={mesure} onValeur={setPresent} />
              <Aide>Compte aussi ce qui est entamé. Tu peux laisser vide et compter plus tard.</Aide>
            </>
          )}
          <ChampQuantite
            key={`seuil-${cle}-${famille}`}
            legende="Me prévenir quand il reste (facultatif)"
            mesure={mesure}
            depart={seuil}
            onValeur={setSeuil}
          />
          <Aide>À partir de ce niveau, l’article s’affiche «&nbsp;Bientôt fini&nbsp;». Laisse vide pour ne pas être prévenu.</Aide>
        </>
      )}
      {article && (
        <Case libelle="En service" checked={actif} onChange={(event) => setActif(event.target.checked)} />
      )}
    </Formulaire>
  );
}

const EXEMPLES: Record<Famille, string> = {
  papier: "A4 80 g",
  reliure: "Anneau 10 mm",
  encre: "Toner noir",
  fourniture: "Colle blanche",
};

type Paiement = Origine | "aucune";
const PAIEMENTS: { code: Paiement; libelle: string }[] = [...ORIGINES, { code: "aucune", libelle: "Pas de dépense" }];
const AIDES: Partial<Record<Paiement, string>> = {
  hors_caisse: "Une dépense est notée, mais la caisse ne bouge pas : le propriétaire a payé de sa poche, par exemple.",
  aucune:
    "Seul le stock est noté. C’est le bon choix si l’achat est déjà dans « Dépenses », ou s’il sera payé plus tard. Le jour du paiement, note-le dans « Dépenses ».",
};

export function FormulaireAchat({ article, onFermer }: { article: ArticleAffiche; onFermer: () => void }) {
  const { moi, ecrire } = useSession();
  const [quantite, setQuantite] = useState<number | null>(null);
  const [montant, setMontant] = useState<number | null>(null);
  const [fournisseur, setFournisseur] = useState("");
  const [paiement, setPaiement] = useState<Paiement>("especes");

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
                  // Les autres fournitures partagent la catégorie « Papier et fournitures ».
                  categorie: article.famille === "encre" ? "toner" : "papier",
                  origine: paiement,
                  description: `${article.nom}, ${formaterQuantite(quantite ?? 0, article)}`,
                },
        })
      }
    >
      <ChampQuantite legende="Quantité reçue" mesure={article} onValeur={setQuantite} autoFocus />
      <ChampMontant libelle="Prix total, en FCFA" valeur={montant} onValeur={setMontant} required />
      {quantite && montant ? (
        <Aide>
          Soit {formaterMontant(Math.round((montant * article.feuilles_par_rame) / quantite))} par{" "}
          {estConditionne(article) ? CONDITIONNEMENTS[article.conditionnement].un : UNITES[article.unite].un}.
        </Aide>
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
      <ChampQuantite legende="Quantité sortie" mesure={article} onValeur={setQuantite} autoFocus />
      <Champ
        libelle="Précision (facultatif)"
        value={motif}
        onChange={(event) => setMotif(event.target.value)}
        maxLength={300}
        placeholder={nature === "perte" ? "Abîmé, raté, périmé" : "Travail pour la boutique"}
      />
      <Aide>Ce que les ventes consomment sort tout seul. Note ici seulement le reste.</Aide>
    </Formulaire>
  );
}

export function FormulaireComptage({
  article,
  suivi,
  onFermer,
}: {
  article: ArticleAffiche;
  /** Une prestation le consomme : une baisse inexpliquée est un manque. */
  suivi: boolean;
  onFermer: () => void;
}) {
  const { moi, ecrire } = useSession();
  const [quantite, setQuantite] = useState<number | null>(null);
  const [motif, setMotif] = useState("");
  const [compare, setCompare] = useState(false);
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
            <ChampQuantite legende="Quantité présente" mesure={article} depart={quantite} onValeur={setQuantite} autoFocus />
            <Aide>Compte ce qui est fermé, puis ce qui est entamé ou resté dans les machines.</Aide>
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
          <ChampQuantite legende="Quantité présente" mesure={article} onValeur={setQuantite} autoFocus />
          <Aide>C’est le premier comptage de cet article : il donne le stock de départ.</Aide>
        </>
      ) : (
        <>
          <p className={`text-2xl font-semibold ${ecart < 0 && suivi ? "text-alerte" : ""}`}>{decrireEcart(ecart, article, suivi)}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-texte-secondaire">Compté</dt>
              <dd className="font-medium">{formaterQuantite(quantite ?? 0, article)}</dd>
            </div>
            <div>
              <dt className="text-texte-secondaire">{suivi ? "Attendu" : "Avant"}</dt>
              <dd className="font-medium">{formaterQuantite(article.feuilles, article)}</dd>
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
        {NATURES[saisie.nature]} : {formaterQuantite(saisie.quantite, article)}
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
