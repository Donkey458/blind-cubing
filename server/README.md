# Server (Konten und Sync)

`server.js` liefert die Website aus `../public` aus und stellt unter `/api` Konten und den Abgleich bereit.
Keine npm-Pakete: Node 24 mit `node:sqlite`. Daten liegen in einer SQLite-Datei im Docker-Volume `cube-data`.

Lokal testen (http, darum ohne Secure-Cookie):

```
COOKIE_SECURE=0 PORT=5180 node server/server.js
```

Auf dem Oracle-Server (neben friend republic, Caddy dort leitet `blind-cubing.duckdns.org` an `cube-api:3000`):

```
cd ~/blind-cubing && git pull && cd server && sudo docker compose up -d --build
```

Website-Änderungen brauchen nur `git pull` (der Ordner ist eingebunden). Änderungen an `server.js` brauchen `up -d --build`.
Sicherung der Daten: `sudo docker run --rm -v server_cube-data:/d -v ~/backup:/b alpine cp /d/blind-cubing.sqlite /b/`
