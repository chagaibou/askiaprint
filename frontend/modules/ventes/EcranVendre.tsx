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
import { Bouton, Carte, Champ, PaveNumerique, Titre, Vide } from "@/noyau/ui";
import { calculerTotal, libelleMode, type ModePaiement, MODES, QUANTITE_MAX, saisirChiffres } from "./donnees";

interface LigneTicket {
  prestation_id: string;
  nom: string;
  prix_unitaire: number;
  quantite: number;
}

interface Depart {
  lignes: LigneTicket[];
  mode: ModePaiement;
  reference: string;
}

const VIDE: Depart = { lignes: [], mode: "especes", reference: "" };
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
  const connues = new Map(prestations.map((prestation) => [prestation.id, prestation.nom]));
  return (
    <Comptoir
      key={refusee.id}
      prestations={prestations}
      depart={{
        // Le prix reste celui que le client a payé.
        lignes: saisie.lignes.flatMap((ligne) => {
          const nom = connues.get(ligne.prestation_id);
          return nom ? [{ ...ligne, nom }] : [];
        }),
        mode: saisie.mode_paiement,
        reference: saisie.reference_externe,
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
  const { moi, peut, ecrire } = useSession();
  const [lignes, setLignes] = useState(depart.lignes);
  const [choisie, setChoisie] = useState<string | null>(depart.lignes[0]?.prestation_id ?? null);
  // La quantité proposée (1) est remplacée par la première touche, pas complétée.
  const [aRemplacer, setARemplacer] = useState(true);
  const [mode, setMode] = useState(depart.mode);
  const [reference, setReference] = useState(depart.reference);
  // Sur un téléphone, on voit soit les prestations, soit le ticket.
  const [surTicket, setSurTicket] = useState(depart.lignes.length > 0);
  const [recherche, setRecherche] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");

  const enVente = prestations.filter((prestation) => prestation.actif);
  const trouvees = chercherPrestations(enVente, recherche);
  const total = calculerTotal(lignes);
  const complet = lignes.length > 0 && lignes.every((ligne) => ligne.quantite > 0);

  function choisir(id: string) {
    setChoisie(id);
    setARemplacer(true);
  }

  function toucher({ id, nom, prix_unitaire }: PrestationAffichee) {
    setMessage("");
    if (!lignes.some((ligne) => ligne.prestation_id === id)) {
      if (lignes.length >= LIGNES_MAX) return setErreur(`Un ticket contient ${LIGNES_MAX} prestations au maximum.`);
      setLignes([...lignes, { prestation_id: id, nom, prix_unitaire, quantite: 1 }]);
    }
    choisir(id);
    setRecherche("");
    setSurTicket(true);
  }

  function changerQuantite(calculer: (quantite: number) => number) {
    setLignes(
      lignes.map((ligne) =>
        ligne.prestation_id === choisie ? { ...ligne, quantite: calculer(ligne.quantite) } : ligne,
      ),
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
    try {
      await ecrire("vente.creer", {
        id: crypto.randomUUID(),
        boutique_id: moi.boutiques[0].id,
        mode_paiement: mode,
        reference_externe: mode === "especes" ? "" : reference.trim(),
        lignes: lignes.map(({ prestation_id, quantite, prix_unitaire }) => ({ prestation_id, quantite, prix_unitaire })),
      });
      setMessage(`Vente enregistrée : ${formaterMontant(total)}, ${libelleMode(mode)}.`);
      setLignes([]);
      setChoisie(null);
      setMode("especes");
      setReference("");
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
        {message && (
          <p className="mb-4 flex items-center gap-2 rounded-lg border border-succes bg-carte p-3 font-medium text-succes">
            <Check aria-hidden className="size-5 shrink-0" />
            {message}
          </p>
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
                      active={ligne.prestation_id === choisie}
                      onChoisir={() => choisir(ligne.prestation_id)}
                      onQuantite={(quantite) => changerQuantite(() => quantite)}
                      onRetirer={() => retirer(ligne.prestation_id)}
                    />
                  ))}
                </ul>
                <PaveNumerique
                  onChiffres={(chiffres) =>
                    changerQuantite((quantite) => saisirChiffres(quantite, chiffres, aRemplacer))
                  }
                  onEffacer={() => changerQuantite((quantite) => (aRemplacer ? 0 : Math.floor(quantite / 10)))}
                />
                <div role="group" aria-label="Mode de paiement" className="grid grid-cols-3 gap-2">
                  {MODES.map(({ code, libelle }) => (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={mode === code}
                      onClick={() => setMode(code)}
                      className="min-h-12 cursor-pointer rounded-lg border border-trait px-1 text-sm font-medium aria-pressed:border-2 aria-pressed:border-primaire aria-pressed:text-primaire"
                    >
                      {libelle}
                    </button>
                  ))}
                </div>
                {mode !== "especes" && (
                  <Champ
                    libelle="Numéro de transaction (facultatif)"
                    value={reference}
                    maxLength={60}
                    onChange={(event) => setReference(event.target.value)}
                  />
                )}
              </Carte>
              {/* Toujours visible au-dessus du menu, même sur un petit téléphone. */}
              <Bouton
                className="sticky bottom-16 min-h-14 w-full text-lg sm:bottom-4"
                disabled={!complet || enCours}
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
  active,
  onChoisir,
  onQuantite,
  onRetirer,
}: {
  ligne: LigneTicket;
  active: boolean;
  onChoisir: () => void;
  onQuantite: (quantite: number) => void;
  onRetirer: () => void;
}) {
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Sur un PC, on peut taper la quantité directement au clavier.
    if (active) champ.current?.select();
  }, [active]);

  return (
    <li
      className={`flex items-center gap-2 rounded-lg border p-2 ${active ? "border-primaire bg-fond" : "border-trait"}`}
    >
      <button type="button" onClick={onChoisir} className="min-h-12 min-w-0 flex-1 cursor-pointer text-left">
        <span className="line-clamp-2 font-medium">{ligne.nom}</span>
        <span className="block text-sm text-texte-secondaire">
          {formaterMontant(ligne.quantite * ligne.prix_unitaire)}
        </span>
      </button>
      <input
        ref={champ}
        aria-label={`Quantité de ${ligne.nom}`}
        // Pas de clavier du téléphone : le pavé numérique suffit.
        inputMode="none"
        value={ligne.quantite || ""}
        onFocus={(event) => {
          if (!active) onChoisir();
          event.target.select();
        }}
        onChange={(event) => {
          const quantite = Number(event.target.value.replace(/\D/g, ""));
          if (quantite <= QUANTITE_MAX) onQuantite(quantite);
        }}
        className="h-12 w-24 rounded-lg border border-trait bg-carte px-2 text-right text-2xl font-semibold"
      />
      <button
        type="button"
        aria-label={`Retirer ${ligne.nom}`}
        onClick={onRetirer}
        className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-lg text-texte-secondaire hover:bg-fond"
      >
        <Trash2 aria-hidden className="size-5" />
      </button>
    </li>
  );
}
