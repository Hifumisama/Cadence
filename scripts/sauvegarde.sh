#!/usr/bin/env bash
# Sauvegarde cohérente de Cadence : base PostgreSQL + médias, du MÊME instant (les chemins des médias dépendent des ids de la base).
#
#   scripts/sauvegarde.sh <fichier compose> <dossier des médias> <dossier de destination>
#
# Exemples :
#   dev  : scripts/sauvegarde.sh docker-compose.dev.yml ./data ../sauvegardes-cadence
#   prod : scripts/sauvegarde.sh docker-compose.prod.yml /mnt/nas/cadence /mnt/sauvegardes/cadence   (sur le mini PC)
#
# Le worker est arrêté pendant la copie s'il tourne dans ce compose (prod), puis relancé : aucune tâche n'écrit pendant ce temps.
# En dev, arrête toi-même `npm run dev:all` avant. Variables lues : POSTGRES_USER, POSTGRES_DB (défaut : cadence), comme les compose.
# Produit : cadence-<date>.dump (pg_dump, format custom), medias-<date>.tar.gz, comptages-<date>.txt (à comparer après une restauration).
# Les latents de la machine ComfyUI ne sont PAS sauvegardés ici (jetables : un aperçu sans latent se régénère avant l'upscale).
set -euo pipefail

if [ $# -ne 3 ]; then
  echo "Usage : $0 <fichier compose> <dossier des médias> <dossier de destination>" >&2
  exit 1
fi
COMPOSE="$1"
MEDIAS="$2"
DEST="$3"
UTILISATEUR="${POSTGRES_USER:-cadence}"
BASE="${POSTGRES_DB:-cadence}"
DATE="$(date +%Y%m%d-%H%M%S)"

[ -f "$COMPOSE" ] || { echo "Fichier compose introuvable : $COMPOSE" >&2; exit 1; }
[ -d "$MEDIAS" ] || { echo "Dossier des médias introuvable : $MEDIAS" >&2; exit 1; }
mkdir -p "$DEST"

WORKER_ARRETE=0
if docker compose -f "$COMPOSE" ps --services --status running 2>/dev/null | grep -qx worker; then
  echo "Arrêt du worker pendant la sauvegarde…"
  docker compose -f "$COMPOSE" stop worker
  WORKER_ARRETE=1
fi
relancer() {
  if [ "$WORKER_ARRETE" = 1 ]; then
    echo "Relance du worker…"
    docker compose -f "$COMPOSE" start worker
  fi
}
trap relancer EXIT

echo "Base → $DEST/cadence-$DATE.dump"
docker compose -f "$COMPOSE" exec -T postgres pg_dump -U "$UTILISATEUR" -d "$BASE" -Fc > "$DEST/cadence-$DATE.dump"

echo "Comptages → $DEST/comptages-$DATE.txt"
docker compose -f "$COMPOSE" exec -T postgres psql -U "$UTILISATEUR" -d "$BASE" -At -c "
  select 'projects', count(*) from projects union all
  select 'plans', count(*) from plans union all
  select 'assets', count(*) from assets union all
  select 'jobs', count(*) from jobs union all
  select 'asset_generations', count(*) from asset_generations union all
  select 'montage_entrees', count(*) from montage_entrees
  order by 1" > "$DEST/comptages-$DATE.txt"

echo "Médias → $DEST/medias-$DATE.tar.gz"
tar -C "$MEDIAS" -czf "$DEST/medias-$DATE.tar.gz" .

echo "Sauvegarde terminée :"
ls -lh "$DEST"/*"$DATE"*
cat "$DEST/comptages-$DATE.txt"
