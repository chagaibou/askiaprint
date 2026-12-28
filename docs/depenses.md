# Les dépenses

Du toner acheté avec l'argent du tiroir, la recette remise au propriétaire le soir : on le note, et la caisse ne le voit plus comme un manque. Tout fonctionne sans internet.

## Noter une sortie d'argent

1. « Dépenses », puis « Ajouter ».
2. Choisir « Une dépense » ou « Remis au propriétaire ».
3. Taper le montant, et pour quoi si c'est une dépense.
4. Dire d'où vient l'argent : espèces, Orange Money, Moov Money ou **hors caisse**.

## Un exemple

La caisse ouvre avec 25 000 FCFA et reçoit 45 000 FCFA de ventes. On achète un toner à 15 000 FCFA, puis on remet 30 000 FCFA au propriétaire. La caisse attend 25 000 FCFA, pas 70 000.

## Qui peut quoi

| Action | Propriétaire | Gérant | Vendeur | Opérateur |
| --- | --- | --- | --- | --- |
| Voir et noter les dépenses et les remises | oui | oui | non | non |
| Annuler, avec un motif | oui | oui | non | non |

## Les règles

- **L'argent remis au propriétaire n'est pas une dépense.** Il sort de la caisse, mais il est compté à part. Sinon le bénéfice paraîtrait plus faible qu'il n'est.
- **Un achat pour le stock (papier, toner, reliure, colle) se note dans [Stock](stock.md).** Sa dépense arrive ici toute seule, et s'annule avec l'achat.
- **« Hors caisse » ne touche pas à la caisse.** Pour un achat payé de la poche du propriétaire, ou un achat oublié dont la caisse est déjà clôturée. Dans ce second cas, l'écart de cette caisse s'explique dans « Caisse ».
- **L'heure de la saisie décide de la caisse.** On note au moment où l'argent sort.
- **On ne modifie pas, on annule.** L'argent revient dans la caisse au moment de l'annulation : la caisse d'hier ne change pas.
- **Un mois reste sur l'appareil.** Les mois précédents se consultent avec une connexion.

## Ce que les autres modules reçoivent

| Annonce | Quand |
| --- | --- |
| `depense.validee`, `depense.annulee` | une vraie dépense |
| `remise.validee`, `remise.annulee` | de l'argent remis au propriétaire |

Chaque annonce contient toute la fiche. La caisse écoute les quatre. Les futures marges n'écouteront que `depense`, et ne prendront donc jamais une remise pour une charge.

## Pas encore là

- **L'accord du propriétaire au-delà d'un montant.** Il voit tout sur son écran d'accueil et dans le journal, mais rien ne lui est demandé.
- La confirmation, par le propriétaire, de l'argent qu'on dit lui avoir remis.
- La photo du reçu, et les dettes envers les fournisseurs.
