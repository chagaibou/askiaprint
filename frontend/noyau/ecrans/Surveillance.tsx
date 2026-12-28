"use client";

import { useEffect } from "react";
import { signaler } from "../erreurs";

/** Écoute les erreurs que personne n'a rattrapées, sur tous les écrans. */
export function Surveillance() {
  useEffect(() => {
    // Sans `error`, l'erreur vient d'une extension du navigateur, pas de nous.
    const surErreur = (event: ErrorEvent) => event.error && signaler(event.error);
    const surRejet = (event: PromiseRejectionEvent) => signaler(event.reason);
    window.addEventListener("error", surErreur);
    window.addEventListener("unhandledrejection", surRejet);
    return () => {
      window.removeEventListener("error", surErreur);
      window.removeEventListener("unhandledrejection", surRejet);
    };
  }, []);
  return null;
}
