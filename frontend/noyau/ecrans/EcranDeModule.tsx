"use client";

import { Suspense } from "react";
import { useSession } from "../session";
import { Vide } from "../ui";

export function EcranDeModule({ chemin }: { chemin: string }) {
  const { modules, peut } = useSession();
  const ecran = modules.flatMap((module) => module.ecrans).find((e) => e.chemin === chemin);
  if (!ecran) return <Vide>Cette fonction n’est pas activée pour ton imprimerie.</Vide>;
  if (!peut(ecran.permission)) return <Vide>Ton rôle ne donne pas accès à cet écran.</Vide>;
  const Composant = ecran.composant;
  return (
    <Suspense>
      <Composant />
    </Suspense>
  );
}
