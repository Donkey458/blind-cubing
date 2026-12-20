#!/bin/sh
# Nächtliche Sicherung der Datenbank (Konten + synchronisierte Daten). Läuft per cron auf dem Server:
#   30 3 * * * $HOME/blind-cubing/server/backup.sh >> $HOME/blind-cubing-backup.log 2>&1
# Die Datenbank wird im laufenden Container per "VACUUM INTO" konsistent kopiert (auch bei offenem WAL),
# dann gepackt nach ~/blind-cubing-backups/. Behalten werden die letzten 14 Sicherungen.
# Eine Kopie außerhalb des Servers holt sich der PC des Nutzers (geplante Aufgabe, nicht im Repo).
set -u
DIR="$HOME/blind-cubing-backups"
KEEP=14
mkdir -p "$DIR" && chmod 700 "$DIR"
stamp=$(date +%Y-%m-%d_%H%M)
tmp="/data/backup-$stamp.sqlite"
sudo -n docker exec cube-api node -e "
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync('/data/blind-cubing.sqlite');
  db.exec(\"VACUUM INTO '$tmp'\");
  const n = new DatabaseSync('$tmp').prepare('PRAGMA integrity_check').get();
  if(Object.values(n)[0] !== 'ok') { console.error('integrity_check:', n); process.exit(1); }
" || { echo "$(date -Is) Sicherung fehlgeschlagen"; exit 1; }
sudo -n docker cp "cube-api:$tmp" "$DIR/blind-cubing-$stamp.sqlite" && sudo -n docker exec cube-api rm -f "$tmp"
sudo -n chown "$(id -u):$(id -g)" "$DIR/blind-cubing-$stamp.sqlite"
gzip -9 "$DIR/blind-cubing-$stamp.sqlite" && chmod 600 "$DIR/blind-cubing-$stamp.sqlite.gz"
ls -1t "$DIR"/blind-cubing-*.sqlite.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "$(date -Is) gesichert: blind-cubing-$stamp.sqlite.gz ($(du -h "$DIR/blind-cubing-$stamp.sqlite.gz" | cut -f1))"
