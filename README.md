# AskiaPrint

Logiciel de gestion d'imprimerie : ventes, caisse et stock, même sans connexion internet.

Ce dépôt contient le **socle de la V1** : le noyau commun, un premier module (Clients) branché de bout en bout, et de quoi lancer le tout sur un ordinateur ou un serveur. Les ventes, la caisse et le stock viendront s'y brancher.

- [Comprendre le socle](docs/comprendre-le-socle.md) : noyau, modules et événements, expliqués avec des exemples d'imprimerie
- [Ajouter un module](docs/ajouter-un-module.md) : la marche à suivre

## Lancer AskiaPrint sur son ordinateur

Il faut seulement [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```sh
cp .env.example .env
docker compose up -d --build
docker compose exec backend python manage.py creer_imprimerie "AskiaTech" --identifiant 76000000 --proprietaire "Mon nom"
```

La dernière commande demande un mot de passe, puis crée l'imprimerie et le compte du propriétaire. Ouvrir ensuite <http://localhost:3000>.

Le mode hors ligne n'est actif que dans la version de production, pas pendant le développement.

Ajouter un employé (rôles : `proprietaire`, `gerant`, `operateur`) :

```sh
docker compose exec backend python manage.py creer_utilisateur "Awa" --organisation <identifiant affiché à la création> --identifiant 66000000 --role gerant
```

## Vérifier le code

| Quoi | Commande |
| --- | --- |
| Tests du serveur | `docker compose run --rm migration pytest` |
| Règles entre modules | `docker compose run --rm migration lint-imports` |
| Tests de l'application | `docker compose exec frontend npm test` |
| Style et types | `docker compose exec frontend sh -c "npm run lint && npm run types"` |

GitHub relance tout cela à chaque pull request, plus un test de bout en bout qui coupe le réseau, saisit un client et vérifie qu'il arrive au serveur.

Après un changement de l'API, mettre à jour sa description puis le client TypeScript :

```sh
docker compose run --rm migration python manage.py spectacular --file openapi.yaml
cd frontend && npm run api
```

## Mettre en production

Sur un serveur avec Docker, dont le nom de domaine pointe vers lui :

```sh
cp .env.example .env   # puis changer toutes les valeurs, DOMAINE compris
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

Caddy obtient le certificat HTTPS tout seul. **Avant d'y mettre les données d'une vraie imprimerie**, il reste à ajouter la sauvegarde chiffrée de chaque nuit et le suivi des erreurs.

## Organisation du dépôt

```
backend/
  noyau/       organisations, identité, audit, événements, synchronisation
  modules/     un dossier par module métier (clients)
frontend/
  noyau/       session, base locale, file d'envoi, écrans communs, composants
  modules/     les écrans de chaque module (clients)
```
