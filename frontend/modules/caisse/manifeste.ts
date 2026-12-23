import { Wallet } from "lucide-react";
import { formaterMontant } from "@/noyau/format";
import type { ManifesteModule } from "@/noyau/modules";
import type { Schemas } from "@/noyau/api/client";
import { type Caisse, libelleMoyen } from "./donnees";
import { decrireEcart } from "./Ecart";
import { EcranCaisse } from "./EcranCaisse";
import { TuileCaisse } from "./TuileCaisse";

export const CAISSE: ManifesteModule = {
  code: "caisse",
  ecrans: [
    { chemin: "/caisse", libelle: "Caisse", icone: Wallet, permission: "caisse.voir", composant: EcranCaisse },
  ],
  tuiles: [{ code: "caisse.etat", permission: "caisse.voir", composant: TuileCaisse }],
  operations: {
    "caisse.ouvrir": {
      libelle: ({ donnees }) => `Ouverture de la caisse avec ${formaterMontant(Number(donnees.fond))}`,
    },
    "caisse.cloturer": {
      libelle: ({ donnees }) => {
        const { comptes } = donnees as unknown as Schemas["CaisseCloturerRequest"];
        const comptees = comptes.filter(({ moyen, montant }) => montant > 0 || moyen === "especes");
        return `Clôture de la caisse : ${comptees
          .map(({ moyen, montant }) => `${libelleMoyen(moyen)} ${formaterMontant(montant)}`)
          .join(", ")}`;
      },
      lienCorrection: () => "/caisse",
    },
    "caisse.expliquer": { libelle: ({ donnees }) => `Explication d’un écart de caisse : ${donnees.motif}` },
  },
  journal: {
    actions: {
      "caisse.ouvrir": "a ouvert la caisse",
      "caisse.cloturer": "a clôturé la caisse",
      "caisse.expliquer": "a expliqué un écart de caisse",
    },
    champs: {
      fond: { libelle: "Espèces à l’ouverture", ecrire: (valeur) => formaterMontant(Number(valeur)) },
      lignes: {
        libelle: "Compté",
        ecrire: (valeur) =>
          (valeur as Caisse["lignes"])
            .filter(({ moyen, attendu, compte }) => moyen === "especes" || attendu || compte)
            .map(({ moyen, compte, ecart }) =>
              // Avant la clôture, rien n'était compté.
              compte === null ? "" : `${libelleMoyen(moyen)} ${formaterMontant(compte)} (${decrireEcart(ecart ?? 0)})`,
            )
            .filter(Boolean)
            .join(", "),
      },
      explications: {
        libelle: "Explication",
        ecrire: (valeur) => (valeur as Caisse["explications"]).map(({ motif }) => motif).join(" ; "),
      },
      // Déjà dans la phrase du journal, ou sans intérêt pour la personne.
      boutique_id: null,
      ouverture: null,
      cloture: null,
      arrives_apres_cloture: null,
      caisse_fermee: null,
    },
  },
};
