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
| Ajouter une prestation, changer un prix | oui | non | non |
| Encaisser, voir les ventes | oui | oui | non |
| Annuler une vente, avec un motif | oui | oui | non |

Ces règles sont dans les fichiers `manifeste.py` des deux modules : une ligne à changer.

## Les règles

- **Une vente ne se modifie pas et ne s'efface pas.** PostgreSQL le refuse. On l'annule : elle reste visible, barrée, avec le nom et le motif.
- **Le prix payé est recopié dans la vente.** Changer un tarif ne change pas les ventes passées.
- **Un prix différent se voit.** Si le tarif a changé pendant qu'un téléphone était hors ligne, la vente est acceptée au prix payé, et l'écran montre les deux prix.
- **Une semaine de ventes reste sur l'appareil.** Au-delà, l'écran les demande au serveur. On ne peut annuler depuis l'écran qu'une vente de la semaine.

## Ce que la caisse et le stock reçoivent

Ventes annonce `vente.validee` et `vente.annulee`, avec la vente complète : lignes, montants, mode de paiement, boutique, vendeur. Une imprimerie qui allume la caisse plus tard reprend les ventes déjà faites (voir [La caisse](caisse.md)).

Une vente au comptoir est payée tout de suite, donc son paiement voyage dans `vente.validee`. Le futur `paiement.recu` servira aux acomptes et aux soldes des commandes. Il ne doit pas être émis aussi pour une vente au comptoir, sinon la caisse compterait l'argent deux fois.

## Pas encore là

- Le reçu et son numéro : la règle attend l'avis d'un comptable malien.
- La TVA : la colonne `taux_tva` existe et vaut zéro.
- Les prix par palier de quantité et les remises.
