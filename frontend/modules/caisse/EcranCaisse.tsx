"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { api, HorsLigne } from "@/noyau/api/client";
import { formaterDate, formaterMontant, jourDe } from "@/noyau/format";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Champ, ChampMontant, Statut, Titre, Vide } from "@/noyau/ui";
import {
  aExpliquer,
  type Caisse,
  type CaisseAffichee,
  caisseOuverte,
  libelleMoyen,
  lignesEnEcart,
  MOYENS,
  type Moyen,
  totalSorti,
} from "./donnees";
import { decrireEcart, Ecarts } from "./Ecart";
import { useCaisses } from "./useCaisses";

export function EcranCaisse() {
  const { moi, peut } = useSession();
  const caisses = useCaisses();
  const [enCloture, setEnCloture] = useState(false);
  const [aJustifier, setAJustifier] = useState<string | null>(null);
  if (!caisses) return null;

  const ouverte = caisseOuverte(caisses, moi.boutiques[0].id);
  const cloturees = caisses.filter((caisse) => caisse.cloture);
  const justifiee = caisses.find((caisse) => caisse.id === aJustifier);

  if (justifiee) return <FormulaireExplication caisse={justifiee} onFermer={() => setAJustifier(null)} />;
  if (enCloture && ouverte) return <FormulaireCloture caisse={ouverte} onFermer={() => setEnCloture(false)} />;
  return (
    <>
      <Titre>Caisse</Titre>
      <div className="space-y-4">
        {ouverte ? (
          <CaisseEnCours
            caisse={ouverte}
            onCloturer={peut("caisse.cloturer") ? () => setEnCloture(true) : undefined}
          />
        ) : (
          <CaisseFermee precedente={cloturees[0]} />
        )}
        {peut("caisse.controler") && <Historique cloturees={cloturees} onExpliquer={setAJustifier} />}
      </div>
    </>
  );
}

function CaisseEnCours({ caisse, onCloturer }: { caisse: CaisseAffichee; onCloturer?: () => void }) {
  // Un vendeur ne reçoit pas les montants : l'argent attendu révélerait les dépenses.
  const controle = useSession().peut("caisse.controler");
  const recu = caisse.lignes.map(({ moyen, attendu, sorti }) => ({
    moyen,
    montant: attendu + sorti - (moyen === "especes" ? caisse.fond : 0),
  }));
  const sorti = totalSorti(caisse.lignes);
  const depuisHier = jourDe(caisse.ouverture.le) < jourDe(new Date());
  return (
    <Carte>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm text-texte-secondaire">{controle ? "Reçu depuis l’ouverture" : "Caisse"}</h2>
        {caisse.enAttente ? <Statut ton="attente">En attente</Statut> : <Statut ton="succes">Ouverte</Statut>}
      </div>
      {controle && (
        <>
          <p className="text-3xl font-semibold">
            {formaterMontant(recu.reduce((total, { montant }) => total + montant, 0))}
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            {recu.map(({ moyen, montant }) => (
              <div key={moyen}>
                <dt className="text-texte-secondaire">{libelleMoyen(moyen)}</dt>
                <dd className="font-medium">{formaterMontant(montant)}</dd>
              </div>
            ))}
          </dl>
          {sorti > 0 && (
            <p className="mt-3 border-t border-trait pt-3 text-sm">
              Dépensé ou remis au propriétaire : <span className="font-medium">{formaterMontant(sorti)}</span>
            </p>
          )}
        </>
      )}
      <p className="mt-3 text-sm text-texte-secondaire">
        Ouverte par {caisse.ouverture.par} le {formaterDate(caisse.ouverture.le)}, avec{" "}
        {formaterMontant(caisse.fond)} en espèces.
      </p>
      {depuisHier && (
        <p className="mt-2 font-medium text-alerte">Cette caisse n’a pas été clôturée le jour de son ouverture.</p>
      )}
      {onCloturer && (
        <Bouton className="mt-4 w-full" onClick={onCloturer}>
          Clôturer la caisse
        </Bouton>
      )}
    </Carte>
  );
}

