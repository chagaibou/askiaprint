"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Check, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { chercherPrestations, type PrestationAffichee } from "@/modules/catalogue/donnees";
import { usePrestations } from "@/modules/catalogue/usePrestations";
import type { Schemas } from "@/noyau/api/client";
import { formaterMontant } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Case, Champ, Choix, PaveNumerique, Titre, Vide } from "@/noyau/ui";
import {
  calculerMontants,
  estSousMinimum,
  libelleMode,
  type ModePaiement,
  MODES,
  MAXIMUMS,
  saisirChiffres,
  TAUX_TVA,
  type TauxTva,
} from "./donnees";

interface LigneTicket {
  prestation_id: string;
  nom: string;
  /** Le prix demandé au client : le tarif au départ, modifiable à la vente. */
  prix_unitaire: number;
  tarif: number;
  prix_minimum?: number | null;
  quantite: number;
}

type ChampLigne = keyof typeof MAXIMUMS;

interface Depart {
  lignes: LigneTicket[];
  mode: ModePaiement;
  reference: string;
  taux: TauxTva;
  /** Déjà imprimé pour le client, si la vente est à corriger : il ne doit pas changer. */
  numero?: number | null;
}

const VIDE: Depart = { lignes: [], mode: "especes", reference: "", taux: 0 };
const LIGNES_MAX = 50; // Même limite que le serveur.

export function EcranVendre() {
  const { base } = useSession();
  const router = useRouter();
  const aReprendre = useSearchParams().get("reprendre");
  const prestations = usePrestations();
  // Une vente refusée par le serveur, rouverte depuis « Envois ». `null` : rien à reprendre.
  const refusee = useLiveQuery(
    async () => (aReprendre && (await base.operations.where("id").equals(aReprendre).first())) || null,
    [base, aReprendre],
  );

  if (!prestations || refusee === undefined) return null;
  if (!refusee) return <Comptoir key="nouvelle" prestations={prestations} depart={VIDE} />;

  const saisie = refusee.donnees as unknown as Schemas["VenteCreerRequest"];
  const connues = new Map(prestations.map((prestation) => [prestation.id, prestation]));
  return (
    <Comptoir
      key={refusee.id}
      prestations={prestations}
      depart={{
        // Le prix reste celui que le client a payé.
        lignes: saisie.lignes.flatMap((ligne) => {
          const prestation = connues.get(ligne.prestation_id);
          return prestation ? [{ ...ligne, nom: prestation.nom, tarif: prestation.prix_unitaire, prix_minimum: prestation.prix_minimum }] : [];
        }),
        mode: saisie.mode_paiement,
        reference: saisie.reference_externe,
        taux: saisie.taux_tva ?? 0,
        numero: saisie.numero_appareil,
      }}
      apresEncaissement={async () => {
        await base.operations.where("id").equals(refusee.id).delete();
        router.replace("/vendre");
      }}
    />
  );
}

