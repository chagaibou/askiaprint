"use client";

import Link from "next/link";
import { Carte } from "@/noyau/ui";
import { useClients } from "./useClients";

export function TuileClients() {
  const clients = useClients();
  return (
    <Carte>
      <h2 className="text-sm text-texte-secondaire">Clients connus</h2>
      <p className="text-3xl font-semibold">{clients?.length ?? "…"}</p>
      <Link href="/clients" className="mt-2 inline-flex min-h-12 items-center text-primaire underline">
        Voir les clients
      </Link>
    </Carte>
  );
}
