import { CircleUser, CloudUpload, IdCard, ScrollText } from "lucide-react";
import { EcranCompte } from "./ecrans/EcranCompte";
import { EcranEmployes } from "./ecrans/EcranEmployes";
import { EcranEnvois } from "./ecrans/EcranEnvois";
import { EcranJournal } from "./ecrans/EcranJournal";
import type { ManifesteModule } from "./modules";
import { libelleRole } from "./roles";

export const NOYAU: ManifesteModule = {
  code: "noyau",
  ecrans: [
    { chemin: "/envois", libelle: "Envois", icone: CloudUpload, composant: EcranEnvois },
    {
      chemin: "/journal",
      libelle: "Journal",
      icone: ScrollText,
      permission: "audit.voir",
      composant: EcranJournal,
    },
    {
      chemin: "/employes",
      libelle: "Employés",
      icone: IdCard,
      permission: "employes.gerer",
      composant: EcranEmployes,
    },
    { chemin: "/compte", libelle: "Mon compte", icone: CircleUser, horsMenu: true, composant: EcranCompte },
  ],
  tuiles: [],
  operations: {},
  journal: {
    actions: {
      "session.ouvrir": "s’est connecté(e)",
      "mot_de_passe.changer": "a changé son mot de passe",
      "employe.creer": "a ajouté un employé",
      "employe.modifier": "a modifié un employé",
      "employe.desactiver": "a désactivé un employé",
      "employe.reactiver": "a réactivé un employé",
      "employe.mot_de_passe": "a donné un nouveau mot de passe à un employé",
    },
    champs: {
      employe: "Employé",
      nom: "Nom",
      identifiant: "Téléphone ou e-mail",
      role: { libelle: "Rôle", ecrire: libelleRole },
    },
  },
};