function Comptoir({
  prestations,
  depart,
  apresEncaissement,
}: {
  prestations: PrestationAffichee[];
  depart: Depart;
  apresEncaissement?: () => Promise<void>;
}) {
  const { moi, peut, ecrire, prochainNumero } = useSession();
  const [lignes, setLignes] = useState(depart.lignes);
  const [choisie, setChoisie] = useState<string | null>(depart.lignes[0]?.prestation_id ?? null);
  const [champ, setChamp] = useState<ChampLigne>("quantite");
  // La valeur proposée (1, ou le tarif) est remplacée par la première touche, pas complétée.
  const [aRemplacer, setARemplacer] = useState(true);
  const [mode, setMode] = useState(depart.mode);
  const [reference, setReference] = useState(depart.reference);
  const [taux, setTaux] = useState(depart.taux);
  // Sur un téléphone, on voit soit les prestations, soit le ticket.
  const [surTicket, setSurTicket] = useState(depart.lignes.length > 0);
  const [recherche, setRecherche] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [encaissee, setEncaissee] = useState<{ id: string; message: string } | null>(null);
  const [erreur, setErreur] = useState("");

  const enVente = prestations.filter((prestation) => prestation.actif);
  const trouvees = chercherPrestations(enVente, recherche);
  const { tva, total } = calculerMontants(lignes, taux);
  const interdit = !peut("ventes.sous_minimum") && lignes.some(estSousMinimum);
  const complet = lignes.length > 0 && lignes.every((ligne) => ligne.quantite > 0 && ligne.prix_unitaire > 0);

  function choisir(id: string, choix: ChampLigne = "quantite") {
    setChoisie(id);
    setChamp(choix);
    setARemplacer(true);
  }

  function toucher({ id, nom, prix_unitaire, prix_minimum }: PrestationAffichee) {
    setEncaissee(null);
    if (!lignes.some((ligne) => ligne.prestation_id === id)) {
      if (lignes.length >= LIGNES_MAX) return setErreur(`Un ticket contient ${LIGNES_MAX} prestations au maximum.`);
      setLignes([...lignes, { prestation_id: id, nom, prix_unitaire, tarif: prix_unitaire, prix_minimum, quantite: 1 }]);
    }
    choisir(id);
    setRecherche("");
    setSurTicket(true);
  }

  function changerValeur(calculer: (valeur: number) => number) {
    setLignes(
      lignes.map((ligne) => (ligne.prestation_id === choisie ? { ...ligne, [champ]: calculer(ligne[champ]) } : ligne)),
    );
    setARemplacer(false);
  }

  function retirer(id: string) {
    const restantes = lignes.filter((ligne) => ligne.prestation_id !== id);
    setLignes(restantes);
    if (choisie === id && restantes.length > 0) choisir(restantes[restantes.length - 1].prestation_id);
    if (restantes.length === 0) setSurTicket(false);
  }

  async function encaisser() {
    setEnCours(true);
    setErreur("");
    const id = crypto.randomUUID();
    try {
      await ecrire("vente.creer", {
        id,
        boutique_id: moi.boutiques[0].id,
        mode_paiement: mode,
        reference_externe: mode === "especes" ? "" : reference.trim(),
        taux_tva: taux,
        numero_appareil: depart.numero ?? (await prochainNumero()),
        lignes: lignes.map(({ prestation_id, quantite, prix_unitaire }) => ({ prestation_id, quantite, prix_unitaire })),
      });
      setEncaissee({ id, message: `Vente enregistrée : ${formaterMontant(total)}, ${libelleMode(mode)}.` });
      setLignes([]);
      setChoisie(null);
      setMode("especes");
      setReference("");
      setTaux(0);
      setSurTicket(false);
      await apresEncaissement?.();
    } catch (cause) {
      console.error(cause);
      setErreur("La vente n’a pas pu être enregistrée sur cet appareil. Réessaie.");
    } finally {
      setEnCours(false);
    }
  }

  if (enVente.length === 0 && lignes.length === 0) {
    return (
      <>
        <Titre>Vendre</Titre>
        <Vide>
          <p>Il faut d’abord des prestations avec leur prix.</p>
          {peut("catalogue.gerer") ? (
            <Link href="/tarifs" className="inline-flex min-h-12 items-center text-primaire underline">
              Ajouter les tarifs
            </Link>
          ) : (
            <p>Demande au propriétaire de les ajouter.</p>
          )}
        </Vide>
      </>
    );
  }

  return (
    <>
      <Titre
        action={
          lignes.length > 0 && (
            <Bouton variante="secondaire" className="md:hidden" onClick={() => setSurTicket(!surTicket)}>
              {surTicket ? "Autre prestation" : `Ticket · ${formaterMontant(total)}`}
            </Bouton>
          )
        }
      >
        Vendre
      </Titre>
      <div aria-live="polite">
        {encaissee && (
          <div className="mb-4 flex flex-wrap items-center gap-x-4 rounded-lg border border-succes bg-carte px-3 py-1">
            <p className="flex min-h-12 items-center gap-2 font-medium text-succes">
              <Check aria-hidden className="size-5 shrink-0" />
              {encaissee.message}
            </p>
            <Link
              href={`/ventes?recu=${encaissee.id}`}
              className="inline-flex min-h-12 items-center text-primaire underline"
            >
              Voir le reçu
            </Link>
          </div>
        )}
        {erreur && <p className="mb-4 rounded-lg border border-alerte bg-carte p-3 text-alerte">{erreur}</p>}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <section aria-label="Prestations" className={surTicket ? "hidden md:block" : ""}>
          {enVente.length > 8 && (
            <div className="mb-3">
              <Champ
                libelle="Chercher une prestation"
                type="search"
                value={recherche}
                onChange={(event) => setRecherche(event.target.value)}
              />
            </div>
          )}
          {trouvees.length === 0 && <Vide>Aucune prestation ne correspond.</Vide>}
          <ul className="grid grid-cols-2 gap-3">
            {trouvees.map((prestation) => (
              <li key={prestation.id}>
                <button
                  type="button"
                  disabled={enCours}
                  onClick={() => toucher(prestation)}
                  className="flex h-full min-h-24 w-full cursor-pointer flex-col justify-between gap-2 rounded-xl border border-trait bg-carte p-3 text-left hover:border-primaire"
                >
                  <span className="font-medium wrap-anywhere">{prestation.nom}</span>
                  <span className="text-lg font-semibold text-primaire">
                    {formaterMontant(prestation.prix_unitaire)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Ticket" className={surTicket ? "" : "hidden md:block"}>
          {lignes.length === 0 ? (
            <Vide>Touche une prestation pour commencer.</Vide>
          ) : (
            <div className="space-y-3">
              <Carte className="space-y-3">
                <ul className="space-y-2">
                  {lignes.map((ligne) => (
                    <Ligne
                      key={ligne.prestation_id}
                      ligne={ligne}
                      champ={ligne.prestation_id === choisie ? champ : null}
                      onChoisir={(choix) => choisir(ligne.prestation_id, choix)}
                      onValeur={(valeur) => changerValeur(() => valeur)}
                      onRetirer={() => retirer(ligne.prestation_id)}
                    />
                  ))}
                </ul>
                <PaveNumerique
                  onChiffres={(chiffres) =>
                    changerValeur((valeur) => saisirChiffres(valeur, chiffres, aRemplacer, MAXIMUMS[champ]))
                  }
                  onEffacer={() => changerValeur((valeur) => (aRemplacer ? 0 : Math.floor(valeur / 10)))}
                />
                <Choix libelle="Mode de paiement" options={MODES} valeur={mode} onValeur={setMode} className="grid-cols-3" />
                {mode !== "especes" && (
                  <Champ
                    libelle="Numéro de transaction (facultatif)"
                    value={reference}
                    maxLength={60}
                    onChange={(event) => setReference(event.target.value)}
                  />
                )}
                <div>
                  <Case
                    libelle={`Ajouter la TVA (${TAUX_TVA} %)`}
                    checked={taux > 0}
                    onChange={(event) => setTaux(event.target.checked ? TAUX_TVA : 0)}
                  />
                  {tva > 0 && (
                    <p className="text-sm text-texte-secondaire">
                      {formaterMontant(total - tva)} + {formaterMontant(tva)} de TVA
                    </p>
                  )}
                </div>
              </Carte>
              {/* Toujours visible au-dessus du menu, même sur un petit téléphone. */}
              <Bouton
                className="sticky bottom-16 min-h-14 w-full text-lg sm:bottom-4"
                disabled={!complet || interdit || enCours}
                onClick={() => void encaisser()}
              >
                Encaisser {formaterMontant(total)}
              </Bouton>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function Ligne({
  ligne,
  champ,
  onChoisir,
  onValeur,
  onRetirer,
}: {
  ligne: LigneTicket;
  /** Le champ que remplit le pavé numérique, si c'est cette ligne. */
  champ: ChampLigne | null;
  onChoisir: (champ: ChampLigne) => void;
  onValeur: (valeur: number) => void;
  onRetirer: () => void;
}) {
  return (
    <li className={`rounded-lg border p-2 ${champ ? "border-primaire bg-fond" : "border-trait"}`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChoisir("quantite")}
          className="min-h-12 min-w-0 flex-1 cursor-pointer text-left"
        >
          <span className="line-clamp-2 font-medium">{ligne.nom}</span>
        </button>
        <span className="font-semibold whitespace-nowrap">{formaterMontant(ligne.quantite * ligne.prix_unitaire)}</span>
        <button
          type="button"
          aria-label={`Retirer ${ligne.nom}`}
          onClick={onRetirer}
          className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-lg text-texte-secondaire hover:bg-fond"
        >
          <Trash2 aria-hidden className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Nombre
          libelle="Quantité"
          nom={ligne.nom}
          valeur={ligne.quantite}
          maximum={MAXIMUMS.quantite}
          actif={champ === "quantite"}
          onChoisir={() => onChoisir("quantite")}
          onValeur={onValeur}
        />
        <Nombre
          libelle="Prix"
          nom={ligne.nom}
          valeur={ligne.prix_unitaire}
          maximum={MAXIMUMS.prix_unitaire}
          actif={champ === "prix_unitaire"}
          onChoisir={() => onChoisir("prix_unitaire")}
          onValeur={onValeur}
        />
      </div>
      {estSousMinimum(ligne) && (
        <p role="alert" className="mt-1 text-right text-sm text-alerte">
          Prix minimum : {formaterMontant(ligne.prix_minimum ?? 0)}. Seul le propriétaire peut vendre moins cher.
        </p>
      )}
      {ligne.prix_unitaire !== ligne.tarif && (
        <p className="mt-1 text-right text-sm text-texte-secondaire">Tarif : {formaterMontant(ligne.tarif)}</p>
      )}
    </li>
  );
}

function Nombre({
  libelle,
  nom,
  valeur,
  maximum,
  actif,
  onChoisir,
  onValeur,
}: {
  libelle: string;
  nom: string;
  valeur: number;
  maximum: number;
  actif: boolean;
  onChoisir: () => void;
  onValeur: (valeur: number) => void;
}) {
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Sur un PC, on peut taper directement au clavier.
    if (actif) champ.current?.select();
  }, [actif]);

  return (
    <label
      className={`flex items-center gap-2 rounded-lg border bg-carte pl-2 ${actif ? "border-primaire" : "border-trait"}`}
    >
      <span className="text-sm text-texte-secondaire">{libelle}</span>
      <input
        ref={champ}
        aria-label={`${libelle} de ${nom}`}
        // Pas de clavier du téléphone : le pavé numérique suffit.
        inputMode="none"
        value={valeur || ""}
        onFocus={(event) => {
          if (!actif) onChoisir();
          event.target.select();
        }}
        onChange={(event) => {
          const suivante = Number(event.target.value.replace(/\D/g, ""));
          if (suivante <= maximum) onValeur(suivante);
        }}
        className="h-12 w-full min-w-0 rounded-lg px-2 text-right text-xl font-semibold"
      />
    </label>
  );
}
