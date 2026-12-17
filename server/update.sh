#!/bin/sh
# Holt neue Versionen von GitHub. Läuft per cron alle 5 Minuten auf dem Server:
#   */5 * * * * $HOME/blind-cubing/server/update.sh >> $HOME/blind-cubing-update.log 2>&1
# Website-Änderungen (public/) sind danach sofort live, weil der Ordner in den Container eingebunden ist.
# Nur bei Änderungen am Server-Programm wird der Container neu gebaut.
cd "$(dirname "$0")/.." || exit 1
old=$(git rev-parse HEAD) || exit 1
git fetch -q origin main || { echo "$(date -Is) fetch fehlgeschlagen"; exit 1; }
new=$(git rev-parse origin/main)
[ "$old" = "$new" ] && exit 0
git merge -q --ff-only origin/main || { echo "$(date -Is) kein fast-forward möglich – bitte von Hand prüfen"; exit 1; }
echo "$(date -Is) aktualisiert ${old%"${old#???????}"} -> ${new%"${new#???????}"}: $(git log -1 --format=%s)"
if git diff --name-only "$old" "$new" | grep -qE '^server/(server\.js|Dockerfile|compose\.yaml)$'; then
  echo "$(date -Is) Server-Programm geändert: Container wird neu gebaut"
  cd server && sudo -n docker compose up -d --build 2>&1 | tail -2
fi
