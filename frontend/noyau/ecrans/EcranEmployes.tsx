"use client";

import { Plus } from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { api, HorsLigne, lireErreurs, type Schemas } from "../api/client";
import { libelleRole, type Role, ROLES } from "../roles";
import { useSession } from "../session";
import { Bouton, Carte, Champ, Statut, Titre, Vide } from "../ui";

type Employe = Schemas["Employe"];
type Acces = Schemas["EmployeEtMotDePasse"];
type Reponse<T> = Promise<{ data?: T; error?: unknown }>;

/** Lance une demande au serveur et garde son motif si elle échoue. */
function useDemande() {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");

  async function demander<T>(demande: () => Reponse<T>): Promise<T | undefined> {
    setEnCours(true);
    setErreur("");
    try {
      const { data, error } = await demande();
      if (data === undefined) setErreur(lireErreurs(error));
      return data;
    } catch (cause) {
      if (!(cause instanceof HorsLigne)) throw cause;
      setErreur("Il faut une connexion internet pour gérer les employés.");
    } finally {
      setEnCours(false);
    }
  }

  return { enCours, erreur, demander };
}

/** Les comptes restent sur le serveur : rien n'est gardé sur l'appareil. */
export function EcranEmployes() {
  const [employes, setEmployes] = useState<Employe[] | null>(null);
  const [edition, setEdition] = useState<Employe | "nouveau" | null>(null);
  const [acces, setAcces] = useState<Acces | null>(null);
  const { erreur, demander } = useDemande();

  const charger = useCallback(async () => {
    const data = await demander(() => api.GET("/api/v1/employes"));
    if (data) setEmployes(data);
    // `demander` ne dépend que de fonctions stables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void charger();
  }, [charger]);

  function revenir() {
    setEdition(null);
    setAcces(null);
    void charger();
  }

  if (acces) return <MotDePasseProvisoire acces={acces} onFermer={revenir} />;
  if (edition) {
    return (
      <FicheEmploye employe={edition === "nouveau" ? null : edition} onAcces={setAcces} onFermer={revenir} />
    );
  }

  return (
    <>
      <Titre
        action={
          <Bouton onClick={() => setEdition("nouveau")}>
            <Plus aria-hidden className="size-5" />
            Ajouter
          </Bouton>
        }
      >
        Employés
      </Titre>
      {erreur ? <Vide>{erreur}</Vide> : !employes && <Vide>Chargement…</Vide>}
      {employes && (
        <Carte bordABord>
          <ul className="divide-y divide-trait">
            {employes.map((employe) => (
              <li key={employe.id}>
                <button
                  type="button"
                  onClick={() => setEdition(employe)}
                  className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left hover:bg-fond"
                >
                  <span className={`min-w-0 ${employe.actif ? "" : "text-texte-secondaire"}`}>
                    <span className="block truncate font-medium">{employe.nom}</span>
                    <span className="block truncate text-sm text-texte-secondaire">{employe.identifiant}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span>{libelleRole(employe.role)}</span>
                    <Etat employe={employe} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </>
  );
}

function Etat({ employe }: { employe: Employe }) {
  if (!employe.actif) return <Statut ton="neutre">Désactivé</Statut>;
  if (employe.mot_de_passe_provisoire) return <Statut ton="attente">Mot de passe à choisir</Statut>;
  return <Statut ton="succes">Actif</Statut>;
}

function FicheEmploye({
  employe,
  onAcces,
  onFermer,
}: {
  employe: Employe | null;
  onAcces: (acces: Acces) => void;
  onFermer: () => void;
}) {
  const { moi } = useSession();
  const { enCours, erreur, demander } = useDemande();
  const [role, setRole] = useState<Role>(employe?.role ?? "vendeur");
  const [aConfirmer, setAConfirmer] = useState<"desactiver" | "mot_de_passe" | null>(null);
  const cEstMoi = employe?.id === moi.id;

  async function enregistrer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saisie = new FormData(event.currentTarget);
    const body = { nom: String(saisie.get("nom")).trim(), identifiant: String(saisie.get("identifiant")), role };
    if (employe) {
      const params = { path: { employe_id: employe.id } };
      if (await demander(() => api.PUT("/api/v1/employes/{employe_id}", { params, body }))) onFermer();
    } else {
      const acces = await demander(() => api.POST("/api/v1/employes", { body }));
      if (acces) onAcces(acces);
    }
  }

  async function activer({ id }: Employe, actif: boolean) {
    const params = { path: { employe_id: id } };
    const fait = await demander(() => api.POST("/api/v1/employes/{employe_id}/activation", { params, body: { actif } }));
    if (fait) onFermer();
  }

  async function redonner({ id }: Employe) {
    const params = { path: { employe_id: id } };
    const acces = await demander(() => api.POST("/api/v1/employes/{employe_id}/mot-de-passe", { params }));
    if (acces) onAcces(acces);
  }

  return (
    <>
      <Titre>{employe ? "Modifier l’employé" : "Nouvel employé"}</Titre>
      {erreur && (
        <p role="alert" className="mb-4 rounded-lg border border-alerte bg-carte p-3 text-alerte">
          {erreur}
        </p>
      )}
      <Carte>
        <form onSubmit={enregistrer} className="space-y-4">
          <Champ
            libelle="Nom"
            name="nom"
            defaultValue={employe?.nom}
            maxLength={120}
            pattern=".*\S.*"
            autoComplete="off"
            required
          />
          <Champ
            libelle="Téléphone ou e-mail, pour se connecter"
            name="identifiant"
            defaultValue={employe?.identifiant}
            maxLength={120}
            autoComplete="off"
            autoCapitalize="none"
            placeholder="76 00 00 00"
            required
          />
          <fieldset disabled={cEstMoi}>
            <legend className="mb-1 text-sm font-medium">Rôle</legend>
            {cEstMoi ? (
              <p>{libelleRole(role)}. Tu ne peux pas changer ton propre rôle.</p>
            ) : (
              <div className="space-y-2">
                {ROLES.map(({ code, libelle, description }) => (
                  <label
                    key={code}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-trait p-3 has-checked:border-primaire has-checked:bg-fond"
                  >
                    <input
                      type="radio"
                      name="role"
                      aria-label={libelle}
                      checked={role === code}
                      onChange={() => setRole(code)}
                      className="mt-0.5 size-5 shrink-0 accent-primaire"
                    />
                    <span>
                      <span className="block font-medium">{libelle}</span>
                      <span className="block text-sm text-texte-secondaire">{description}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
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

      {employe && !cEstMoi && (
        <Carte className="mt-4 space-y-3">
          {!employe.actif && (
            <>
              <p>Ce compte est désactivé : {employe.nom} ne peut pas se connecter.</p>
              <Bouton variante="secondaire" disabled={enCours} onClick={() => void activer(employe, true)}>
                Réactiver le compte
              </Bouton>
            </>
          )}
          {employe.actif && !aConfirmer && (
            <div className="flex flex-wrap gap-2">
              <Bouton variante="secondaire" onClick={() => setAConfirmer("mot_de_passe")}>
                Mot de passe oublié
              </Bouton>
              <Bouton variante="secondaire" onClick={() => setAConfirmer("desactiver")}>
                Désactiver le compte
              </Bouton>
            </div>
          )}
          {employe.actif && aConfirmer === "mot_de_passe" && (
            <Confirmation
              libelle="Donner un nouveau mot de passe"
              enCours={enCours}
              onConfirmer={() => void redonner(employe)}
              onAnnuler={() => setAConfirmer(null)}
            >
              L’ancien mot de passe de {employe.nom} ne marchera plus, et ses appareils devront se reconnecter.
            </Confirmation>
          )}
          {employe.actif && aConfirmer === "desactiver" && (
            <Confirmation
              libelle="Désactiver"
              enCours={enCours}
              onConfirmer={() => void activer(employe, false)}
              onAnnuler={() => setAConfirmer(null)}
            >
              {employe.nom} ne pourra plus se connecter, et ses ventes resteront à son nom. Vérifie d’abord que son
              appareil affiche « À jour » : une vente pas encore envoyée resterait bloquée dessus.
            </Confirmation>
          )}
        </Carte>
      )}
    </>
  );
}

function Confirmation({
  libelle,
  enCours,
  onConfirmer,
  onAnnuler,
  children,
}: {
  libelle: string;
  enCours: boolean;
  onConfirmer: () => void;
  onAnnuler: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <p>{children}</p>
      <div className="flex flex-wrap gap-2">
        <Bouton disabled={enCours} onClick={onConfirmer}>
          {libelle}
        </Bouton>
        <Bouton variante="secondaire" onClick={onAnnuler}>
          Annuler
        </Bouton>
      </div>
    </>
  );
}

function MotDePasseProvisoire({ acces, onFermer }: { acces: Acces; onFermer: () => void }) {
  const { employe, mot_de_passe } = acces;
  return (
    <>
      <Titre>Donne ces accès à {employe.nom}</Titre>
      <Carte className="space-y-4">
        <dl className="space-y-3">
          <div>
            <dt className="text-sm text-texte-secondaire">Téléphone ou e-mail</dt>
            <dd className="text-lg font-semibold wrap-anywhere">{employe.identifiant}</dd>
          </div>
          <div>
            <dt className="text-sm text-texte-secondaire">Mot de passe provisoire</dt>
            <dd data-testid="mot-de-passe" className="font-mono text-3xl font-semibold select-all">
              {mot_de_passe}
            </dd>
          </div>
        </dl>
        <p>
          Note-le maintenant : il ne sera plus affiché. À sa première connexion, {employe.nom} choisira son propre mot de
          passe.
        </p>
        <Bouton onClick={onFermer}>C’est noté</Bouton>
      </Carte>
    </>
  );
}
