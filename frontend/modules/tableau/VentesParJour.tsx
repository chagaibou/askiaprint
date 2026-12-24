"use client";

import { useState } from "react";
import { formaterMontant } from "@/noyau/format";
import { formaterAxe, formaterJour, hautDeLAxe, type JourVentes } from "./donnees";

/** Une colonne par jour. Toucher une colonne, ou y aller au clavier, écrit ses chiffres au-dessus. */
export function VentesParJour({ jours }: { jours: JourVentes[] }) {
  const [choisi, setChoisi] = useState<string | null>(null);
  const haut = hautDeLAxe(Math.max(...jours.map(({ total }) => total)));
  if (haut === 0) return null;
  const meilleur = jours.reduce((a, b) => (b.total > a.total ? b : a));
  const lu = jours.find(({ jour }) => jour === choisi);
  const { jour, total, nombre } = lu ?? meilleur;

  return (
    <div className="mt-4 border-t border-trait pt-3">
      <p aria-live="polite" className="text-sm">
        <span className="text-texte-secondaire">
          {lu ? "" : "Meilleur jour : "}
          {formaterJour(jour)}
        </span>{" "}
        <span className="font-medium">{formaterMontant(total)}</span>
        <span className="text-texte-secondaire">
          {" "}
          · {nombre} vente{nombre > 1 && "s"}
        </span>
      </p>
      <div className="mt-3 flex gap-2">
        <div className="relative h-36 flex-1">
          {[0, 50, 100].map((niveau) => (
            <div key={niveau} aria-hidden className="absolute inset-x-0 border-t border-trait" style={{ bottom: `${niveau}%` }} />
          ))}
          <div role="group" aria-label="Ventes par jour" className="absolute inset-0 flex" onPointerLeave={() => setChoisi(null)}>
            {jours.map((donnee) => (
              <button
                key={donnee.jour}
                type="button"
                aria-label={`${formaterJour(donnee.jour)} : ${formaterMontant(donnee.total)}`}
                onPointerEnter={() => setChoisi(donnee.jour)}
                onFocus={() => setChoisi(donnee.jour)}
                onClick={() => setChoisi(donnee.jour)}
                className="flex h-full min-w-0 flex-1 cursor-pointer items-end justify-center px-px"
              >
                <span
                  className={`block w-full max-w-6 rounded-t bg-primaire ${lu && lu.jour !== donnee.jour ? "opacity-40" : ""}`}
                  style={{ height: `${(donnee.total / haut) * 100}%` }}
                />
              </button>
            ))}
          </div>
        </div>
        <div aria-hidden className="relative h-36 w-14 text-xs text-texte-secondaire">
          {[0, 50, 100].map((niveau) => (
            <span key={niveau} className="absolute translate-y-1/2" style={{ bottom: `${niveau}%` }}>
              {formaterAxe((haut * niveau) / 100)}
            </span>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-2 mr-16 flex justify-between text-xs text-texte-secondaire">
        <span>{formaterJour(jours[0].jour)}</span>
        <span>{formaterJour(jours[jours.length - 1].jour)}</span>
      </div>
    </div>
  );
}
