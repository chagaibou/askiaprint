# AskiaPrint

Logiciel de gestion d'imprimerie : ventes, caisse et stock, même sans connexion internet.

Ce dépôt contient le **socle de la V1** : le noyau commun, les modules Clients, Catalogue, Ventes, Dépenses, Caisse, Stock et Tableau de bord, et de quoi lancer le tout sur un ordinateur ou un serveur.

- [Comprendre le socle](docs/comprendre-le-socle.md) : noyau, modules et événements, expliqués avec des exemples d'imprimerie
- [La vente au comptoir](docs/vente-au-comptoir.md) : ce que fait l'écran, qui peut quoi, et ce que la caisse et le stock reçoivent
- [La caisse](docs/caisse.md) : ouvrir, clôturer, et comment l'écart est calculé
- [Les dépenses](docs/depenses.md) : noter un achat ou de l'argent remis au propriétaire
- [Le stock](docs/stock.md) : acheter, compter, et voir ce qui manque
- [Le tableau de bord](docs/tableau-de-bord.md) : ce que voit le propriétaire, et comment lire les chiffres
- [Sauvegardes et suivi des erreurs](docs/sauvegardes.md) : préparer, restaurer, être prévenu
- [Ajouter un module](docs/ajouter-un-module.md) : la marche à suivre

## Essayer AskiaPrint sans rien installer

[Ouvrir dans GitHub Codespaces](https://codespaces.new/chagaibou/askiaprint), puis « Create codespace ». Au bout de quelques minutes, le terminal affiche l'adresse et le compte de test. Le mode hors ligne y fonctionne.

GitHub offre un nombre d'heures par mois. Arrêter le codespace après l'essai sur <https://github.com/codespaces> ; les données restent jusqu'à sa suppression.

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

Une imprimerie créée avant l'arrivée d'un module doit l'allumer. Allumer Caisse allume aussi Ventes et Catalogue, et reprend les ventes déjà faites :

```sh
docker compose exec backend python manage.py activer_module caisse --organisation <identifiant>
docker compose exec backend python manage.py activer_module depenses --organisation <identifiant>
docker compose exec backend python manage.py activer_module stock --organisation <identifiant>
docker compose exec backend python manage.py activer_module tableau --organisation <identifiant>
```

## Vérifier le code

| Quoi | Commande |
| --- | --- |
| Tests du serveur | `docker compose run --rm migration pytest` |
| Règles entre modules | `docker compose run --rm migration lint-imports` |
| Tests de l'application | `docker compose exec frontend npm test` |
| Sauvegarde et restauration | `sauvegarde/essayer.sh` |
| Style et types | `docker compose exec frontend sh -c "npm run lint && npm run types"` |

GitHub relance tout cela à chaque pull request, plus un test de bout en bout qui coupe le réseau, saisit un client et des ventes, et vérifie que tout arrive au serveur.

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

Caddy obtient le certificat HTTPS tout seul. La base est sauvegardée chaque nuit hors du serveur, et les pannes sont signalées par e-mail : [préparer les deux](docs/sauvegardes.md) avant le premier démarrage. **Avant d'y mettre les données d'une vraie imprimerie**, faire un essai de restauration sur ce serveur.

## Organisation du dépôt

```
backend/
  noyau/       organisations, identité, audit, événements, synchronisation, numérotation, suivi des erreurs
  modules/     un dossier par module métier (caisse, catalogue, clients, depenses, stock, tableau, ventes)
frontend/
  noyau/       session, base locale, file d'envoi, écrans communs, composants
  modules/     les écrans de chaque module
sauvegarde/    copie chiffrée de la base chaque nuit, et sa restauration
```
