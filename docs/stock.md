# Le stock

Papier, plastiques et anneaux de reliure, toner, colle : tout ce que l'imprimerie achète et consomme. On note ce qui entre, la vente fait sortir ce qu'elle consomme, et un comptage montre ce qui manque. Tout fonctionne sans internet.

## La mise en route

1. « Stock », puis « Ajouter » : la famille, le nom, comment on l'utilise et comment on l'achète, et ce qui est présent maintenant.
2. « Consommé par prestation » : dire ce que chaque prestation prend dans le stock, un ou plusieurs articles.

| Article | On l'utilise par | On l'achète par |
| --- | --- | --- |
| A4 80 g | feuille | rame de 500 |
| Anneau 10 mm | pièce | boîte de 100 |
| Colle blanche | tube | à l'unité |

| Prestation | Ce qu'elle consomme |
| --- | --- |
| Photocopie A4 | 1 feuille d'A4 |
| Recto verso | 1 feuille d'A4 pour 2 pages vendues |
| Reliure | 2 plastiques et 1 anneau |

Une prestation pas encore réglée se vend normalement, mais ne sort rien du stock. L'écran « Stock » dit combien il en reste à régler.

## Un exemple

Lundi, il y a 2 rames d'A4. On en achète 10 à 25 000 FCFA, puis on vend 40 photocopies : AskiaPrint attend 5 960 feuilles. On en compte 5 950. « Manque 10 feuilles » s'affiche.

## Ce qui ne se compte pas par vente

Un tube de colle sert à beaucoup de reliures, sans qu'on sache combien. On ne le règle dans aucune prestation : on note ses achats, et on le compte de temps en temps. Le comptage dit alors « Utilisé : 2 tubes », et non « Manque ».

La règle est automatique : un article cité par une prestation est attendu à l'unité près, les autres se mesurent par comptage.

## Un achat se note une seule fois

L'achat crée sa dépense, et la caisse est diminuée. Il ne faut donc **pas** le noter aussi dans « Dépenses ».

| Argent pris dans | L'article | La dépense | La caisse |
| --- | --- | --- | --- |
| Espèces, Orange Money, Moov Money | entre | créée | diminuée |
| Hors caisse | entre | créée | ne bouge pas |
| Pas de dépense | entre | aucune | ne bouge pas |

Un achat de toner va dans la catégorie « Toner et encre », tous les autres dans « Papier et fournitures ».

« Pas de dépense » sert à un achat déjà noté dans « Dépenses », ou qui sera payé plus tard.

Annuler l'achat annule sa dépense. L'inverse est refusé : l'argent reviendrait, mais l'article resterait dans le stock.

## Qui peut quoi

| Action | Propriétaire | Gérant | Vendeur | Opérateur |
| --- | --- | --- | --- | --- |
| Voir le stock | oui | oui | non | non |
| Ajouter un article, régler ce que consomme une prestation | oui | non | non | non |
| Noter un achat, une perte ou un usage interne | oui | oui | non | non |
| Compter | oui | oui | non | non |
| Annuler une saisie, avec un motif | oui | oui | non | non |

## Le calcul

```
niveau = dernier comptage + entrées - sorties, depuis ce comptage
écart  = quantité comptée - quantité attendue à cet instant
```

Le niveau n'est jamais enregistré : il est recalculé (`modules/stock/niveaux.py`).

- **Une vente reçue après un comptage corrige l'écart, pas le niveau.** Un téléphone hors ligne vend à 16 h, on compte à 18 h, la vente arrive à 20 h. Ce qu'elle a consommé était déjà parti quand on a compté.
- **Annuler, c'est dire « ce n'est jamais arrivé ».** Le stock revient à l'heure de la saisie annulée. Si une vente annulée a gâché des feuilles, il faut les noter en « Perte ».
- **Changer le réglage d'une prestation ne change pas les ventes déjà faites.**
- **Le stock ne bloque jamais une vente.** Un niveau négatif veut dire « À compter ».
- **On ne modifie pas une saisie, on l'annule.** PostgreSQL refuse le reste.
- **Un mois de saisies reste sur l'appareil.** Au-delà, « Voir plus ancien » les demande au serveur.

## Comment il se branche sur les autres modules

| Annonce écoutée | Ce que fait le stock |
| --- | --- |
| `vente.validee` | sort ce que chaque ligne consomme |
| `vente.annulee` | remet exactement ce qui était sorti |

Ventes et Caisse ne savent pas que le stock existe. Pour la dépense d'un achat, le stock appelle le service public de Dépenses (`noter_depense`), qui fait son annonce habituelle à la caisse.

| Annonce émise | Quand |
| --- | --- |
| `achat.recu`, `achat.annule` | un achat |
| `stock.mouvement` | un article entre ou sort, avec sa cause |
| `stock.seuil_atteint` | le niveau descend jusqu'à l'alerte |

Les ventes faites avant le réglage d'une prestation ne sortent rien : le premier comptage donne le stock de départ.

## Pas encore là

- Le coût du stock consommé par vente et la marge. Le prix de chaque achat est gardé pour cela.
- La dette envers un fournisseur : « Pas de dépense » ne rappelle pas qu'il reste à payer.
- L'alerte envoyée au propriétaire : « Bientôt fini » est sur l'écran d'accueil, mais aucun message ne part.
- Les compteurs des machines, pour savoir combien de pages fait un toner.
- Les quantités à virgule (un demi-litre) et d'autres unités : la liste est dans `models.py`.

## Pour le développeur

Le module est né avec le papier seul. Les champs `feuilles` et `feuilles_par_rame` gardent leur nom, parce que des téléphones les envoient déjà : pour une colle, lire « unités » et « unités par lot ».
