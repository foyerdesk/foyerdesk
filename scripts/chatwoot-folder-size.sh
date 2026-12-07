#!/bin/sh
# Keeps watch on the size of the Chatwoot folder (files, database, cache), not the whole disk. Run it daily on the machine that holds the folder (cron).
#   chatwoot-folder-size.sh <folder> <budget-GB> <file-with-heartbeat-url> [warn-percent=80] [--dry]
# Under the warning level it pings the monitor's heartbeat address; at or over it, it does not ping, so the monitor raises the alarm when a day passes
# without a ping. A script that stopped running raises the same alarm, which is the point. The address is a secret: keep it in the file, not in this script.
set -eu
DIR=${1:?folder}; BUDGET_GB=${2:?budget in GB}; URLFILE=${3:?file with the heartbeat url}; WARN=${4:-80}; DRY=${5:-}
case "$BUDGET_GB$WARN" in *[!0-9]*) echo "budget and warning level must be whole numbers" >&2; exit 2;; esac
[ "$BUDGET_GB" -ge 1 ] || { echo "budget must be at least 1 GB" >&2; exit 2; }
[ -d "$DIR" ] || { echo "no such folder: $DIR" >&2; exit 2; }
# du may not be able to read every sub folder (the database belongs to another user): run it as the user that owns the folder, or with sudo.
USED_KB=$(du -sk "$DIR" 2>/dev/null | cut -f1)
BUDGET_KB=$((BUDGET_GB * 1024 * 1024))
PCT=$((USED_KB * 100 / BUDGET_KB))
printf '%s used %s MB of %s GB (%s%%), warning at %s%%\n' "$DIR" "$((USED_KB / 1024))" "$BUDGET_GB" "$PCT" "$WARN"
for sub in storage postgres redis; do [ -d "$DIR/$sub" ] && printf '  %s: %s MB\n' "$sub" "$(($(du -sk "$DIR/$sub" 2>/dev/null | cut -f1) / 1024))"; done
if [ "$PCT" -ge "$WARN" ]; then echo "OVER the warning level: no ping sent" >&2; exit 1; fi
if [ "$DRY" = "--dry" ]; then echo "dry run: would ping"; exit 0; fi
curl -fsS --max-time 20 "$(cat "$URLFILE")" >/dev/null && echo "pinged"
