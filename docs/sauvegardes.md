# Sauvegardes et suivi des erreurs

Chaque nuit à 2 h, AskiaPrint envoie une copie chiffrée de la base **hors du serveur**, puis la restaure à côté pour vérifier qu'elle se relit. Si la sauvegarde échoue, ou si l'application tombe en panne, un e-mail arrive.

## Préparer, une seule fois

1. **Un espace de stockage**, chez un autre fournisseur que le serveur. Tout stockage compatible S3 convient : Backblaze B2 offre les 10 premiers Go. Créer un espace privé (« bucket ») et une clé qui n'ouvre que lui.
2. **Un compte [Sentry](https://sentry.io)**, avec un projet Django. Sentry donne une adresse, le DSN.
3. **Une phrase secrète**, par exemple avec `openssl rand -base64 32`.

Puis remplir `.env` sur le serveur :

```sh
SAUVEGARDE_DEPOT=s3:https://s3.eu-central-003.backblazeb2.com/nom-du-bucket
SAUVEGARDE_CLE=...
SAUVEGARDE_CLE_SECRETE=...
SAUVEGARDE_PHRASE=...
SENTRY_DSN=https://...@....ingest.sentry.io/...
# Évite de répéter « -f compose.yaml -f compose.prod.yaml » dans les commandes ci-dessous.
COMPOSE_FILE=compose.yaml:compose.prod.yaml
```

> **Garder la phrase secrète, les clés et l'adresse du stockage ailleurs que sur le serveur**, par exemple sur papier et dans un gestionnaire de mots de passe. Sans la phrase, personne ne peut relire les sauvegardes.

Sans ces valeurs, la version de production refuse de démarrer.

Dans Sentry, ajouter aussi une surveillance « Uptime » de `https://<domaine>/api/sante` : elle prévient quand le site ne répond plus. Celle des sauvegardes se crée toute seule, à la première.

## Voir et lancer une sauvegarde

```sh
docker compose logs sauvegarde                      # « Sauvegarde faite et relue : ... »
docker compose exec sauvegarde restic snapshots     # la liste
docker compose exec sauvegarde sauvegarder          # une de plus, tout de suite
```

On garde toutes celles des 3 derniers jours, puis une par jour pendant 14 jours, une par semaine pendant 8 semaines et une par mois pendant 12 mois.

## Restaurer

**Le serveur marche, mais les données sont abîmées** :

```sh
docker compose stop backend worker
docker compose exec sauvegarde restaurer            # ou : restaurer <identifiant de la liste>
docker compose up -d
```

La base actuelle est renommée (`askiaprint_avant_...`), pas effacée.

**Le serveur est perdu** : sur un serveur neuf, reprendre le dépôt et le même `.env`, puis :

```sh
docker compose build
docker compose run --rm sauvegarde restaurer
docker compose up -d
```

Restaurer **avant** de créer une imprimerie : une base vide n'est jamais sauvegardée, mais une imprimerie neuve le serait.

Ce qui a été enregistré après la dernière sauvegarde est perdu, soit une journée au plus. Les saisies pas encore envoyées par les téléphones arrivent normalement.

`sauvegarde/essayer.sh` joue ce scénario en entier avec une base à part. GitHub le relance à chaque pull request.

## Les erreurs

| Où | Ce qui est signalé |
| --- | --- |
| Serveur | les pannes, les opérations et les tâches en arrière-plan qui échouent |
| Téléphones et ordinateurs | les erreurs imprévues, gardées hors ligne puis envoyées au retour du réseau |
| Sauvegarde | un échec, ou aucune nouvelle une heure après l'heure prévue |

Un refus normal (« Votre rôle ne permet pas cette action ») et une coupure de réseau ne sont pas des erreurs.

**Sentry ne reçoit pas les saisies** : ni contenu des requêtes, ni variables, ni valeurs des requêtes SQL, ni nom de la personne. Il reçoit le message d'erreur, l'endroit du code, l'écran et le modèle du navigateur. Ne jamais écrire de donnée d'un client dans le message d'une exception. Règles dans `backend/noyau/suivi/services.py`.

## Pas encore là

- Moins d'une journée de pertes possibles : il faudrait l'archivage continu de PostgreSQL.
- Une protection contre un pirate qui prendrait le serveur : il y trouverait la clé du stockage et pourrait effacer les sauvegardes. Le verrouillage du bucket (« Object Lock ») y répondra.
