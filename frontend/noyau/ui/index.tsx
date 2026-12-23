import type { ComponentProps, ReactNode } from "react";

const STYLES_BOUTON = {
  principal: "bg-primaire text-white hover:bg-primaire-fonce",
  secondaire: "border border-trait bg-carte text-texte hover:bg-fond",
};

export function Bouton({
  variante = "principal",
  className = "",
  ...props
}: ComponentProps<"button"> & { variante?: keyof typeof STYLES_BOUTON }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 font-medium disabled:cursor-default disabled:opacity-50 ${STYLES_BOUTON[variante]} ${className}`}
      {...props}
    />
  );
}

export function Champ({ libelle, ...props }: ComponentProps<"input"> & { libelle: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{libelle}</span>
      <input className="min-h-12 w-full rounded-lg border border-trait bg-carte px-3 text-base" {...props} />
    </label>
  );
}

/** `bordABord` : pour une liste dont les lignes vont jusqu'au bord. */
export function Carte({ className = "", bordABord, ...props }: ComponentProps<"section"> & { bordABord?: boolean }) {
  return (
    <section
      className={`overflow-hidden rounded-xl border border-trait bg-carte ${bordABord ? "" : "p-4"} ${className}`}
      {...props}
    />
  );
}

export function Titre({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-12 items-center justify-between gap-3">
      <h1 className="text-xl font-semibold">{children}</h1>
      {action}
    </div>
  );
}

export function Vide({ children }: { children: ReactNode }) {
  return <Carte className="text-center text-texte-secondaire">{children}</Carte>;
}

const COULEURS_STATUT = {
  attente: "bg-attente",
  succes: "bg-succes",
  alerte: "bg-alerte",
  neutre: "bg-texte-secondaire",
};

/** L'état est toujours écrit : la couleur seule ne se lit pas au soleil. */
export function Statut({ ton, children }: { ton: keyof typeof COULEURS_STATUT; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span aria-hidden className={`size-2.5 rounded-full ${COULEURS_STATUT[ton]}`} />
      {children}
    </span>
  );
}
