"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { PrestationAffichee } from "@/modules/catalogue/donnees";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Case, Champ, Choix, Statut, Titre, Vide } from "@/noyau/ui";
import { decrireComposition, type Stock } from "./donnees";
import { Formulaire } from "./Formulaires";

/** Ce que chaque prestation consomme : c'est ce qui fait baisser le stock à la vente. */
export function Compositions({
  stock,
  prestations,
  onFermer,
}: {
  stock: Stock;
  prestations: PrestationAffichee[];
  onFermer: () => void;
}) {
  const { peut } = useSession();
  const [choisie, setChoisie] = useState<PrestationAffichee | null>(null);
  if (choisie) return <FormulaireComposition prestation={choisie} stock={stock} onFermer={() => setChoisie(null)} />;

  return (
    <>
      <Titre
        action={
          <Bouton variante="secondaire" onClick={onFermer}>
            Retour
          </Bouton>
        }
      >
        Papier par prestation
      </Titre>
      {prestations.length === 0 ? (
        <Vide>Ajoute d’abord des prestations dans « Tarifs ».</Vide>
      ) : (
        <Carte bordABord>
          <ul className="divide-y divide-trait">
            {prestations.map((prestation) => {
              const composition = stock.compositions.get(prestation.id);
              return (
                <li key={prestation.id}>
                  <button
                    type="button"
                    disabled={!peut("stock.gerer")}
                    onClick={() => setChoisie(prestation)}
                    className="flex min-h-14 w-full flex-wrap items-center justify-between gap-x-3 px-4 py-2 text-left enabled:cursor-pointer enabled:hover:bg-fond"
                  >
                    <span className="font-medium wrap-anywhere">{prestation.nom}</span>
                    {composition ? (
                      <span className="text-sm text-texte-secondaire">
                        {decrireComposition(composition, stock.articles)}
                      </span>
                    ) : (
                      <Statut ton="attente">À régler</Statut>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </Carte>
      )}
    </>
  );
}

interface LigneSaisie {
  article_id: string | null;
  feuilles: number;
  pour: number;
}

const NOUVELLE: LigneSaisie = { article_id: null, feuilles: 1, pour: 1 };
const LIGNES_MAX = 10; // Même limite que le serveur.

function FormulaireComposition({
  prestation,
  stock,
  onFermer,
}: {
  prestation: PrestationAffichee;
  stock: Stock;
  onFermer: () => void;
}) {
  const { ecrire } = useSession();
  const actuelle = stock.compositions.get(prestation.id);
  const enService = stock.articles.filter(({ actif }) => actif);
  const [sansPapier, setSansPapier] = useState(actuelle?.lignes.length === 0);
  const [lignes, setLignes] = useState<LigneSaisie[]>(
    actuelle?.lignes.length
      ? actuelle.lignes.map(({ article_id, feuilles, pour }) => ({ article_id, feuilles, pour: pour ?? 1 }))
      : [enService.length === 1 ? { ...NOUVELLE, article_id: enService[0].id } : NOUVELLE],
  );

  const changer = (rang: number, champs: Partial<LigneSaisie>) =>
    setLignes(lignes.map((ligne, r) => (r === rang ? { ...ligne, ...champs } : ligne)));
  const nombre = (texte: string) => Math.min(Number(texte.replace(/\D/g, "")), 10_000);
  const choisis = lignes.map(({ article_id }) => article_id);

  return (
    <Formulaire
      titre={prestation.nom}
      complet={sansPapier || lignes.every(({ article_id, feuilles, pour }) => article_id && feuilles && pour)}
      onFermer={onFermer}
      onEnregistrer={() =>
        ecrire("composition.definir", {
          id: prestation.id,
          version: actuelle?.version ?? 0,
          lignes: sansPapier ? [] : lignes,
        })
      }
    >
      <Case
        libelle="Cette prestation n’utilise pas de papier"
        checked={sansPapier}
        onChange={(event) => setSansPapier(event.target.checked)}
      />
      {!sansPapier && (
        <>
          {lignes.map((ligne, rang) => (
            <fieldset key={rang} className="space-y-3 rounded-lg border border-trait p-3">
              <legend className="px-1 text-sm font-medium">Papier{lignes.length > 1 && ` ${rang + 1}`}</legend>
              <Choix
                libelle="Papier utilisé"
                // Un papier rangé reste visible s'il était déjà choisi.
                options={stock.articles
                  .filter(({ id, actif }) => id === ligne.article_id || (actif && !choisis.includes(id)))
                  .map(({ id, nom }) => ({ code: id, libelle: nom }))}
                valeur={ligne.article_id}
                onValeur={(article_id) => changer(rang, { article_id })}
                className="grid-cols-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <Champ
                  libelle="Feuilles utilisées"
                  inputMode="numeric"
                  value={ligne.feuilles || ""}
                  onChange={(event) => changer(rang, { feuilles: nombre(event.target.value) })}
                />
                <Champ
                  libelle="Quantité vendue"
                  inputMode="numeric"
                  value={ligne.pour || ""}
                  onChange={(event) => changer(rang, { pour: nombre(event.target.value) })}
                />
              </div>
              {lignes.length > 1 && (
                <Bouton variante="secondaire" onClick={() => setLignes(lignes.filter((_, r) => r !== rang))}>
                  <Trash2 aria-hidden className="size-5" />
                  Retirer ce papier
                </Bouton>
              )}
            </fieldset>
          ))}
          <p className="text-sm text-texte-secondaire">
            Photocopie simple : 1 feuille pour 1. Recto verso : 1 feuille pour 2 pages vendues.
          </p>
          {lignes.length < Math.min(enService.length, LIGNES_MAX) && (
            <Bouton variante="secondaire" onClick={() => setLignes([...lignes, NOUVELLE])}>
              <Plus aria-hidden className="size-5" />
              Un autre papier
            </Bouton>
          )}
        </>
      )}
      <p className="text-sm text-texte-secondaire">Les ventes déjà faites ne changent pas.</p>
    </Formulaire>
  );
}
