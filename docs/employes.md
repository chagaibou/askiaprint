# Les employés

Le propriétaire crée un compte par personne. Chaque vente, dépense ou clôture porte ainsi le nom de celui qui l'a faite. L'écran « Employés » demande internet : un compte créé hors ligne ne pourrait pas se connecter.

## Les quatre rôles

| Rôle | Pour qui |
| --- | --- |
| Propriétaire | Voit et fait tout. Lui seul change les tarifs, lit le journal et gère les employés |
| Gérant | Vend, annule une vente, tient la caisse, note les dépenses, gère les clients et le stock |
| Vendeur | Vend, annule ses propres ventes avec un motif, ouvre et clôture la caisse. Ne voit ni les dépenses ni les écarts. Pour une imprimerie où plusieurs personnes vendent |
| Opérateur | Voit les clients et les tarifs. Ne vend pas |

Dans une petite imprimerie, le gérant peut rester le seul à vendre : le rôle Vendeur ne sert alors à personne, et rien ne change.

Le détail est dans le `manifeste.py` de chaque module : une permission y nomme les rôles qui l'ont.

## Ajouter Awa

1. « Employés », puis « Ajouter » : son nom, son téléphone, son rôle.
2. L'écran affiche un mot de passe provisoire, une seule fois. Le donner à Awa.
3. À sa première connexion, Awa choisit le sien. Avant cela, elle ne peut rien faire d'autre.

« 76 00 00 00 » et « 76000000 » sont le même téléphone. Il ne sert qu'à un seul compte.

## Les règles

- **On ne supprime pas un compte, on le désactive.** La personne ne peut plus se connecter, et ses ventes restent à son nom. On peut réactiver.
- **Avant de désactiver, vérifier que l'appareil affiche « À jour ».** Une vente faite hors ligne et pas encore envoyée resterait bloquée dessus jusqu'à la réactivation.
- **Un appareil hors ligne n'apprend la désactivation qu'au retour du réseau.** Ses nouvelles saisies ne sont pas acceptées par le serveur.
- **Un mot de passe oublié se remplace.** « Mot de passe oublié » en donne un provisoire et déconnecte tous les appareils de la personne. Ses saisies en attente restent sur l'appareil.
- **Le propriétaire ne peut ni se désactiver ni changer son propre rôle.** L'imprimerie garde toujours quelqu'un pour gérer les comptes.
- **Changer un rôle change aussi ce que l'appareil garde.** À la synchronisation suivante, les fiches que la personne n'a plus le droit de voir sont effacées. Le menu suit à la prochaine ouverture de l'application, et l'appareil relit alors toutes ses données.
- **Le journal garde chaque changement**, jamais un mot de passe.

Chacun change son mot de passe dans « Mon compte », en touchant son nom en haut de l'écran.

## Pas encore là

- Les salaires et les présences.
- L'envoi du mot de passe provisoire par SMS ou WhatsApp.
- Une caisse par vendeur : ils partagent celle de la boutique.
