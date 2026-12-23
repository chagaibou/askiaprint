"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { libelleOrigine } from "@/modules/depenses/donnees";
import { usePrestations } from "@/modules/catalogue/usePrestations";
import { api, HorsLigne } from "@/noyau/api/client";
import { formaterDate, formaterMontant, simplifier } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Champ, Statut, Titre, Vide } from "@/noyau/ui";
import { Compositions } from "./Compositions";
import {
  type ArticleAffiche,
  decrireEcart,
  ecartComptage,
  etatStock,
  estSuivi,
  FAMILLES,
  formaterQuantite,
  NATURES,
  type Saisie,
  type SaisieAffichee,
} from "./donnees";
import {
  FormulaireAchat,
  FormulaireAnnulation,
  FormulaireArticle,
  FormulaireComptage,
  FormulaireSortie,
} from "./Formulaires";
import { useStock } from "./useStock";

type Vue = "liste" | "nouveau" | "compositions";

export function EcranStock() {
  const { peut } = useSession();
  const stock = useStock();
  const prestations = usePrestations();
  const [vue, setVue] = useState<Vue>("liste");
  const [recherche, setRecherche] = useState("");
  const [ouvert, setOuvert] = useState<string | null>(null);
  if (!stock || !prestations) return null;

  const fermer = () => setVue("liste");
  const article = stock.articles.find(({ id }) => id === ouvert);
  if (article) {
    return (
      <DetailArticle
        key={article.id}
        article={article}
        suivi={estSuivi(article, stock)}
        saisies={stock.saisies.filter(({ article_id }) => article_id === article.id)}
        onFermer={() => setOuvert(null)}
      />
    );
  }
  if (vue === "nouveau") return <FormulaireArticle article={null} onFermer={fermer} />;
  const enVente = prestations.filter(({ actif }) => actif);
  if (vue === "compositions") return <Compositions stock={stock} prestations={enVente} onFermer={fermer} />;

  const trouves = stock.articles.filter(({ nom }) => simplifier(nom).includes(simplifier(recherche)));
  const aRegler = enVente.filter(({ id }) => !stock.compositions.has(id)).length;
  return (
    <>
      <Titre
        action={
          peut("stock.gerer") && (
            <Bouton onClick={() => setVue("nouveau")}>
              <Plus aria-hidden className="size-5" />
              Ajouter
            </Bouton>
          )
        }
      >
        Stock
      </Titre>
      {stock.articles.length === 0 ? (
        <Vide>
          {peut("stock.gerer")
            ? "Ajoute ton premier article : un papier, un anneau de reliure, une colle…"
            : "Aucun article pour le moment. Demande au propriétaire de les ajouter."}
        </Vide>
      ) : (
        <div className="space-y-4">
          {stock.articles.length > 8 && (
            <Champ
              libelle="Chercher un article"
              type="search"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
            />
          )}
          {trouves.length === 0 && <Vide>Aucun article ne correspond.</Vide>}
          {FAMILLES.map(({ code, libelle }) => {
            const articles = trouves.filter(({ famille }) => famille === code);
            return (
              articles.length > 0 && (
                <section key={code} aria-label={libelle}>
                  <h2 className="mb-1 text-sm font-medium text-texte-secondaire">{libelle}</h2>
                  <Carte bordABord>
                    <ul className="divide-y divide-trait">
                      {articles.map((fiche) => (
                        <li key={fiche.id}>
                          <button
                            type="button"
                            onClick={() => setOuvert(fiche.id)}
                            className="flex min-h-16 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left hover:bg-fond"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block font-medium wrap-anywhere">{fiche.nom}</span>
                              <span className="block text-sm">{formaterQuantite(fiche.feuilles, fiche)}</span>
                            </span>
                            <EtatArticle article={fiche} />
                            <ChevronRight aria-hidden className="size-5 shrink-0 text-texte-secondaire" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Carte>
                </section>
              )
            );
          })}
          <Carte>
            <h2 className="font-medium">Consommé par prestation</h2>
            <p className="text-sm text-texte-secondaire">
              {aRegler > 0
                ? `${aRegler} prestation${aRegler > 1 ? "s" : ""} à régler : ${aRegler > 1 ? "leurs" : "ses"} ventes ne sortent encore rien du stock.`
                : "Chaque vente sort toute seule ce qu’elle consomme."}
            </p>
            <Bouton variante="secondaire" className="mt-3" onClick={() => setVue("compositions")}>
              {peut("stock.gerer") && aRegler > 0 ? "Régler" : "Voir"}
            </Bouton>
          </Carte>
        </div>
      )}
    </>
  );
}

function EtatArticle({ article }: { article: ArticleAffiche }) {
  const etat = etatStock(article);
  return (
    <span className="flex shrink-0 flex-col items-end">
      {!article.actif && <Statut ton="neutre">Rangé</Statut>}
      {article.actif && etat === "bas" && <Statut ton="alerte">Bientôt fini</Statut>}
      {article.actif && etat === "a_compter" && <Statut ton="attente">À compter</Statut>}
      {article.enAttente && <Statut ton="attente">En attente</Statut>}
    </span>
  );
}

type Action = "acheter" | "compter" | "sortir" | "modifier";

function DetailArticle({
  article,
  suivi,
  saisies,
  onFermer,
}: {
  article: ArticleAffiche;
  suivi: boolean;
  saisies: SaisieAffichee[];
  onFermer: () => void;
}) {
  const { peut } = useSession();
  const [action, setAction] = useState<Action | null>(null);
  const [aAnnuler, setAAnnuler] = useState<SaisieAffichee | null>(null);
  const terminer = () => setAction(null);

  if (action === "acheter") return <FormulaireAchat article={article} onFermer={terminer} />;
  if (action === "compter") return <FormulaireComptage article={article} suivi={suivi} onFermer={terminer} />;
  if (action === "sortir") return <FormulaireSortie article={article} onFermer={terminer} />;
  if (action === "modifier") return <FormulaireArticle article={article} onFermer={terminer} />;
  if (aAnnuler) return <FormulaireAnnulation saisie={aAnnuler} article={article} onFermer={() => setAAnnuler(null)} />;

  return (
    <>
      <Titre
        action={
          <Bouton variante="secondaire" onClick={onFermer}>
            Retour
          </Bouton>
        }
      >
        {article.nom}
      </Titre>
      <div className="space-y-4">
        <Carte>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-2xl font-semibold">{formaterQuantite(article.feuilles, article)}</p>
            <EtatArticle article={article} />
          </div>
          <p className="text-sm text-texte-secondaire">
            {article.compte_le ? `Compté le ${formaterDate(article.compte_le)}` : "Jamais compté"}
          </p>
          {!suivi && (
            <p className="mt-2 text-sm text-texte-secondaire">
              Aucune prestation ne le consomme : compte-le de temps en temps pour voir ce qui a été utilisé.
            </p>
          )}
          {article.feuilles < 0 && (
            <p className="mt-2 text-sm">Il en est sorti plus que ce qui était noté. Compte-le pour repartir juste.</p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {peut("stock.acheter") && <Bouton onClick={() => setAction("acheter")}>Noter un achat</Bouton>}
            {peut("stock.compter") && (
              <Bouton variante="secondaire" onClick={() => setAction("compter")}>
                Compter
              </Bouton>
            )}
            {peut("stock.sortir") && (
              <Bouton variante="secondaire" onClick={() => setAction("sortir")}>
                Noter une sortie
              </Bouton>
            )}
            {peut("stock.gerer") && (
              <Bouton variante="secondaire" onClick={() => setAction("modifier")}>
                Modifier
              </Bouton>
            )}
          </div>
        </Carte>
        <Historique article={article} suivi={suivi} saisies={saisies} onAnnuler={peut("stock.annuler") ? setAAnnuler : undefined} />
      </div>
    </>
  );
}

function Historique({
  article,
  suivi,
  saisies,
  onAnnuler,
}: {
  article: ArticleAffiche;
  suivi: boolean;
  saisies: SaisieAffichee[];
  onAnnuler?: (saisie: SaisieAffichee) => void;
}) {
  const [anciennes, setAnciennes] = useState<Saisie[]>([]);
  const [message, setMessage] = useState("");
  const [fini, setFini] = useState(false);
  const recentes = new Set(saisies.map(({ id }) => id));
  const plusAnciennes = anciennes.filter(({ id }) => !recentes.has(id));

  async function voirPlus() {
    const avant = (plusAnciennes.at(-1) ?? saisies.at(-1))?.cree_le ?? new Date().toISOString();
    setMessage("");
    try {
      const { data } = await api.GET("/api/v1/stock/saisies", { params: { query: { article: article.id, avant } } });
      if (!data) return setMessage("L’historique n’a pas pu être chargé.");
      setAnciennes([...plusAnciennes, ...data]);
      setFini(data.length === 0);
    } catch (erreur) {
      if (!(erreur instanceof HorsLigne)) throw erreur;
      setMessage("Au-delà d’un mois, l’historique se consulte avec une connexion internet.");
    }
  }

  return (
    <section aria-labelledby="historique" className="space-y-3">
      <h2 id="historique" className="font-semibold">
        Achats, sorties et comptages
      </h2>
      {saisies.length + plusAnciennes.length > 0 && (
        <Carte bordABord>
          <ul className="divide-y divide-trait">
            {saisies.map((saisie) => (
              <LigneSaisie key={saisie.id} saisie={saisie} article={article} suivi={suivi} enAttente={saisie.enAttente}>
                {onAnnuler && !saisie.annulation && (
                  <button
                    type="button"
                    onClick={() => onAnnuler(saisie)}
                    className="inline-flex min-h-12 cursor-pointer items-center text-sm text-primaire underline"
                  >
                    Annuler
                  </button>
                )}
              </LigneSaisie>
            ))}
            {plusAnciennes.map((saisie) => (
              <LigneSaisie key={saisie.id} saisie={saisie} article={article} suivi={suivi} />
            ))}
          </ul>
        </Carte>
      )}
      {message && <Vide>{message}</Vide>}
      {fini ? (
        <p className="text-center text-sm text-texte-secondaire">Rien de plus ancien.</p>
      ) : (
        <Bouton variante="secondaire" className="w-full" onClick={() => void voirPlus()}>
          Voir plus ancien
        </Bouton>
      )}
    </section>
  );
}

function LigneSaisie({
  saisie,
  article,
  suivi,
  enAttente,
  children,
}: {
  saisie: Saisie;
  article: ArticleAffiche;
  suivi: boolean;
  enAttente?: boolean;
  children?: React.ReactNode;
}) {
  const { annulation, nature, montant } = saisie;
  const ecart = ecartComptage(saisie);
  const signe = nature === "achat" ? "+" : nature === "comptage" ? "" : "-";
  const barre = annulation ? "line-through" : "";
  return (
    <li className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`font-medium ${barre}`}>{NATURES[nature]}</p>
          <p className="text-sm text-texte-secondaire">
            {formaterDate(saisie.cree_le)} · {saisie.par}
          </p>
          {montant && (
            <p className="text-sm">
              {formaterMontant(montant)} · {saisie.origine ? libelleOrigine(saisie.origine) : "Pas de dépense"}
              {saisie.fournisseur && ` · ${saisie.fournisseur}`}
            </p>
          )}
          {saisie.motif && <p className="text-sm wrap-anywhere">{saisie.motif}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-right">
          <p className={`font-semibold ${barre}`}>
            {signe}
            {formaterQuantite(saisie.quantite, article)}
          </p>
          {annulation && <Statut ton="alerte">Annulé</Statut>}
          {!annulation && ecart !== null && (
            <Statut ton={ecart === 0 ? "succes" : ecart < 0 && !suivi ? "neutre" : "alerte"}>
              {decrireEcart(ecart, article, suivi)}
            </Statut>
          )}
          {!annulation && saisie.premier && <span className="text-sm text-texte-secondaire">Stock de départ</span>}
          {enAttente && <Statut ton="attente">En attente</Statut>}
        </div>
      </div>
      {annulation && (
        <p className="mt-1 text-sm">
          Annulé par {annulation.par} : {annulation.motif}
        </p>
      )}
      {children}
    </li>
  );
}
