# Server (Konten und Sync)

`server.js` liefert die Website aus `../public` aus und stellt unter `/api` Konten und den Abgleich bereit.
Keine npm-Pakete: Node 24 mit `node:sqlite`. Daten liegen in einer SQLite-Datei im Docker-Volume `cube-data`.

Lokal testen (http, darum ohne Secure-Cookie):

```
COOKIE_SECURE=0 PORT=5180 node server/server.js
```

Auf dem Server (ein Caddy davor leitet `blind-cubing.duckdns.org` an `cube-api:3000`):

```
cd ~/blind-cubing && git pull && cd server && sudo docker compose up -d --build
```

Updates kommen automatisch: `update.sh` läuft per cron alle 5 Minuten, holt neue Versionen von GitHub und baut den
Container nur neu, wenn sich das Server-Programm geändert hat. Protokoll: `~/blind-cubing-update.log`.
Sicherung der Daten: `sudo docker run --rm -v server_cube-data:/d -v ~/backup:/b alpine cp /d/blind-cubing.sqlite /b/`
