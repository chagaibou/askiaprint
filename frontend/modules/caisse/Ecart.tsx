import { formaterMontant } from "@/noyau/format";
import { Statut } from "@/noyau/ui";
import { type Caisse, libelleMoyen, lignesEnEcart } from "./donnees";

/** « Caisse juste », ou ce qui manque ou dépasse pour chaque moyen de paiement. */
export function Ecarts({ caisse }: { caisse: Caisse }) {
  const ecarts = lignesEnEcart(caisse);
  if (ecarts.length === 0) return <Statut ton="succes">Caisse juste</Statut>;
  return (
    <ul>
      {ecarts.map(({ moyen, ecart }) => (
        <li key={moyen}>
          <Statut ton="alerte">
            {libelleMoyen(moyen)} : {decrireEcart(ecart!)}
          </Statut>
        </li>
      ))}
    </ul>
  );
}

export function decrireEcart(ecart: number): string {
  if (ecart === 0) return "juste";
  return ecart < 0 ? `il manque ${formaterMontant(-ecart)}` : `${formaterMontant(ecart)} en trop`;
}
