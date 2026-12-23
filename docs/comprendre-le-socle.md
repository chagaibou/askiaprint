# Comprendre le socle

## L'image à garder en tête

Imagine l'imprimerie comme un bâtiment.

- Le **noyau**, ce sont les murs, l'électricité et la porte d'entrée. Il sait qui entre, note ce qui se passe et transporte les messages. Il ne sait pas ce qu'est une photocopie.
- Un **module**, c'est un atelier qu'on installe dans le bâtiment : Clients, Catalogue, Ventes, Dépenses et Caisse aujourd'hui, puis Stock.
- Un **événement**, c'est une annonce au haut-parleur : « une vente vient d'être validée ». Celui qui annonce ne sait pas qui écoute.

Dans un monolithe simple, le code de la vente appellerait directement le stock, puis la caisse, puis les marges. Chaque nouveauté obligerait à rouvrir le code de la vente. Ici, la vente fait son annonce et s'arrête là. Quand le module Marges arrivera en V2, il écoutera la même annonce, et le code de la vente ne bougera pas.

## Le trajet d'une saisie

Awa ajoute le client « Moussa » pendant une coupure internet.

1. **Le téléphone** enregistre une *opération* : « ajouter le client Moussa, saisi par Awa à 10 h 12 ». L'écran montre Moussa tout de suite, avec la mention « En attente ».
2. **Le réseau revient.** Le téléphone envoie ses opérations, dans l'ordre.
3. **Le noyau** vérifie qu'il n'a pas déjà reçu cette opération, que le module Clients est allumé et qu'Awa a le droit d'ajouter un client.
4. **Le module Clients** crée la fiche et annonce `client.cree`.
5. **Le noyau** note dans le journal : Awa, ajout du client, 10 h 12, appareil T2.
6. **Les autres appareils** reçoivent la fiche à leur prochaine synchronisation.

Les étapes 3 à 5 réussissent ensemble ou pas du tout.

Tout passe par ce chemin, même avec une bonne connexion. Il n'y a donc qu'une seule façon d'écrire à tester.

## Les briques du noyau

| Brique | Son rôle | Exemple |
| --- | --- | --- |
| Organisations | Sépare les imprimeries | AskiaTech ne verra jamais les clients d'une autre |
| Identité | Qui se connecte, avec quel rôle et quel appareil | L'opérateur voit les clients, mais ne peut pas en ajouter |
| Audit | Le journal que personne ne peut modifier | « Awa a changé le téléphone de Moussa » |
| Événements | Le haut-parleur | `client.cree`, `vente.validee` |
| Synchronisation | Reçoit les opérations des appareils | La saisie de 10 h 12 envoyée à 11 h |

## Les protections, et pourquoi elles tiennent

**Une imprimerie ne voit jamais les données d'une autre.** Il y a deux barrières. Le code filtre automatiquement chaque lecture. Si un développeur oublie ce filtre, PostgreSQL bloque quand même les lignes des autres. L'application refuse de démarrer si cette seconde barrière est inactive.

**Une même saisie n'est jamais comptée deux fois.** Chaque opération a un identifiant unique créé sur le téléphone. Si le réseau coupe pendant l'envoi, le téléphone renvoie la même, et le serveur la reconnaît.

**Le journal ne se modifie pas.** La base de données refuse toute correction ou suppression, même demandée par notre propre code.

**Un refus n'est jamais silencieux.** Si deux personnes modifient la même fiche, la seconde voit « 1 à corriger » avec le motif, et peut reprendre sa saisie.

**Chacun signe ses saisies.** Sur un appareil partagé, les saisies d'Awa ne partent que lorsqu'Awa est connectée. Personne ne peut les envoyer à sa place.

## Deux comportements à connaître

- **Une panne imprévue du serveur arrête la file.** Si une opération provoque un bug, les suivantes attendent sur l'appareil, pour respecter l'ordre. Rien n'est perdu, mais la file ne repart qu'une fois le bug corrigé. Un refus normal, lui, ne bloque pas la suite.
- **L'heure vient de l'appareil.** Le journal garde aussi l'heure de réception par le serveur, ce qui permet de repérer un téléphone mal réglé.

## Ce qui reste à décider

La numérotation des reçus hors ligne n'est pas construite. Chaque appareil a déjà son code (T1, T2), qui servira au numéro provisoire, mais la règle définitive attend la confirmation d'un comptable malien.
