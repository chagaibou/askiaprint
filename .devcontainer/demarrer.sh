#!/usr/bin/env bash
# Démarre AskiaPrint avec une imprimerie de test. Peut être relancé sans risque.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_FILE="${COMPOSE_FILE:-compose.yaml:compose.ci.yaml}"

[ -f .env ] || cp .env.example .env

echo "Démarrage d'AskiaPrint (quelques minutes la première fois)..."
docker compose up -d --build --wait frontend worker

# Au deuxième démarrage, le compte existe déjà : ce n'est pas une erreur.
if ! sortie=$(docker compose exec -T -e MOT_DE_PASSE=encre-cyan-42 backend \
  python manage.py creer_imprimerie "Imprimerie de test" --identifiant demo --proprietaire Demo 2>&1); then
  grep -q "déjà utilisé" <<<"$sortie" || { echo "$sortie"; exit 1; }
fi

adresse="http://localhost:3000"
if [ -n "${CODESPACE_NAME:-}" ]; then
  adresse="https://$CODESPACE_NAME-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
fi
cat <<FIN

  AskiaPrint est prêt : $adresse
  Identifiant : demo
  Mot de passe : encre-cyan-42

FIN