function CaisseFermee({ precedente }: { precedente?: CaisseAffichee }) {
  const { moi, peut, ecrire } = useSession();
  const [fond, setFond] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function ouvrir(event: FormEvent) {
    event.preventDefault();
    setEnCours(true);
    try {
      await ecrire("caisse.ouvrir", { id: crypto.randomUUID(), boutique_id: moi.boutiques[0].id, fond });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Carte>
      <Statut ton="neutre">Caisse fermée</Statut>
      {peut("caisse.controler") && precedente && precedente.caisse_fermee.nombre > 0 && (
        <p className="mt-2">
          <OperationsCaisseFermee cumul={precedente.caisse_fermee} /> Compte les
          espèces telles qu’elles sont maintenant.
        </p>
      )}
      {peut("caisse.ouvrir") && (
        <form onSubmit={ouvrir} className="mt-4 space-y-4">
          <ChampMontant libelle="Espèces dans la caisse, en FCFA" valeur={fond} onValeur={setFond} required />
          <p className="text-sm text-texte-secondaire">Compte les billets et les pièces. Écris 0 si la caisse est vide.</p>
          <Bouton type="submit" className="w-full" disabled={enCours}>
            Ouvrir la caisse
          </Bouton>
        </form>
      )}
    </Carte>
  );
}

function FormulaireCloture({ caisse, onFermer }: { caisse: CaisseAffichee; onFermer: () => void }) {
  const { etat, peut, ecrire } = useSession();
  const controle = peut("caisse.controler");
  const [comptes, setComptes] = useState<Partial<Record<Moyen, number | null>>>({});
  const [explication, setExplication] = useState("");
  const [compare, setCompare] = useState(false);
  const [enCours, setEnCours] = useState(false);

  // Recalculé à chaque affichage : une vente ou une dépense reçue pendant le comptage est prise en compte.
  const lignes = caisse.lignes.map((ligne) => {
    const compte = comptes[ligne.moyen] ?? 0;
    return { ...ligne, compte, ecart: compte - ligne.attendu };
  });
  const enEcart = lignesEnEcart({ ...caisse, lignes }).length > 0;

  async function soumettre(event: FormEvent) {
    event.preventDefault();
    if (controle && !compare) return setCompare(true);
    setEnCours(true);
    try {
      await ecrire("caisse.cloturer", {
        id: caisse.id,
        // Pas depuis `lignes` : elles sont vides pour un vendeur.
        comptes: MOYENS.map(({ code }) => ({ moyen: code, montant: comptes[code] ?? 0 })),
        explication: controle && enEcart ? explication.trim() : "",
      });
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>Clôturer la caisse</Titre>
      <form onSubmit={soumettre}>
        {compare ? (
          <Carte className="space-y-4">
            <Tableau lignes={lignes} />
            {enEcart ? (
              <Champ
                libelle="Pourquoi cet écart ?"
                value={explication}
                onChange={(event) => setExplication(event.target.value)}
                maxLength={300}
                pattern=".*\S.*"
                required
                autoFocus
              />
            ) : (
              <Statut ton="succes">Caisse juste</Statut>
            )}
            {etat === "hors_ligne" && (
              <p className="text-sm">
                Hors ligne : les ventes et les dépenses faites sur un autre appareil peuvent manquer. L’écart sera recalculé quand elles
                arriveront.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Bouton type="submit" disabled={enCours}>
                Clôturer
              </Bouton>
              <Bouton variante="secondaire" onClick={() => setCompare(false)}>
                Recompter
              </Bouton>
            </div>
          </Carte>
        ) : (
          <Carte className="space-y-4">
            <p className="text-sm text-texte-secondaire">
              {controle
                ? "Compte d’abord. L’application compare ensuite avec les ventes et les dépenses."
                : "Compte l’argent et écris ce que tu trouves. Le gérant ou le propriétaire vérifie ensuite."}
            </p>
            {MOYENS.map(({ code, libelle }) => (
              <ChampMontant
                key={code}
                libelle={code === "especes" ? "Espèces dans la caisse, en FCFA" : `Reçu sur ${libelle}, en FCFA`}
                valeur={comptes[code] ?? null}
                onValeur={(montant) => setComptes({ ...comptes, [code]: montant })}
                required={code === "especes"}
                placeholder={code === "especes" ? undefined : "Rien reçu"}
              />
            ))}
            <p className="text-sm text-texte-secondaire">
              Pour Orange Money et Moov Money, additionne les paiements reçus depuis l’ouverture
              {controle && ", moins ce que tu as dépensé avec"}.
            </p>
            <div className="flex flex-wrap gap-2">
              <Bouton type="submit" disabled={enCours}>
                {controle ? "Comparer avec les ventes" : "Clôturer"}
              </Bouton>
              <Bouton variante="secondaire" onClick={onFermer}>
                Retour
              </Bouton>
            </div>
          </Carte>
        )}
      </form>
    </>
  );
}

function Tableau({ lignes }: { lignes: Caisse["lignes"] }) {
  // Un moyen de paiement qui n'a pas servi n'apprend rien.
  const utiles = lignes.filter(
    ({ moyen, attendu, sorti, compte }) => moyen === "especes" || attendu || sorti || compte,
  );
  return (
    <ul className="divide-y divide-trait">
      {utiles.map(({ moyen, attendu, sorti, compte, ecart }) => (
        <li key={moyen} className="py-2 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p className="font-medium">{libelleMoyen(moyen)}</p>
            <Statut ton={ecart ? "alerte" : "succes"}>{decrireEcart(ecart ?? 0)}</Statut>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-texte-secondaire">Compté</dt>
              <dd className="font-medium">{formaterMontant(compte ?? 0)}</dd>
            </div>
            <div>
              <dt className="text-texte-secondaire">Attendu</dt>
              <dd className="font-medium">{formaterMontant(attendu)}</dd>
            </div>
          </dl>
          {sorti > 0 && (
            <p className="mt-1 text-sm text-texte-secondaire">
              {formaterMontant(sorti)} dépensés ou remis au propriétaire, déjà déduits.
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function FormulaireExplication({ caisse, onFermer }: { caisse: CaisseAffichee; onFermer: () => void }) {
  const { ecrire } = useSession();
  const [enCours, setEnCours] = useState(false);

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const motif = String(new FormData(event.currentTarget).get("motif")).trim();
    setEnCours(true);
    try {
      await ecrire("caisse.expliquer", { id: caisse.id, motif });
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>Expliquer l’écart</Titre>
      <Carte className="space-y-4">
        <Tableau lignes={caisse.lignes} />
        <form onSubmit={soumettre} className="space-y-4">
          <Champ libelle="Pourquoi cet écart ?" name="motif" maxLength={300} pattern=".*\S.*" required autoFocus />
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={enCours}>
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

function Historique({
  cloturees,
  onExpliquer,
}: {
  cloturees: CaisseAffichee[];
  onExpliquer: (id: string) => void;
}) {
  const [anciennes, setAnciennes] = useState<Caisse[]>([]);
  const [message, setMessage] = useState("");
  const [fini, setFini] = useState(false);
  if (cloturees.length === 0 && anciennes.length === 0) return null;

  // Une caisse du serveur peut être revenue entre-temps sur l'appareil.
  const recentes = new Set(cloturees.map(({ id }) => id));
  const plusAnciennes = anciennes.filter(({ id }) => !recentes.has(id));

  async function voirPlus() {
    const derniere = plusAnciennes.at(-1) ?? cloturees.at(-1)!;
    setMessage("");
    try {
      const { data } = await api.GET("/api/v1/caisse/", { params: { query: { avant: derniere.ouverture.le } } });
      if (!data) return setMessage("Les caisses n’ont pas pu être chargées.");
      setAnciennes([...plusAnciennes, ...data]);
      setFini(data.length === 0);
    } catch (erreur) {
      if (!(erreur instanceof HorsLigne)) throw erreur;
      setMessage("Les caisses de plus d’un mois se consultent avec une connexion internet.");
    }
  }

  return (
    <section aria-labelledby="clotures" className="space-y-3">
      <h2 id="clotures" className="font-semibold">
        Clôtures
      </h2>
      <Carte bordABord>
        <ul className="divide-y divide-trait">
          {cloturees.map((caisse) => (
            <LigneCaisse key={caisse.id} caisse={caisse} enAttente={caisse.enAttente}>
              {aExpliquer(caisse) && (
                <button
                  type="button"
                  onClick={() => onExpliquer(caisse.id)}
                  className="inline-flex min-h-12 cursor-pointer items-center text-sm text-primaire underline"
                >
                  Expliquer cet écart
                </button>
              )}
            </LigneCaisse>
          ))}
          {plusAnciennes.map((caisse) => (
            <LigneCaisse key={caisse.id} caisse={caisse} />
          ))}
        </ul>
      </Carte>
      {message && <Vide>{message}</Vide>}
      {fini ? (
        <p className="text-center text-sm text-texte-secondaire">Pas de caisse plus ancienne.</p>
      ) : (
        <Bouton variante="secondaire" className="w-full" onClick={() => void voirPlus()}>
          Voir plus ancien
        </Bouton>
      )}
    </section>
  );
}

function LigneCaisse({
  caisse,
  enAttente,
  children,
}: {
  caisse: Caisse;
  enAttente?: boolean;
  children?: ReactNode;
}) {
  const especes = caisse.lignes.find((ligne) => ligne.moyen === "especes");
  const { arrives_apres_cloture: tardifs, caisse_fermee: fermee } = caisse;
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div>
          <p className="font-medium">{formaterDate(caisse.cloture?.le ?? caisse.ouverture.le)}</p>
          <p className="text-sm text-texte-secondaire">
            Par {caisse.cloture?.par ?? caisse.ouverture.par} · {formaterMontant(especes?.compte ?? 0)} en espèces
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <Ecarts caisse={caisse} />
          {enAttente && <Statut ton="attente">En attente</Statut>}
        </div>
      </div>
      {caisse.explications.map(({ motif, par }, rang) => (
        <p key={rang} className="mt-1 text-sm">
          {par} : {motif}
        </p>
      ))}
      {tardifs.nombre > 0 && (
        <p className="mt-1 text-sm">
          {tardifs.nombre > 1 ? `${tardifs.nombre} opérations reçues` : "1 opération reçue"} après la clôture (
          {formaterMontant(tardifs.montant)}) : l’écart a été recalculé.
        </p>
      )}
      {fermee.nombre > 0 && (
        <p className="mt-1 text-sm">
          <OperationsCaisseFermee cumul={fermee} />
        </p>
      )}
      {children}
    </li>
  );
}

function OperationsCaisseFermee({ cumul: { nombre, montant } }: { cumul: Caisse["caisse_fermee"] }) {
  return (
    <>
      {nombre > 1 ? `${nombre} opérations faites` : "1 opération faite"} ensuite, caisse fermée (
      {formaterMontant(montant)}).
    </>
  );
}
