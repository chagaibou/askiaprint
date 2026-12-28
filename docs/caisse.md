# La caisse

Le matin, on compte les espèces et on ouvre. Le soir, on compte de nouveau et on clôture. AskiaPrint compare l'argent compté avec les ventes et les [dépenses](depenses.md), et montre l'écart. Tout fonctionne sans internet.

## Une journée

1. **Ouvrir** : taper les espèces présentes, par exemple 25 000 FCFA.
2. **Vendre** comme d'habitude. La caisse suit toute seule.
3. **Clôturer** : taper les espèces, et ce qui a été reçu sur Orange Money et Moov Money. On compte *avant* de voir le montant attendu.
4. **Comparer** : s'il y a un écart, il faut écrire pourquoi.

## Le calcul

```
espèces attendues = espèces à l'ouverture + ventes en espèces - annulations en espèces
                    - dépenses et argent remis au propriétaire, en espèces
écart             = argent compté - argent attendu
```

Orange Money et Moov Money se calculent pareil, en partant de zéro. Chaque moyen garde son propre écart : 1 000 FCFA manquants en espèces et 1 000 FCFA en trop sur Orange Money signalent une vente enregistrée avec le mauvais mode, pas une caisse juste.

## Qui peut quoi

| Action | Propriétaire | Gérant | Vendeur | Opérateur |
| --- | --- | --- | --- | --- |
| Ouvrir, compter et clôturer | oui | oui | oui | non |
| Voir l'argent attendu et les écarts, les expliquer | oui | oui | non | non |

Le vendeur compte et clôture sans voir l'argent attendu ni l'écart : l'attendu tient compte des dépenses, qu'il ne voit pas. Le serveur ne lui envoie pas ces montants. L'écart s'affiche chez le gérant et le propriétaire, « à expliquer ».

## Les règles

- **Une seule caisse ouverte par boutique**, partagée par tous ceux qui vendent. Si deux téléphones hors ligne ouvrent chacun la leur, la seconde est refusée avec un motif.
- **L'heure de la vente décide de sa caisse**, pas l'heure où le serveur la reçoit.
- **Une vente reçue après la clôture corrige l'écart.** Un téléphone hors ligne vend à 16 h, la caisse est clôturée à 18 h, la vente arrive à 20 h : l'écart est recalculé, et l'écran le dit. Personne n'est accusé à tort.
- **Annuler une vente sort l'argent au moment de l'annulation.** Annuler aujourd'hui une vente d'hier ne change pas la caisse d'hier.
- **On peut vendre ou dépenser caisse fermée.** L'opération n'est pas bloquée, mais l'écran de la caisse la signale. Une opération faite avant la toute première ouverture n'est pas signalée.
- **Une clôture ne se modifie pas et ne s'efface pas.** PostgreSQL le refuse. On ajoute une explication.
- **Un mois de caisses reste sur l'appareil.** Au-delà, « Voir plus ancien » les demande au serveur.

## Comment elle se branche sur les autres modules

La caisse écoute des annonces, sans que Ventes ni Dépenses sachent qu'elle existe :

| Annonce | Ce que fait la caisse |
| --- | --- |
| `vente.validee` | note une entrée d'argent |
| `vente.annulee` | note une sortie d'argent |
| `depense.validee`, `remise.validee` | note une sortie d'argent, sauf « Hors caisse » |
| `depense.annulee`, `remise.annulee` | note une entrée d'argent, sauf « Hors caisse » |

Ces notes sont les *mouvements* (`modules/caisse/abonnes.py`). L'écart n'est jamais enregistré : il est recalculé à partir d'eux, ce qui permet à une vente en retard de le corriger.

Un achat pour le stock passe par `depense.validee`, comme les autres dépenses. Dépenses peut rester éteint : la caisse marche sans lui. Les acomptes des commandes viendront par `paiement.recu`.

La caisse annonce `caisse.ouverte` et `caisse.cloturee`, pour les futures notifications et la trésorerie. L'écart de `caisse.cloturee` est celui connu à cet instant.

## Pas encore là

- L'alerte envoyée au propriétaire : l'écart est sur son écran d'accueil, mais aucun message ne part.
- Une caisse par vendeur.
