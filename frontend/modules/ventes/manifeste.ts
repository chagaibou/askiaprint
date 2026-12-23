import { ReceiptText, ShoppingCart } from "lucide-react";
import { formaterMontant } from "@/noyau/format";
import type { ManifesteModule } from "@/noyau/modules";
import { aPrixChange, calculerTotal, libelleMode, type Vente } from "./donnees";
import { EcranVendre } from "./EcranVendre";
import { EcranVentes } from "./EcranVentes";
import { TuileVentes } from "./TuileVentes";

export const VENTES: ManifesteModule = {
  code: "ventes",
  ecrans: [
    {
      chemin: "/vendre",
      libelle: "Vendre",
      icone: ShoppingCart,
      permission: "ventes.creer",
      composant: EcranVendre,
    },
    {
      chemin: "/ventes",
      libelle: "Ventes",
      icone: ReceiptText,
      permission: "ventes.voir",
      composant: EcranVentes,
    },
  ],
  tuiles: [{ code: "ventes.jour", permission: "ventes.voir", composant: TuileVentes }],
  operations: {
    "vente.creer": {
      libelle: ({ donnees }) => `Vente de ${formaterMontant(calculerTotal(donnees.lignes as Vente["lignes"]))}`,
      lienCorrection: (operation) => `/vendre?reprendre=${operation.id}`,
    },
    "vente.annuler": { libelle: ({ donnees }) => `Annulation d’une vente : ${donnees.motif}` },
  },
  journal: {
    actions: {
      "vente.creer": "a encaissé une vente",
      "vente.annuler": "a annulé une vente",
    },
    champs: {
      total: { libelle: "Total", ecrire: (valeur) => formaterMontant(Number(valeur)) },
      mode_paiement: { libelle: "Payé en", ecrire: libelleMode },
      reference_externe: "Numéro de transaction",
      lignes: {
        libelle: "Détail",
        ecrire: (valeur) =>
          (valeur as Vente["lignes"])
            .map((ligne) => {
              const prix = aPrixChange(ligne)
                ? ` à ${formaterMontant(ligne.prix_unitaire)} (tarif ${formaterMontant(ligne.prix_catalogue)})`
                : "";
              return `${ligne.quantite} × ${ligne.designation}${prix}`;
            })
            .join(", "),
      },
      annulation: { libelle: "Motif", ecrire: (valeur) => (valeur as NonNullable<Vente["annulation"]>).motif },
      // Déjà dans la phrase du journal, ou sans intérêt pour la personne.
      boutique_id: null,
      cree_le: null,
      vendeur: null,
      appareil: null,
    },
  },
};
