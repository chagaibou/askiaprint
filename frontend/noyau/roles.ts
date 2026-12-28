import type { Schemas } from "./api/client";

export type Role = Schemas["Moi"]["role"];

/** Du plus courant au plus puissant. Les droits eux-mêmes sont dans les `manifeste.py`. */
export const ROLES: { code: Role; libelle: string; description: string }[] = [
  {
    code: "vendeur",
    libelle: "Vendeur",
    description: "Vend, annule ses propres ventes avec un motif, ouvre et compte la caisse. Ne voit ni les dépenses, ni les écarts, ni le stock.",
  },
  {
    code: "operateur",
    libelle: "Opérateur",
    description: "Voit les clients et les tarifs, sans les changer. Ne vend pas.",
  },
  {
    code: "gerant",
    libelle: "Gérant",
    description: "Vend, annule une vente, tient la caisse, note les dépenses, gère les clients et le stock.",
  },
  {
    code: "proprietaire",
    libelle: "Propriétaire",
    description: "Peut tout faire : changer les tarifs, lire le journal, gérer les employés.",
  },
];

export function libelleRole(code: unknown): string {
  return ROLES.find((role) => role.code === code)?.libelle ?? String(code);
}
