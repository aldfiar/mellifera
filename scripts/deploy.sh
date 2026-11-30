#!/usr/bin/env bash
# Deploy a mellifera source tree to the alatoic host.
#
#   MELLIFERA_REPO=<source-tree> scripts/deploy.sh [host]
#
# Bare invocation deploys the checkout that owns this script. The recipe is
# the standing one: rsync the tree to the server mirror (~/mellifera-src),
# docker build mellifera:local there, recreate the container from the
# standalone compose at /mnt/onlas/mellifera-data, then gate on health.
#
# Laws this script encodes (do not weaken):
# - The rsync TARGET is the mirror only. Nothing under /mnt/onlas is ever
#   written or deleted by this script (the 2026-11-28 coturn incident: an
#   rsync --delete ate the server-side compose). The data dir is excluded
#   from the mirror sync for the same reason.
# - The TV APK drop slot (android/apk/) is gitignored. Deploying a tree
#   whose slot is empty regresses /apk to a 404 even though the slot holds
#   an APK in the sibling main checkout — so when the deploying tree's slot
#   is empty, the script carries the sibling's newest APK over and says so
#   loudly. Pass APK_SOURCE=<file> to override.
# - healthz must return 200 within the wait window or the deploy FAILS (the
#   old container is already replaced at that point — rollback is manual:
#   docker tag the previous image and compose up again).
set -euo pipefail

HOST="${1:-alatoic}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="${MELLIFERA_REPO:-$(cd "$SCRIPT_DIR/.." && pwd)}"
MIRROR="~/mellifera-src"
COMPOSE="/mnt/onlas/mellifera-data/docker-compose.yml"
ENV_FILE="~/.env"
IMAGE="mellifera:local"
HEALTH_URL="http://127.0.0.1:29527/healthz"
HEALTH_WAIT="${HEALTH_WAIT:-120}"

say() { printf '\n== %s\n' "$*"; }
die() { printf 'deploy: FAIL - %s\n' "$*" >&2; exit 1; }

[ -d "$REPO/internal/api" ] || die "MELLIFERA_REPO does not look like a mellifera tree: $REPO"

say "source tree: $REPO"
if [ -n "$(git -C "$REPO" status --porcelain 2>/dev/null | head -1)" ]; then
  echo "NOTE: tree carries uncommitted changes — deploying working-tree state"
fi

# --- APK drop-slot carry -----------------------------------------------------
say "TV APK drop slot"
mkdir -p "$REPO/android/apk"
apk_count=$(find "$REPO/android/apk" -maxdepth 1 -name '*.apk' | wc -l | tr -d ' ')
if [ "${APK_SOURCE:-}" != "" ]; then
  [ -f "$APK_SOURCE" ] || die "APK_SOURCE is not a file: $APK_SOURCE"
  cp "$APK_SOURCE" "$REPO/android/apk/"
  echo "carried APK_SOURCE into the slot: $(basename "$APK_SOURCE")"
elif [ "$apk_count" -eq 0 ]; then
  main_tree="${REPO%%.worktrees/*}"
  if [ "$main_tree" != "$REPO" ] && compgen -G "$main_tree/android/apk/*.apk" >/dev/null; then
    newest=$(ls -t "$main_tree"/android/apk/*.apk | head -1)
    cp "$newest" "$REPO/android/apk/"
    echo "slot was EMPTY — carried $(basename "$newest") from the sibling main checkout"
    echo "(otherwise /apk would regress to 404 after this deploy)"
  else
    echo "WARNING: slot empty and no sibling APK found — /apk will 404 after deploy"
  fi
else
  echo "slot holds $apk_count APK(s) — carried as-is"
fi

# --- rsync the tree to the server mirror --------------------------------------
say "rsync $REPO -> $HOST:$MIRROR"
rsync -az --delete \
  --exclude '.git' --exclude '.tmp' --exclude 'data' \
  --exclude 'web/node_modules' \
  --exclude 'android/.gradle' --exclude 'android/build' --exclude 'android/app/build' \
  --exclude 'android/keystore.properties' --exclude '*.jks' --exclude 'android/local.properties' \
  --exclude '.claude' \
  "$REPO/" "$HOST:$MIRROR/"

# --- build on-server -----------------------------------------------------------
say "docker build $IMAGE on $HOST"
ssh "$HOST" "cd $MIRROR && docker build -t $IMAGE . 2>&1 | tail -3"

# --- recreate the container ----------------------------------------------------
say "compose recreate"
ssh "$HOST" "docker compose --env-file $ENV_FILE -f $COMPOSE up -d 2>&1 | tail -2"

# --- health gate ----------------------------------------------------------------
say "health gate (waiting up to ${HEALTH_WAIT}s — boot re-persists the catalog)"
deadline=$(( $(date +%s) + HEALTH_WAIT ))
code="000"
while [ "$(date +%s)" -lt "$deadline" ]; do
  code=$(ssh "$HOST" "curl -s -o /dev/null -w '%{http_code}' $HEALTH_URL" || true)
  [ "$code" = "200" ] && break
  sleep 5
done
[ "$code" = "200" ] || die "healthz never returned 200 within ${HEALTH_WAIT}s (last: $code)"
echo "healthz 200"

# --- deploy proofs ---------------------------------------------------------------
say "post-deploy proofs"
ssh "$HOST" "
  apk_loc=\$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' http://127.0.0.1:29527/apk)
  echo \"/apk: \$apk_loc\"
  if [ -n \"\$(find $MIRROR/android/apk -maxdepth 1 -name '*.apk' 2>/dev/null | head -1)\" ]; then
    curl -sL http://127.0.0.1:29527/apk -o /tmp/deploy-apk-check
    echo \"apk bytes served: \$(wc -c < /tmp/deploy-apk-check | tr -d ' ') (slot file: \$(wc -c < $MIRROR/android/apk/*.apk | tr -d ' '))\"
    rm -f /tmp/deploy-apk-check
  fi
  bundle=\$(curl -s http://127.0.0.1:29527/ | grep -o 'index-[A-Za-z0-9]*\\.js' | head -1)
  echo \"served bundle: \$bundle\"
  docker ps --filter name=mellifera --format 'container: {{.Image}} {{.Status}}'
"
say "deploy OK — $REPO is live on $HOST"
echo "reminder: module-config changes (e.g. a filter_fields activation) are a separate"
echo "operator step — the running registry loads module rows at boot."
