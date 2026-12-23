import { Users } from "lucide-react";
import type { OperationLocale } from "@/noyau/local/base";
import type { ManifesteModule } from "@/noyau/modules";
import { EcranClients } from "./EcranClients";
import { TuileClients } from "./TuileClients";

const lienCorrection = (operation: OperationLocale) => `/clients?reprendre=${operation.id}`;

export const CLIENTS: ManifesteModule = {
  code: "clients",
  ecrans: [
    {
      chemin: "/clients",
      libelle: "Clients",
      icone: Users,
      permission: "clients.voir",
      composant: EcranClients,
    },
  ],
  tuiles: [{ code: "clients.total", permission: "clients.voir", composant: TuileClients }],
  operations: {
    "client.creer": { libelle: ({ donnees }) => `Ajout du client ${donnees.nom}`, lienCorrection },
    "client.modifier": {
      libelle: ({ donnees }) => `Modification du client ${donnees.nom}`,
      lienCorrection,
    },
  },
  journal: {
    actions: {
      "client.creer": "a ajouté un client",
      "client.modifier": "a modifié un client",
    },
    champs: { nom: "Nom", telephone: "Téléphone", note: "Note" },
  },
};
