#!/usr/bin/env bash
# Restauration d'une sauvegarde faite par scripts/sauvegarde.sh. DESTRUCTIF : la base et le dossier des médias visés sont REMPLACÉS.
#
#   CONFIRMER=oui scripts/restauration.sh <fichier compose> <cadence-<date>.dump> <medias-<date>.tar.gz> <dossier des médias>
#
# À essayer d'abord sur la base de DEV (docker-compose.dev.yml, ./data) : c'est le test de la sauvegarde.
# Le worker et le web doivent être arrêtés. Après la restauration, les comptages sont affichés : les comparer au fichier
# comptages-<date>.txt de la sauvegarde. Les migrations plus récentes que la sauvegarde se rejouent ensuite avec `npm run db:migrate`.
set -euo pipefail

if [ $# -ne 4 ]; then
  echo "Usage : CONFIRMER=oui $0 <fichier compose> <dump> <archive des médias> <dossier des médias>" >&2
  exit 1
fi
if [ "${CONFIRMER:-}" != "oui" ]; then
  echo "Restauration destructive : relance avec CONFIRMER=oui pour remplacer la base et les médias." >&2
  exit 1
fi
COMPOSE="$1"
DUMP="$2"
ARCHIVE="$3"
MEDIAS="$4"
UTILISATEUR="${POSTGRES_USER:-cadence}"
BASE="${POSTGRES_DB:-cadence}"

for f in "$COMPOSE" "$DUMP" "$ARCHIVE"; do [ -f "$f" ] || { echo "Introuvable : $f" >&2; exit 1; }; done

echo "Base : remplacement par $DUMP"
docker compose -f "$COMPOSE" exec -T postgres psql -U "$UTILISATEUR" -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS \"$BASE\" WITH (FORCE)" -c "CREATE DATABASE \"$BASE\""
docker compose -f "$COMPOSE" exec -T postgres pg_restore -U "$UTILISATEUR" -d "$BASE" --no-owner < "$DUMP"

echo "Médias : remplacement de $MEDIAS par $ARCHIVE"
mkdir -p "$MEDIAS"
find "$MEDIAS" -mindepth 1 -delete
tar -C "$MEDIAS" -xzf "$ARCHIVE"

echo "Comptages après restauration (à comparer à comptages-<date>.txt) :"
docker compose -f "$COMPOSE" exec -T postgres psql -U "$UTILISATEUR" -d "$BASE" -At -c "
  select 'projects', count(*) from projects union all
  select 'plans', count(*) from plans union all
  select 'assets', count(*) from assets union all
  select 'jobs', count(*) from jobs union all
  select 'asset_generations', count(*) from asset_generations union all
  select 'montage_entrees', count(*) from montage_entrees
  order by 1"
