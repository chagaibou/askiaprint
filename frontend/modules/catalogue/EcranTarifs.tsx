"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Star } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { formaterMontant } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Case, Champ, Statut, Titre, Vide } from "@/noyau/ui";
import { chercherPrestations, type PrestationAffichee, type SaisiePrestation } from "./donnees";
import { usePrestations } from "./usePrestations";

export function EcranTarifs() {
  const { base, peut, ecrire } = useSession();
  const router = useRouter();
  const aReprendre = useSearchParams().get("reprendre");
  const prestations = usePrestations();
  const [recherche, setRecherche] = useState("");
  const [edition, setEdition] = useState<PrestationAffichee | "nouvelle" | null>(null);

  // Une saisie refusée par le serveur, rouverte depuis « Envois ».
  const refusee = useLiveQuery(
    async () => (aReprendre ? await base.operations.where("id").equals(aReprendre).first() : undefined),
    [base, aReprendre],
  );

  if (!prestations) return null;
  const peutGerer = peut("catalogue.gerer");

  async function enregistrer(prestation: PrestationAffichee | null, saisie: SaisiePrestation) {
    if (prestation) {
      await ecrire("prestation.modifier", { id: prestation.id, version: prestation.version, ...saisie });
    } else await ecrire("prestation.creer", { id: crypto.randomUUID(), ...saisie });
  }

  if (peutGerer && refusee) {
    // Une modification repart de la fiche actuelle ; une création refusée recommence à neuf.
    const actuelle =
      refusee.type === "prestation.modifier" ? prestations.find((p) => p.id === refusee.donnees.id) : undefined;
    return (
      <FormulairePrestation
        titre="Corriger la saisie"
        depart={refusee.donnees as unknown as SaisiePrestation}
        onFermer={() => router.replace("/envois")}
        onEnregistrer={async (saisie) => {
          await enregistrer(actuelle ?? null, saisie);
          await base.operations.where("id").equals(refusee.id).delete();
          router.replace("/tarifs");
        }}
      />
    );
  }

  if (peutGerer && edition) {
    const prestation = edition === "nouvelle" ? null : edition;
    return (
      <FormulairePrestation
        titre={prestation ? "Modifier la prestation" : "Nouvelle prestation"}
        depart={prestation}
        onFermer={() => setEdition(null)}
        onEnregistrer={async (saisie) => {
          await enregistrer(prestation, saisie);
          setEdition(null);
        }}
      />
    );
  }

  const trouvees = chercherPrestations(prestations, recherche);
  return (
    <>
      <Titre
        action={
          peutGerer && (
            <Bouton onClick={() => setEdition("nouvelle")}>
              <Plus aria-hidden className="size-5" />
              Ajouter
            </Bouton>
          )
        }
      >
        Tarifs
      </Titre>
      <Champ
        libelle="Chercher une prestation"
        type="search"
        value={recherche}
        onChange={(event) => setRecherche(event.target.value)}
      />
      <div className="mt-4">
        {trouvees.length === 0 ? (
          <Vide>{recherche ? "Aucune prestation ne correspond." : "Aucune prestation pour le moment."}</Vide>
        ) : (
          <Carte bordABord>
            <ul className="divide-y divide-trait">
              {trouvees.map((prestation) => (
                <li key={prestation.id}>
                  <button
                    type="button"
                    disabled={!peutGerer}
                    onClick={() => setEdition(prestation)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left enabled:cursor-pointer enabled:hover:bg-fond"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium">{prestation.nom}</span>
                      {prestation.favori && <Star aria-label="Favori" className="size-4 shrink-0 fill-attente text-attente" />}
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <span className="font-semibold">{formaterMontant(prestation.prix_unitaire)}</span>
                      {!prestation.actif && <Statut ton="neutre">Retirée de la vente</Statut>}
                      {prestation.enAttente && <Statut ton="attente">En attente</Statut>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Carte>
        )}
      </div>
    </>
  );
}

function FormulairePrestation({
  titre,
  depart,
  onEnregistrer,
  onFermer,
}: {
  titre: string;
  depart: SaisiePrestation | null;
  onEnregistrer: (saisie: SaisiePrestation) => Promise<void>;
  onFermer: () => void;
}) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    const prix_unitaire = Number(champs.get("prix_unitaire"));
    const prix_minimum = Number(champs.get("prix_minimum")) || null;
    if (prix_minimum && prix_minimum > prix_unitaire) {
      return setErreur("Le prix minimum ne peut pas dépasser le prix de départ.");
    }
    setEnCours(true);
    try {
      await onEnregistrer({
        nom: String(champs.get("nom")).trim(),
        prix_unitaire,
        prix_minimum,
        favori: champs.has("favori"),
        actif: champs.has("actif"),
      });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>{titre}</Titre>
      <Carte>
        <form onSubmit={soumettre} className="space-y-4">
          <Champ
            libelle="Nom"
            name="nom"
            defaultValue={depart?.nom}
            maxLength={120}
            pattern=".*\S.*"
            placeholder="Photocopie A4 noir et blanc"
            required
            autoFocus
          />
          <Champ
            libelle="Prix à l’unité, en FCFA"
            name="prix_unitaire"
            type="number"
            inputMode="numeric"
            defaultValue={depart?.prix_unitaire}
            min={1}
            max={100_000_000}
            step={1}
            required
          />
          <p className="-mt-2 text-sm text-texte-secondaire">
            C’est le prix de départ. Le vendeur peut le changer pour une vente, et cela se voit dans « Ventes ».
          </p>
          <Champ
            libelle="Prix minimum (facultatif)"
            name="prix_minimum"
            type="number"
            inputMode="numeric"
            defaultValue={depart?.prix_minimum ?? undefined}
            min={1}
            max={100_000_000}
            step={1}
          />
          <p className="-mt-2 text-sm text-texte-secondaire">En dessous, seul le propriétaire peut vendre.</p>
          {erreur && (
            <p role="alert" className="text-sm text-alerte">
              {erreur}
            </p>
          )}
          <Case libelle="Favori : en premier sur l’écran de vente" name="favori" defaultChecked={depart?.favori ?? true} />
          <Case libelle="En vente" name="actif" defaultChecked={depart?.actif ?? true} />
          <div className="flex gap-2">
            <Bouton type="submit" disabled={enCours}>
              Enregistrer
            </Bouton>
            <Bouton variante="secondaire" onClick={onFermer}>
              Annuler
            </Bouton>
          </div>
        </form>
      </Carte>
    </>
  );
}
