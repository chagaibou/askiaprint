import { Delete } from "lucide-react";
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

/** Une liste déroulante, pour un choix trop long pour des boutons. */
export function ChampListe({ libelle, ...props }: ComponentProps<"select"> & { libelle: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{libelle}</span>
      <select className="min-h-12 w-full rounded-lg border border-trait bg-carte px-3 text-base" {...props} />
    </label>
  );
}

const MONTANT_MAX = 1_000_000_000;

/** Un montant en FCFA, avec ses espaces dès la frappe : « 45 000 » se relit mieux que « 45000 ». */
export function ChampMontant({
  valeur,
  onValeur,
  ...props
}: Omit<ComponentProps<typeof Champ>, "value" | "onChange" | "type"> & {
  valeur: number | null;
  onValeur: (valeur: number | null) => void;
}) {
  return (
    <Champ
      inputMode="numeric"
      autoComplete="off"
      value={valeur?.toLocaleString("fr-FR") ?? ""}
      onChange={(event) => {
        const chiffres = event.target.value.replace(/\D/g, "");
        if (Number(chiffres) <= MONTANT_MAX) onValeur(chiffres === "" ? null : Number(chiffres));
      }}
      {...props}
    />
  );
}

/** Une case à cocher dont toute la ligne se touche. */
export function Case({ libelle, ...props }: Omit<ComponentProps<"input">, "type"> & { libelle: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-6 shrink-0 accent-primaire" {...props} />
      {libelle}
    </label>
  );
}

/** Quelques boutons dont un seul est choisi : plus rapide à toucher qu'une liste déroulante. */
export function Choix<Code extends string>({
  libelle,
  options,
  valeur,
  onValeur,
  className = "",
}: {
  libelle: string;
  options: { code: Code; libelle: string }[];
  valeur: Code | null;
  onValeur: (code: Code) => void;
  /** Le nombre de colonnes. */
  className?: string;
}) {
  return (
    <div role="group" aria-label={libelle} className={`grid gap-2 ${className}`}>
      {options.map((option) => (
        <button
          key={option.code}
          type="button"
          aria-pressed={valeur === option.code}
          onClick={() => onValeur(option.code)}
          className="min-h-12 cursor-pointer rounded-lg border border-trait px-1 text-sm font-medium aria-pressed:border-2 aria-pressed:border-primaire aria-pressed:text-primaire"
        >
          {option.libelle}
        </button>
      ))}
    </div>
  );
}

const TOUCHES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"];

/** Pavé numérique : évite le clavier du téléphone, qui cache la moitié de l'écran. */
export function PaveNumerique({ onChiffres, onEffacer }: { onChiffres: (chiffres: string) => void; onEffacer: () => void }) {
  const style =
    "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-trait bg-carte text-xl font-medium hover:bg-fond active:bg-trait";
  return (
    <div role="group" aria-label="Pavé numérique" className="grid grid-cols-3 gap-2">
      {TOUCHES.map((touche) => (
        <button key={touche} type="button" className={style} onClick={() => onChiffres(touche)}>
          {touche}
        </button>
      ))}
      <button type="button" aria-label="Effacer" className={style} onClick={onEffacer}>
        <Delete aria-hidden className="size-6" />
      </button>
    </div>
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
