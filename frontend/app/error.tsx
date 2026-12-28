"use client";

import { useEffect } from "react";
import { signaler } from "@/noyau/erreurs";
import { Bouton } from "@/noyau/ui";

export default function EcranErreur({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => signaler(error), [error]);
  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-xl font-semibold">Un problème est survenu</h1>
      <p>Ce que tu as déjà enregistré est gardé. Le problème sera signalé automatiquement.</p>
      <Bouton onClick={retry}>Réessayer</Bouton>
    </main>
  );
}
