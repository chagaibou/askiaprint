# La vente au comptoir

Deux modules : **Catalogue** (les prestations et leur prix) et **Ventes** (encaisser, annuler, consulter). Ventes s'appuie sur Catalogue, jamais l'inverse.

## Une vente en trois touches

1. Toucher « Photocopie A4 ».
2. Taper 40 au pavé numérique.
3. Toucher « Encaisser 1 000 FCFA ».

Espèces est choisi d'avance. Pour Orange Money ou Moov Money, il y a une touche de plus et un numéro de transaction facultatif. Tout fonctionne sans internet.

## Qui peut quoi

| Action | Propriétaire | Gérant | Opérateur |
| --- | --- | --- | --- |
| Voir les tarifs | oui | oui | oui |
| Ajouter une prestation, changer son tarif | oui | non | non |
| Changer le prix pour une vente | oui | oui | non |
| Vendre sous le prix minimum | oui | non | non |
| Encaisser, voir les ventes | oui | oui | non |
| Annuler une vente, avec un motif | oui | oui | non |

Ces règles sont dans les fichiers `manifeste.py` des deux modules : une ligne à changer.

## Les règles

- **Une vente ne se modifie pas et ne s'efface pas.** PostgreSQL le refuse. On l'annule : elle reste visible, barrée, avec le nom et le motif.
- **Le prix payé est recopié dans la vente.** Changer un tarif ne change pas les ventes passées.
- **Le tarif est un prix de départ.** Le vendeur le change en touchant « Prix » : 15 FCFA la photocopie pour une grosse quantité, par exemple. Le tarif du catalogue ne bouge pas.
- **Une prestation peut avoir un prix minimum.** En dessous, le bouton « Encaisser » du gérant est bloqué. Le serveur, lui, ne refuse pas une vente déjà payée : si un téléphone hors ligne avait un ancien minimum, elle est enregistrée et signalée « Sous le minimum ».
- **Un prix différent se voit.** « Ventes » et le journal montrent les deux prix, et la journée affiche l'écart total avec les tarifs. Un tarif changé pendant qu'un téléphone était hors ligne apparaît de la même façon.
- **Une semaine de ventes reste sur l'appareil.** Au-delà, l'écran les demande au serveur. On ne peut annuler depuis l'écran qu'une vente de la semaine.

## Ce que la caisse et le stock reçoivent

Ventes annonce `vente.validee` et `vente.annulee`, avec la vente complète : lignes, montants, mode de paiement, boutique, vendeur. Une imprimerie qui allume la caisse plus tard reprend les ventes déjà faites (voir [La caisse](caisse.md)).

Une vente au comptoir est payée tout de suite, donc son paiement voyage dans `vente.validee`. Le futur `paiement.recu` servira aux acomptes et aux soldes des commandes. Il ne doit pas être émis aussi pour une vente au comptoir, sinon la caisse compterait l'argent deux fois.

## Pas encore là

- Le reçu et son numéro : la règle attend l'avis d'un comptable malien.
- La TVA : la colonne `taux_tva` existe et vaut zéro.
- Les prix par palier de quantité automatiques.
- L'accord du propriétaire à distance pour un prix sous le minimum : il doit faire la vente avec son compte.
