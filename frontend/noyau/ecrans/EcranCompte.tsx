"use client";

import { type FormEvent, useState } from "react";
import { api, HorsLigne, lireErreurs } from "../api/client";
import { libelleRole } from "../roles";
import { useSession } from "../session";
import { Bouton, Carte, Champ, Titre } from "../ui";

export function EcranCompte() {
  const { moi } = useSession();
  const [change, setChange] = useState(false);
  return (
    <>
      <Titre>Mon compte</Titre>
      <Carte className="mb-4">
        <p className="font-medium">{moi.nom}</p>
        <p className="text-sm text-texte-secondaire">
          {libelleRole(moi.role)} · {moi.organisation.nom}
        </p>
      </Carte>
      <Carte>
        <h2 className="mb-3 font-semibold">Changer mon mot de passe</h2>
        {change ? (
          <p role="status" className="text-succes">
            Mot de passe changé. Tes autres appareils devront se reconnecter.
          </p>
        ) : (
          <FormulaireMotDePasse onChange={() => setChange(true)} />
        )}
      </Carte>
    </>
  );
}

/** Remplace toute l'application tant que la personne garde le mot de passe donné par le propriétaire. */
export function PremierMotDePasse() {
  const { moi, seDeconnecter } = useSession();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-4">
      <h1 className="mb-2 text-2xl font-bold text-primaire">Bienvenue {moi.nom}</h1>
      <p className="mb-6">Choisis ton mot de passe. Personne d’autre ne le connaîtra, et tes ventes porteront ton nom.</p>
      <Carte>
        <FormulaireMotDePasse />
      </Carte>
      <Bouton variante="secondaire" className="mt-4" onClick={() => void seDeconnecter()}>
        Se déconnecter
      </Bouton>
    </main>
  );
}

function FormulaireMotDePasse({ onChange }: { onChange?: () => void }) {
  const { moi, actualiserMoi } = useSession();
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saisie = new FormData(event.currentTarget);
    const nouveau = String(saisie.get("nouveau"));
    if (nouveau !== saisie.get("confirmation")) return setErreur("Les deux mots de passe sont différents.");
    setEnCours(true);
    setErreur("");
    try {
      const { data, error, response } = await api.POST("/api/v1/moi/mot-de-passe", {
        body: { nouveau, ...(moi.mot_de_passe_provisoire ? {} : { ancien: String(saisie.get("ancien")) }) },
      });
      if (data) {
        onChange?.();
        actualiserMoi(data);
      } else if (response.status === 429) setErreur("Trop d’essais. Attends une minute avant de recommencer.");
      else setErreur(lireErreurs(error));
    } catch (cause) {
      if (!(cause instanceof HorsLigne)) throw cause;
      setErreur("Il faut une connexion internet pour changer de mot de passe.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <form onSubmit={soumettre} className="space-y-4">
      {!moi.mot_de_passe_provisoire && (
        <Champ libelle="Mot de passe actuel" name="ancien" type="password" autoComplete="current-password" required />
      )}
      <Champ
        libelle="Nouveau mot de passe"
        name="nouveau"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        required
      />
      <p className="-mt-2 text-sm text-texte-secondaire">Au moins 8 caractères, avec des lettres.</p>
      <Champ libelle="Encore une fois" name="confirmation" type="password" autoComplete="new-password" required />
      {erreur && (
        <p role="alert" className="text-sm text-alerte">
          {erreur}
        </p>
      )}
      <Bouton type="submit" disabled={enCours} className="w-full">
        Enregistrer
      </Bouton>
    </form>
  );
}
