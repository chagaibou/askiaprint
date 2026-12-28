#!/usr/bin/env bash
# Essai complet : sauvegarder, changer la base, restaurer, puis réutiliser l'application.
# Il utilise un projet Docker à part, effacé à la fin : la vraie base n'est pas touchée.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=askiaprint-essai COMPOSE_FILE=compose.yaml:compose.prod.yaml
export SECRET_KEY=essai MOT_DE_PASSE_BASE=essai MOT_DE_PASSE_APP=essai DOMAINE=essai.example
# Le dépôt reste dans le conteneur, et personne n'écoute à cette adresse Sentry.
export SAUVEGARDE_DEPOT="${SAUVEGARDE_DEPOT:-/tmp/depot}" SAUVEGARDE_PHRASE=essai
export SENTRY_DSN="${SENTRY_DSN:-http://cle@localhost:9/1}"

creer() {
  docker compose exec -T -e MOT_DE_PASSE=encre-cyan-42 backend \
    python manage.py creer_imprimerie "$1" --identifiant "$1" --proprietaire Essai
}
imprimeries() {
  docker compose exec -T sauvegarde psql -XAtc "SELECT string_agg(nom, ',' ORDER BY nom) FROM organisations_organisation"
}
verifier() {
  [ "$(imprimeries)" = "$1" ] || { echo "Attendu : $1. Trouvé : $(imprimeries)"; exit 1; }
}

trap 'docker compose down --volumes' EXIT
docker compose up -d --wait backend worker sauvegarde
creer avant
docker compose exec -T sauvegarde sauvegarder
creer perdue
verifier avant,perdue

if docker compose exec -T sauvegarde restaurer; then
  echo "La restauration devait refuser : l'application tourne encore."
  exit 1
fi
docker compose stop backend worker
docker compose exec -T sauvegarde restaurer
docker compose up -d --wait backend worker
verifier avant
# L'application a retrouvé ses droits d'écriture.
creer reprise
verifier avant,reprise
echo "Sauvegarde et restauration : tout va bien."
