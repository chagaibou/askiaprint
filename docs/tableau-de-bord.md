# Le tableau de bord

Le propriétaire ouvre « Tableau » et voit en un coup d'œil ce qui est vendu, ce qui est dépensé et ce qui demande son attention, même s'il n'est pas à l'imprimerie. Il faut une connexion internet.

## Choisir une période

| Période | Comparée à |
| --- | --- |
| Aujourd'hui | hier, jusqu'à la même heure |
| 7 jours | les 7 jours d'avant |
| Ce mois | le mois dernier, jusqu'à la même date |
| Mois dernier | le mois d'avant, en entier |

À 10 h, « aujourd'hui » se compare à hier jusqu'à 10 h. Sinon, chaque matin paraîtrait mauvais.

## Ce qu'on y lit

- **Vendu**, par moyen de paiement et par jour. C'est ce que les clients ont payé, TVA comprise ; la part de TVA à reverser est écrite dessous.
- **Dépensé**, et à part ce qui a été remis au propriétaire.
- **Ventes moins dépenses**, TVA retirée : elle est due à l'État. Ce n'est pas le bénéfice : dix rames achetées aujourd'hui comptent en entier aujourd'hui, même si elles servent tout le mois. La marge viendra avec un autre module.
- **À surveiller** : ventes à prix changé, annulations, écarts de caisse, écarts de comptage, articles bientôt finis.
- **Ce qui se vend le mieux** (hors TVA), **par vendeur** et **où part l'argent**.

## Les règles

- **Seul le propriétaire le voit.** Une ligne à changer dans `modules/tableau/manifeste.py`.
- **Une vente annulée ne compte dans aucun total.** L'annulation, elle, apparaît le jour où elle est faite : annuler aujourd'hui une vente d'il y a trois jours se voit aujourd'hui.
- **L'écart des prix changés** est la différence entre le prix payé et le tarif, comme dans « Ventes ». Une vente plus chère que le tarif compense une vente moins chère ; le détail montre les deux.
- **Une saisie encore dans un téléphone hors ligne manque.** Elle s'ajoute, à sa vraie date, quand elle arrive au serveur.
- **Un module éteint n'a pas de rubrique.** Sans Caisse, par exemple, les écarts de caisse n'apparaissent pas.

## Pour le développeur

Le module n'a aucune table et n'écoute aucune annonce. Il demande ses chiffres aux services publics de Ventes, Dépenses, Caisse et Stock à chaque lecture (`modules/tableau/services.py`), donc rien ne peut se désaccorder. Les niveaux du stock, eux, viennent de l'appareil, avec la même règle que l'écran « Stock ».

## Pas encore là

- Le bénéfice et la marge par prestation.
- Un message envoyé au propriétaire : il doit ouvrir l'écran.
- Choisir des dates libres, ou exporter les chiffres.
