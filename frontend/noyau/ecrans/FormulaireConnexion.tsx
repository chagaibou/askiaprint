"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { api, HorsLigne } from "../api/client";
import { memoriserMoi } from "../session";
import { Bouton, Carte, Champ } from "../ui";

const MESSAGES: Record<number, string> = {
  403: "Identifiant ou mot de passe incorrect.",
  429: "Trop d’essais. Attends une minute avant de recommencer.",
};

export function FormulaireConnexion() {
  const router = useRouter();
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function seConnecter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saisie = new FormData(event.currentTarget);
    setEnCours(true);
    setErreur("");
    try {
      const { data, response } = await api.POST("/api/v1/connexion", {
        body: {
          identifiant: String(saisie.get("identifiant")),
          mot_de_passe: String(saisie.get("mot_de_passe")),
        },
      });
      if (data) {
        memoriserMoi(data);
        router.replace("/");
        return;
      }
      setErreur(MESSAGES[response.status] ?? "La connexion a échoué. Réessaie.");
    } catch (cause) {
      if (!(cause instanceof HorsLigne)) throw cause;
      setErreur("Pas de connexion internet. Il en faut une pour se connecter la première fois.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-4">
      <h1 className="mb-6 text-2xl font-bold text-primaire">AskiaPrint</h1>
      <Carte>
        <form onSubmit={seConnecter} className="space-y-4">
          <Champ libelle="Téléphone ou e-mail" name="identifiant" autoComplete="username" required />
          <Champ libelle="Mot de passe" name="mot_de_passe" type="password" autoComplete="current-password" required />
          {erreur && (
            <p role="alert" className="text-sm text-alerte">
              {erreur}
            </p>
          )}
          <Bouton type="submit" disabled={enCours} className="w-full">
            {enCours ? "Connexion…" : "Se connecter"}
          </Bouton>
        </form>
      </Carte>
    </main>
  );
}
