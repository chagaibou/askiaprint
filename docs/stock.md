# Le stock de papier

On note ce qui entre, la vente fait sortir le papier toute seule, et un comptage montre ce qui manque. Tout fonctionne sans internet.

## La mise en route

1. « Stock », puis « Ajouter » : le nom du papier, les feuilles dans une rame, et ce qui est présent maintenant.
2. « Papier par prestation » : dire ce que chaque prestation consomme. « Photocopie A4 » prend 1 feuille pour 1. « Recto verso » prend 1 feuille pour 2 pages vendues. Une reliure n'utilise pas de papier.

Une prestation pas encore réglée se vend normalement, mais ne sort aucun papier. L'écran « Stock » dit combien il en reste à régler.

## Un exemple

Lundi, il y a 2 rames d'A4. On en achète 10 à 25 000 FCFA, puis on vend 40 photocopies : AskiaPrint attend 5 960 feuilles. On en compte 5 950. « Manque 10 feuilles » s'affiche.

## Un achat se note une seule fois

L'achat crée sa dépense, et la caisse est diminuée. Il ne faut donc **pas** le noter aussi dans « Dépenses ».

| Argent pris dans | Le papier | La dépense | La caisse |
| --- | --- | --- | --- |
| Espèces, Orange Money, Moov Money | entre | créée | diminuée |
| Hors caisse | entre | créée | ne bouge pas |
| Pas de dépense | entre | aucune | ne bouge pas |

« Pas de dépense » sert à un achat déjà noté dans « Dépenses », ou qui sera payé plus tard.

Annuler l'achat annule sa dépense. L'inverse est refusé : l'argent reviendrait, mais le papier resterait dans le stock.

## Qui peut quoi

| Action | Propriétaire | Gérant | Opérateur |
| --- | --- | --- | --- |
| Voir le stock | oui | oui | non |
| Ajouter un papier, régler ce que consomme une prestation | oui | non | non |
| Noter un achat, du papier gâché ou un usage interne | oui | oui | non |
| Compter | oui | oui | non |
| Annuler une saisie, avec un motif | oui | oui | non |

## Le calcul

```
niveau = dernier comptage + entrées - sorties, depuis ce comptage
écart  = papier compté - papier attendu à cet instant
```

Le niveau n'est jamais enregistré : il est recalculé (`modules/stock/niveaux.py`).

- **Une vente reçue après un comptage corrige l'écart, pas le niveau.** Un téléphone hors ligne vend à 16 h, on compte à 18 h, la vente arrive à 20 h. Le papier était déjà parti quand on a compté.
- **Annuler, c'est dire « ce n'est jamais arrivé ».** Le papier revient à l'heure de la saisie annulée. Si des feuilles ont été gâchées par une vente annulée, il faut les noter en « Papier gâché ».
- **Changer le réglage d'une prestation ne change pas les ventes déjà faites.**
- **Le stock ne bloque jamais une vente.** Un niveau négatif veut dire « À compter ».
- **On ne modifie pas une saisie, on l'annule.** PostgreSQL refuse le reste.
- **Un mois de saisies reste sur l'appareil.** Au-delà, « Voir plus ancien » les demande au serveur.

## Comment il se branche sur les autres modules

| Annonce écoutée | Ce que fait le stock |
| --- | --- |
| `vente.validee` | sort le papier de chaque ligne |
| `vente.annulee` | remet exactement ce qui était sorti |

Ventes et Caisse ne savent pas que le stock existe. Pour la dépense d'un achat, le stock appelle le service public de Dépenses (`noter_depense`), qui fait son annonce habituelle à la caisse.

| Annonce émise | Quand |
| --- | --- |
| `achat.recu`, `achat.annule` | un achat |
| `stock.mouvement` | du papier entre ou sort, avec sa cause |
| `stock.seuil_atteint` | le niveau descend jusqu'à l'alerte |

Les ventes faites avant le réglage d'une prestation ne sortent rien : le premier comptage donne le stock de départ.

## Pas encore là

- Le coût du papier par vente et la marge. Le prix de chaque achat est gardé pour cela.
- La dette envers un fournisseur : « Pas de dépense » ne rappelle pas qu'il reste à payer.
- L'alerte envoyée au propriétaire : « Bientôt fini » est sur l'écran d'accueil, mais aucun message ne part.
- Le toner, et les compteurs des machines.
