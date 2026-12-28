# La vente au comptoir

Deux modules : **Catalogue** (les prestations et leur prix) et **Ventes** (encaisser, annuler, consulter). Ventes s'appuie sur Catalogue, jamais l'inverse.

## Une vente en trois touches

1. Toucher « Photocopie A4 ».
2. Taper 40 au pavé numérique.
3. Toucher « Encaisser 1 000 FCFA ».

Espèces est choisi d'avance. Pour Orange Money ou Moov Money, il y a une touche de plus et un numéro de transaction facultatif. Tout fonctionne sans internet.

## Qui peut quoi

| Action | Propriétaire | Gérant | Vendeur | Opérateur |
| --- | --- | --- | --- | --- |
| Ouvrir l'écran des tarifs | oui | oui | non | oui |
| Ajouter une prestation, changer son tarif | oui | non | non | non |
| Changer le prix pour une vente | oui | oui | oui | non |
| Vendre sous le prix minimum | oui | non | non | non |
| Encaisser, voir les ventes | oui | oui | oui | non |
| Annuler sa propre vente, avec un motif | oui | oui | oui | non |
| Annuler la vente d'un autre, avec un motif | oui | oui | non | non |

Le vendeur voit les prix sur l'écran de vente, pas l'écran des tarifs. S'il annule une de ses ventes, le motif est obligatoire : la vente reste visible, barrée, avec son nom, l'heure et le motif, et le propriétaire la retrouve dans son journal et son tableau de bord.

Ces règles sont dans les fichiers `manifeste.py` des deux modules : une ligne à changer.

## Les règles

- **Une vente ne se modifie pas et ne s'efface pas.** PostgreSQL le refuse. On l'annule : elle reste visible, barrée, avec le nom et le motif.
- **Le prix payé est recopié dans la vente.** Changer un tarif ne change pas les ventes passées.
- **Le tarif est un prix de départ.** Le vendeur le change en touchant « Prix » : 15 FCFA la photocopie pour une grosse quantité, par exemple. Le tarif du catalogue ne bouge pas.
- **Une prestation peut avoir un prix minimum.** En dessous, le bouton « Encaisser » du gérant et du vendeur est bloqué. Le serveur, lui, ne refuse pas une vente déjà payée : si un téléphone hors ligne avait un ancien minimum, elle est enregistrée et signalée « Sous le minimum ».
- **Un prix différent se voit.** « Ventes » et le journal montrent les deux prix, et la journée affiche l'écart total avec les tarifs. Un tarif changé pendant qu'un téléphone était hors ligne apparaît de la même façon.
- **Une semaine de ventes reste sur l'appareil.** Au-delà, l'écran les demande au serveur. On ne peut annuler depuis l'écran qu'une vente de la semaine.

## Le reçu

Après « Encaisser », toucher « Voir le reçu », puis « Imprimer ». Il se retrouve aussi dans « Ventes ». Il s'imprime sur papier A4 comme sur un ticket de 80 mm, selon l'imprimante choisie.

- **Deux numéros.** L'appareil donne tout de suite un numéro provisoire, `T1-000012` : le douzième reçu de l'appareil T1. À la réception, le serveur donne le numéro définitif, `000045`. Les deux restent écrits sur le reçu : on retrouve la vente avec le papier du client.
- **Une seule suite par imprimerie, sans trou ni doublon.** Une vente annulée garde son numéro, et son reçu porte « ANNULÉ ». Les numéros suivent l'ordre d'arrivée au serveur, pas l'heure de la vente. Les ventes faites avant l'arrivée des reçus ont été numérotées de la même façon.
- **La TVA est facultative.** Elle se choisit pour chaque vente, avec la case « Ajouter la TVA (18 %) », décochée au départ. Les prix sont hors taxe : 1 000 FCFA deviennent 1 180 FCFA, et c'est ce que la caisse encaisse. Elle est calculée sur le total et arrondie au franc.
- **Ajouter la TVA après coup**, c'est annuler la vente et la refaire : une vente enregistrée ne change pas.
- **Ce reçu n'est pas une facture normalisée.** Au Mali, celle-ci est un document sécurisé, avec ses propres règles (décret n° 2022-0733/PT-RM).

Le compteur est dans `noyau/numerotation` : les factures et les devis auront chacun leur suite.

## Ce que la caisse et le stock reçoivent

Ventes annonce `vente.validee` et `vente.annulee`, avec la vente complète : lignes, montants, mode de paiement, boutique, vendeur. Une imprimerie qui allume la caisse plus tard reprend les ventes déjà faites (voir [La caisse](caisse.md)).

Une vente au comptoir est payée tout de suite, donc son paiement voyage dans `vente.validee`. Le futur `paiement.recu` servira aux acomptes et aux soldes des commandes. Il ne doit pas être émis aussi pour une vente au comptoir, sinon la caisse compterait l'argent deux fois.

## Pas encore là

- L'adresse, le téléphone et le NIF de l'imprimerie sur le reçu, et le nom du client.
- Les prix par palier de quantité automatiques.
- L'accord du propriétaire à distance pour un prix sous le minimum : il doit faire la vente avec son compte.
