"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { House, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSession } from "../session";
import { Statut } from "../ui";
import { PremierMotDePasse } from "./EcranCompte";

export function Cadre({ children }: { children: ReactNode }) {
  const { moi, modules, peut, etat, seDeconnecter } = useSession();
  const chemin = usePathname();
  const liens = [
    { chemin: "/", libelle: "Accueil", icone: House },
    ...modules.flatMap((module) => module.ecrans).filter((ecran) => !ecran.horsMenu && peut(ecran.permission)),
  ];

  if (moi.mot_de_passe_provisoire) return <PremierMotDePasse />;

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col print:block print:min-h-0">
      <header className="flex print:hidden items-center justify-between gap-3 border-b border-trait bg-carte px-4 py-2">
        <Link
          href="/compte"
          title="Mon compte"
          className="flex min-h-12 min-w-0 flex-col justify-center rounded-lg px-2 hover:bg-fond"
        >
          <span className="truncate font-semibold">{moi.organisation.nom}</span>
          <span className="truncate text-sm text-texte-secondaire">{moi.nom}</span>
        </Link>
        <div className="flex items-center gap-1">
          <BadgeSynchronisation />
          <button
            type="button"
            aria-label="Se déconnecter"
            disabled={etat === "hors_ligne"}
            onClick={() => void seDeconnecter()}
            className="flex size-12 cursor-pointer items-center justify-center rounded-lg hover:bg-fond disabled:cursor-default disabled:opacity-40"
          >
            <LogOut aria-hidden className="size-5" />
          </button>
        </div>
      </header>
      <div className="flex flex-1 flex-col sm:flex-row print:block">
        <nav
          aria-label="Menu"
          // Sur un petit téléphone, le menu défile de côté quand les modules sont nombreux.
          className="fixed print:hidden inset-x-0 bottom-0 z-10 flex overflow-x-auto border-t border-trait bg-carte sm:static sm:w-48 sm:flex-col sm:gap-1 sm:border-t-0 sm:border-r sm:p-2"
        >
          {liens.map(({ chemin: cible, libelle, icone: Icone }) => (
            <Link
              key={cible}
              href={cible}
              aria-current={chemin === cible ? "page" : undefined}
              className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1.5 text-xs text-texte-secondaire aria-[current=page]:font-semibold aria-[current=page]:text-primaire sm:min-h-12 sm:flex-none sm:flex-row sm:justify-start sm:gap-3 sm:rounded-lg sm:px-3 sm:text-base sm:aria-[current=page]:bg-fond"
            >
              <Icone aria-hidden className="size-5" />
              {libelle}
            </Link>
          ))}
        </nav>
        <main className="min-w-0 flex-1 p-4 pb-20 sm:pb-4 print:p-0">{children}</main>
      </div>
    </div>
  );
}

function BadgeSynchronisation() {
  const { base, etat } = useSession();
  const enAttente = useLiveQuery(() => base.operations.where("statut").equals("en_attente").count(), [base]);
  const refusees = useLiveQuery(() => base.operations.where("statut").equals("refusee").count(), [base]);

  const suffixe = enAttente ? ` · ${enAttente} en attente` : "";
  let badge = <Statut ton="succes">À jour</Statut>;
  if (refusees) badge = <Statut ton="alerte">{refusees} à corriger</Statut>;
  else if (etat === "hors_ligne") badge = <Statut ton="neutre">Hors ligne{suffixe}</Statut>;
  else if (etat === "session_expiree") badge = <Statut ton="alerte">Reconnexion nécessaire</Statut>;
  else if (etat === "erreur") badge = <Statut ton="alerte">Envoi impossible{suffixe}</Statut>;
  else if (enAttente) badge = <Statut ton="attente">Envoi{suffixe}</Statut>;

  return (
    <Link
      href={etat === "session_expiree" ? "/connexion" : "/envois"}
      role="status"
      className="flex min-h-12 items-center rounded-lg px-2 hover:bg-fond"
    >
      {badge}
    </Link>
  );
}
