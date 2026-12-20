# Blind-Cubing Tools

Web-App zum Trainieren beim 3x3-Zauberwürfel: Timer, Blind-Lösen (3BLD) und CFOP-Algorithmen.
Die Oberfläche ist zweisprachig: Deutsch ist der Quelltext, Englisch kommt aus `js/lang-en.js` (siehe „Sprache“ unten).
Code und Kommentare dürfen Englisch oder Deutsch sein.

## Aufbau

Statische App ohne Build-Schritt. Nur klassische `<script>`-Dateien (keine ES-Module, kein `fetch`),
damit alles auch über `file://` läuft (Desktop-Verknüpfung).

**Ordner:** Alles, was ins Web gehört, liegt in `public/` (genau dieser Ordner wird gehostet). Außerhalb liegen
nur Entwicklung und Doku: `tools/` (Node-Skripte), `app-icon.ico` (Desktop-Verknüpfung), `netlify.toml`,
`.github/workflows/pages.yml` (GitHub Pages), `README.md`, `CLAUDE.md`/`AGENTS.md` (gleicher Inhalt, beide pflegen).
Dateipfade unten sind relativ zu `public/`. Neue Web-Dateien nur in `public/` anlegen; `node tools/check-site.js` prüft das.

- `index.html`: Markup aller Tabs. Navigation unten (Handy) bzw. oben (ab 760 px).
  Tabs/Sections: `#timer`→`#pTi`, `#cycle`→`#pC`, `#trainer`→`#pT`, `#setups`→`#pSu`, `#algs`→`#pA`,
  `#saved`→`#pSv`, `#guide`→`#pG`, `#scramble`→`#pS`, `#profile`→`#pP`. Auf dem Handy ist die untere Leiste waagerecht scrollbar.
- `js/quiz.js`: **Tracing-Training** (Tab „Tracing“, hieß früher „Zyklus-Quiz“; Tab-ID `cycle` und Key bleiben). Eigener CSS-3D-Würfel (nutzt die globalen Klassen `.cube/.face/.st`), Schritt-für-Schritt-
  Verfolgung wie `Cube.trace`, aber mit freier Wahl beim Zyklus-Bruch. Zustände: `trace` → `bufclosed` (Buffer erreicht,
  kein Buchstabe) → `choose` (Bruch oder Fertig) → `break` (endet mit dem Buchstaben, der wieder den Bruch-Stein trifft).
  In `bufclosed` darf direkt ein Bruch-Buchstabe getippt werden (wie im YouTube-Tutorial „Beginner Rubik's Cube Blindfolded Tutorial Part 2“, aus dem die Übungs-Scrambles stammen);
  „Buffer erreicht“ ist optional. Der Buffer-Buchstabe bleibt dort ein Fehler.
  Hilfen: `onTip()` in 3 Stufen je Schritt (hinschauen → Farben + Ziel markiert → Buchstabe; bei Brüchen offene Steine
  und Vorschlag), `reason(i)` erklärt jeden Schritt aus den Farben („Warum?“, abschaltbar über `O.explain`).
  Aktionen laufen über `guarded(...)`, das Tipps beim Wechsel zum nächsten Schritt zurücksetzt.
  Steinart `O.type`: `e`, `c` oder `both`. Bei `both` läuft eine Runde in zwei Teilen: erst Kanten, nach „Fertig“ ruft `onDone`
  `setup(scr, 'c', carry)` auf (Zeit, Fehler, Tipps und das Kanten-Memo in `Q.prev` werden übernommen); Statistik in `O.st.b`.
  Dabei wird der Zustand jeder Kante in `Q.prevEz` (Platz -> done/ok/buf) gemerkt; `renderEasy` markiert die Kanten damit in Teil 2
  immer (auch ohne Easy), bis die Runde fertig ist. Der Fertig-Knopf heißt in Teil 1 „Kanten fertig → Ecken“.
  Kamera: `viewPiece(i)` schaut schräg auf den ganzen Stein (Richtung = Würfelchen-Position `LOC.p` + 0,4 × Normale
  des markierten Stickers), damit alle 2 bzw. 3 Farben sichtbar sind. `viewFace` nur für die Seiten-Knöpfe.
  „Perfekte“ Runde = ohne Fehler, ohne Tipp und ohne Easy-Modus. Statistik je Steinart in `O.st[t]`
  (`n`, `clean`, `best` = schnellste perfekte Runde in ms, `times` = letzte 50 perfekte Zeiten, `last`); Anzeige in `.cq-stats`.
  Memo-Einträge `Q.written[k]`: `{i, brk, end, err}` – `brk` = Anfang eines Zyklus-Bruchs, `end` = Buchstabe, der ihn schließt
  (kann ein anderer Sticker desselben Steins sein). `cyclesHTML()` zeigt darunter die Zyklen zeilenweise mit Hinweis
  zum Ende („→ Buffer“, „zurück bei D“, „G und X = derselbe Stein, am Platz gekippt“).
  Easy-Modus (`O.easy`, Knopf `#cqEasy`): `renderEasy()` setzt `data-ez` an jedem Sticker der gewählten Steinart
  (`buf`, `ok` = von Anfang an gelöst `Q.solved`, `brk` = laufender Bruch-Stein, `done` = schon in einem Zyklus,
  offen = kein Attribut) und füllt die Legende `#cqEasyLeg` mit Zählern. Erledigte Steine werden abgedunkelt,
  nicht in einer Würfelfarbe getönt (Verwechslungsgefahr). Der Stein am aktuellen Platz (`Q.pos`, außer in `choose`)
  bleibt unmarkiert, damit seine Farben lesbar sind; markiert wird er erst beim nächsten Schritt.
  „Spicken“ zeigt einen Spickzettel (`#cqSheet`: Schema am gelösten Würfel), keine Buchstaben auf dem gemischten Würfel.
  Lösungs-Assistent (`#solDlg`, Knopf `[data-solve]` nach einer Runde): `solvePlan()` baut aus dem eigenen Memo die Schritte
  (Haltung wird still mit ins Scramble genommen, je Kante Setup + T-Perm + zurück, Parität, je Ecke Setup + Y-Perm + zurück; nicht verfolgte Steinart
  aus `Cube.memo`) und prüft am Modell, dass der Würfel gelöst ist. Nur mit Buffer `op`. Eigener CubePlayer, `setup` = Scramble + vorige Schritte.
  Test-Zugang `window.__quiz` (`setup`, `onLetter`, `onBuffer`, `onDone`, `state`, `openSolver`, `solve`, `solGo`). Gespeicherte Scrambles kommen über
  `App.savedScrambles()`; `saved.js` feuert `savedchange` bei jeder Änderung.
- `js/setups.js`: **Setup-Training** (Tab „Setups“): Start/Leertaste zeigt einen Buchstaben (Kante oder Ecke, Sticker im Netz
  hervorgehoben), am echten Würfel auf den Tauschplatz (Kanten UL, Ecken RDF, Setups aus `OP_DATA`) und zurück, Leertaste = Zeit
  speichern und nächster. Langsame Buchstaben kommen öfter. Esc = Stopp, Rücktaste = letzte Zeit verwerfen. Diagramme: Ø je Buchstabe
  (je Steinart) und Verlauf mit Ø 12. Speicher `bld-setup-v1`, Aktivität `App.track('setups')`. Test-Zugang `window.__setups`.
- `js/saved.js`: Gespeicherte Scrambles (Beispiele in `DEFAULTS`, eigene per Formular). Bietet `App.saveScramble(scr)`;
  „Im Tracing“ ruft `App.openTracing(scr, type)` aus `quiz.js` auf.
- `js/memo.js`: nur noch `App.memoHTML` (Memo-Lösung als HTML für Timer 3BLD und Anleitung). Den Memo-Tab gibt es nicht
  mehr (durch Tracing ersetzt); ein gespeicherter Tab `memo` fällt in `App.show` auf `trainer` zurück.
- `css/app.css`: ein Stylesheet für alles. Gleichnamige Klassen (z. B. `.row`) über die Section-ID trennen.
- `js/cube.js` → `window.Cube`: Würfel-Kern ohne DOM (läuft auch in Node): Sticker-Modell, `MOVES`, `parse`,
  `invert`, `apply`, `normalize`, `randomScramble`, Memo (`memo`, `trace`, `execMemo`) und SVG-Zeichnungen
  (`netSVG`, `llSVG`, `isoSVG`).
- `js/app.js` → `window.App`: Tabs (`App.show`, `App.isTab`), Tastatur-Verteilung (`App.onKeys(tab, {down, up})`,
  `App.setModal` für Dialoge), Service-Worker-Registrierung. Beim Tab-Wechsel feuert ein `tabchange`-Event.
- `js/charts.js` → `Charts.line` / `Charts.bars`: SVG-Diagramme ohne Bibliothek, mit Hover-Tooltip und Neuzeichnen bei
  Größenänderung. Regeln aus dem dataviz-Skill: eine y-Achse, Linien 2px, Punkte >= 8px mit Ring, Balken <= 24px mit runder
  Oberkante, Referenzlinien gestrichelt mit Name + Wert, Texte nie in Reihenfarbe. Farben `--series-1..3` in `app.css`
  (hell/dunkel, mit `validate_palette.js` geprüft; Orange/Aqua hell < 3:1 → Linienenden beschriftet, Zeitenliste = Tabelle).
- Timer-Dashboard (`renderCharts` in `timer.js`): Zeitraum-Filter `D.opts.range` (25/100/alle) gilt für alle drei Diagramme:
  Verlauf (Zeiten als Punkte, ao5/ao12 bzw. mo3, Ø-Linie; Ausreißer über `cap` als ▲ am Rand, DNF als ×), Verteilung
  (Klassenbreite automatisch), Pro Tag (Mittel und Beste). Zeiten-Liste: × löscht direkt, „Rückgängig“ 8 s lang (`#tiUndo`).
  Vollbild beim Lösen: Klasse `body.focus` (ab „bereit“, beim Lösen, in der Inspection; Option `D.opts.focus`) macht `#tiDisplay` zu einer
  festen Fläche über den ganzen Bildschirm (`position:fixed; inset:0`), Zeit in großer Schrift.
- `js/widgets.js` → `Widgets.init(box, key, defaults, controls, names)`: persönliches Layout. Kinder von `box` mit `data-w`
  sind Widgets. **Ab 1000 px freies Raster** (Klasse `.free`, Karten absolut): 12 Spalten, Zeilen à 10 px, je Karte
  `{x, y, w, h}` (h = px oder null = Inhaltshöhe). `pack()` schiebt alles nach oben und lässt Karten einander ausweichen
  (die gezogene bleibt fest). Unter „Anpassen“: Karte überall greifen und ziehen (Finger: an der Leiste), Griffe rechts/unten/Ecke
  für Breite und Höhe (Doppelklick = Höhe auto), Leiste mit ← →, S/M/L/Voll, Höhe auto, Ausblenden. Darunter normale Spalten
  in der Reihenfolge der Positionen. Neue Karten (`fresh`) werden erst platziert, wenn alle Karten aus `defaults` im DOM sind.
  Feste Höhe = Klasse `.w-fixh`; Diagramm-Hosts mit `data-fill` füllen dann die Karte (`fillH` in charts.js, `host._chDraw`).
  Gespeichert in `bld-layout-v1` (wird synchronisiert); die alte Form `{order, size, h}` wird beim Lesen umgerechnet.
  Nach jedem Neuaufbau der Widgets `apply()` aufrufen (`refresh()` = dasselbe, außer während gezogen wird; der Timer ruft es in `renderAll`).
  **Eigene Widgets** (`js/customw.js` → `CustomW`): unter „Anpassen“ „+ Eigenes Widget“ öffnet einen Baukasten mit Vorlagen und Vorschau
  (Daten: Timer je Disziplin, Setups, Tracing, Buchstaben, Aktivität; Kennzahl; Ansicht Zahl/Verlauf/Balken; Zeitraum; Gruppierung; Farbe; Titel).
  Beschreibungen liegen in `bld-layout-v1[seite].custom` (IDs `c_…`), die Karten werden bei jedem `apply()` neu berechnet (`syncCustom`).
  Leiste eigener Karten: Bearbeiten, Duplizieren, Löschen. „☰ Alle Widgets“ = Übersicht mit Häkchen zum Ein-/Ausblenden.
  „Zurücksetzen“ behält die eigenen Widgets. Benutzt in Profil (`#pfGrid`, alle Karten inkl. Konto) und Timer
  (`#tiCharts`: Kennzahlen, Verlauf, Verteilung, Pro Tag). Neue Karte = neues Element mit `data-w` + Eintrag in `defaults`.
- Profil (`profile.js`): baut bei jedem Öffnen alle Widgets neu (`#pfAccount` bleibt, `sync.js` füllt es), dann Diagramme:
  Aktivität (Kalender, am PC 30 Wochen, dazu Solves/Tracing/Buchstaben pro Woche), 3x3-Fortschritt je Woche, Tracing-Fortschritt
  (kleine Vielfache je Steinart), Fehler-Buchstaben aus `stats.err` des Buchstaben-Trainers.
- `js/scrdlg.js`: `App.showScramble(scr, {title})` zeigt ein Scramble als 3D-Animation im Fenster `#scrDlg` (eigener Player),
  ohne den Tab zu wechseln. Benutzt von Tracing (Knopf neben „Neues Scramble“), Timer, Buchstaben (gemischt, `mixScr`),
  Gespeichert und Anleitung. „Im Tab öffnen“ springt per `App.openScramble` in den Animations-Tab.
- `js/player3d.js` → `CubePlayer.create(host, opts)`: three.js-Player mit Steuerung und Zugliste.
  Wird im Animations-Tab und im Algorithmen-Dialog benutzt. `load(zuege, {pre, setup})`.
- Buchstaben-Tab: Alle `.seg[data-k]` in `#pT` sind automatisch an `S[k]` gebunden; der Steine-Schalter steht darum doppelt
  (oben über dem Würfel und in den Einstellungen) und bleibt synchron.
- `js/trainer.js`, `js/timer.js`, `js/algs.js`, `js/scramble.js`: je ein Tab, jeweils als IIFE.
  Buchstaben-Modus `S.mode`: `name`, `piece` (Einzelstein: nur der gefragte Stein + Mittelsteine farbig, Rest Klasse `X` = grau) oder `find`.
- `js/solver.js` → `Solver`: Zwei-Phasen-Löser (Kociemba) für WCA-artige 3x3-Scrambles aus Zufallszuständen (Ø ~20 Züge, höchstens 22).
  Tabellen (~1 s) baut `app.js` nach dem Laden im Hintergrund, dann Event `solverready`; bis dahin nimmt `Cube.parityScramble` Zufallszüge.
  Würfelchen-Modell `{cp, co, ep, eo}` in Kociemba-Reihenfolge (auch für den Smartcube: `apply`, `isSolvedState`, `sameState`). Test: `node tools/test-solver.js`.
- `js/smartcube.js` → `SmartCube`: GAN-Smartcubes (Gen2/3/4, MoYu AI 2023) per Web Bluetooth, nach dem Protokoll der MIT-Bibliothek
  gan-web-bluetooth nachgebaut, **ohne echten Würfel getestet** (nur mit nachgespielten Ereignissen, `SmartCube._test.fake/emit`).
  AES über Web Crypto (Padding-Trick in `makeCipher`). Nur Chrome/Edge (PC, Android), nicht Safari. Timer: Scramble erkannt → erster Zug startet,
  gelöster Würfel stoppt. MAC-Adresse je Gerät in `bld-smartcube-mac-v1` (nur dieses Gerät).
- `js/puzzles.js` → `Puzzles` (`EVENTS`, `is333`, `name`, `scramble(id, par)`): Disziplinen des Timers. Beim Wechsel der Disziplin geht der Timer
  zur letzten Session dieser Disziplin (oder legt eine an), damit sich Zeiten nie mischen. Vorschau, Animation, Speichern und Memo nur bei 3x3.
- Wiederholen nach Plan: `App.ageBonus(ts)` (0–6, nie geübt = 3) zusätzlich zum Gewicht im Buchstaben-Trainer (`stats.seen`) und im
  Setup-Training (`D.seen`, halbes Gewicht); `App.staleCount` zählt, was seit 3+ Tagen nicht dran war.
- Speicher-Warnung (`app.js`): ab 3,5 MB localStorage oder wenn `setItem` am Kontingent scheitert, Hinweis `#storeWarn` mit Weg zur Datensicherung.
- Timer: Import (`importTimes`: csTimer-Export `session1…` + `properties.sessionData` oder eigener Export) als neue Sessions, CSV-Export der Session.
- Zähler-Zeilen (`App.countLine(kind, unit, total)`, Aktivität heute / 7 Tage / insgesamt) in Buchstaben, Tracing und Setups; der Timer zählt je Disziplin selbst (`#tiTotal`).
  Der Trainer setzt `App.scheme()` (Buchstabenschema für Memo und Timer) und feuert `schemechange`.
- `js/alg-data.js`: **erzeugt** von `tools/gen-algs.js`, nicht von Hand bearbeiten.
- `js/guide.js` + `js/op-data.js`: Anleitung Old Pochmann. `op-data.js` wird **erzeugt** von `tools/gen-op.js`
  (kürzeste Setup-Züge per Suche, nur aus Zügen, bei denen Weiß oben bleibt – L, D, F, B, R, U, d, E –,
  Paritäts-Algorithmus und Position werden an 500 ganzen Solves geprüft).
  Die Animation wird über `App.openSequence(zuege, setup)` im Animations-Tab gezeigt.
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA für die gehostete Version. Der Service Worker wird nur
  über http(s) registriert. Bei Änderungen an Dateien `VERSION` in `sw.js` hochzählen und neue Dateien in `FILES` eintragen.
  Er speichert nur erfolgreiche Antworten (`r.ok`) und fragt immer beim Server nach (`cache:'no-cache'`). Der eigene Server
  liefert alles außer `vendor/` mit `no-cache` + ETag (304): sonst mischt der Browser nach einem Update neue `index.html` mit alten Skripten.
- `_headers` (Cache-Regeln für Netlify/Cloudflare Pages), `.nojekyll` (GitHub Pages), `robots.txt`.
- `js/profile.js`: Profil-Dashboard (`#pP`). Liest beim Öffnen des Tabs alle Keys (nur lesen) und rechnet Kacheln,
  Aktivitäts-Kalender (18 Wochen) und Karten je Bereich aus. Timer-Werte über `window.__timer` (`rolling`, `avgOf`, `fmt`).
  Aktivität: `App.track(kind)` zählt je Tag (`tracing`, `letters`, `memo`); Timer-Solves kommen aus ihrem Datum `d`.
- **Sprache** (`js/lang-en.js` + `js/i18n.js`, beide vor allen anderen Skripten): Sprache aus `bld-lang-v1`, sonst erste
  Browser-Sprache (de* = Deutsch, sonst Englisch). Knopf DE/EN oben (`#langBtn`) speichert und lädt neu. `index.html` wird beim
  Laden übersetzt: Blöcke über ihr innerHTML (Leerraum zusammengefasst) als Schlüssel, sonst Textknoten und `title`/`placeholder`/
  `aria-label`. In JS: `T('Text {0}', x)`, Zahlen über `I18N.dec`, Datum über `I18N.loc`. `cube.js` fragt `G.I18N.en` (Node = Deutsch).
  **Neue Texte immer in `lang-en.js` eintragen**; ändert sich ein deutscher Block in `index.html`, auch seinen Schlüssel dort.
  Prüfen: Englisch einstellen, alle Tabs öffnen, `I18N.missing` ansehen und nach deutschen Wörtern im DOM suchen.
- `js/sync.js`: Konto und Abgleich (Bereich `#pfAccount` im Profil). Direkt nach `app.js` laden: umhüllt
  `localStorage.setItem` und merkt Änderungen an `KEYS` als dirty (Zeitpunkt). Abgleich 3 s nach einer Änderung (nur senden),
  beim Start, beim Zurückkehren zur Seite und per Knopf; kommen dabei fremde Daten, werden sie gespeichert und die Seite lädt neu
  (die Bereiche lesen ihre Daten nur beim Laden – ohne Neuladen würden sie sie beim nächsten Speichern überschreiben).
  Nur aktiv, wenn `api/health` antwortet (also auf dem eigenen Server, nicht über file:// oder GitHub Pages).
  Neue localStorage-Keys in `KEYS` hier **und** in `SYNC_KEYS` in `server/server.js` eintragen.
- `../server/server.js`: Node 24 ohne Pakete (`node:sqlite`, scrypt). Konten (Benutzername + Passwort, keine E-Mail),
  Session-Cookie `bc_session` (HttpOnly, Secure, SameSite=Lax), schreibende Anfragen brauchen Header `X-BC: 1`,
  Bremse nach Fehlversuchen. `/api/sync` je Key mit rev; bei gleichzeitigen Änderungen werden Timer (Sessions nach id,
  Solves nach d), Aktivität (Maximum je Tag) und Sammlung vereint, sonst gewinnt die neuere mtime. Liefert auch `public/` aus.
  Lokal testen: Vorschau „blind-cubing-server“ (`node server/server.js --dev`, Port 5180, Testdaten in `server/data-dev`).
  Mit zwei Origins (`localhost:5180` und `127.0.0.1:5180`) lassen sich zwei Geräte nachstellen.
- `js/backup.js`: „Daten sichern und übertragen“ im Buchstaben-Tab (`#backup`). Export aller bekannten Keys
  als JSON `{app:'blind-cubing', version:1, date, data:{key: rohwert}}`, Import nur bekannter Keys nach Rückfrage,
  dann Neuladen. Neue localStorage-Keys dort in `KEYS` eintragen (reine Text-Werte zusätzlich in `RAW`).
  Nötig, weil jede Adresse (file://, localhost, Domain) ihren eigenen Speicher hat.
- `js/ocr.js` → `ScrambleOCR`: Scramble aus Foto (Tesseract als WebAssembly, **ohne Web-Worker**, damit es über
  `file://` läuft). Lädt `vendor/ocr/*.js` erst beim ersten Foto per `<script>` (Engine mit eingebettetem WASM,
  Sprachmodell als gzip+base64, entpackt mit `DecompressionStream`). Ablauf: 4 Bildvarianten × mit/ohne Whitelist,
  Strich-Prüfung (`repairPrimes`: kleine Flecken oben in der Zeile über `GetBoxText`), dann Mehrheitsabstimmung.
  Eingebunden über `<div class="ocr" data-ocr-target="ID">` (Datei, Ziehen, Strg+V). Test-Zugang: `ScrambleOCR._engine/_variants`.
- `vendor/ocr/`: tesseract.js-core 6.1.2 (`tesseract-core-simd-lstm.wasm.js`) und eng.traineddata (4.0.0_best_int).
  Herkunft und Lizenzen in `vendor/ocr/LICENSES.txt`. Nicht von Hand bearbeiten.
- `vendor/`: three.js r128 (MIT, siehe `three-LICENSE.txt`). Nicht von Hand bearbeiten.

Starten: Desktop-Verknüpfung „Blind-Cubing“ (Edge mit `--app=file:///…/blind-trainer/public/index.html`, eigenes Fenster),
`public/index.html` direkt im Browser öffnen oder `npx serve public` ausführen (Vorschau-Konfiguration „blind-cubing“).
Wird `public/` verschoben oder umbenannt, die Desktop-Verknüpfung anpassen.

**Haupt-Adresse (mit Konto und Sync): https://blind-cubing.duckdns.org/** – eigener Server (Docker, Container `cube-api`
aus `server/`, davor ein Caddy für https). Zugang, IP und Betriebsdetails stehen **nur lokal** in `SERVER-LOCAL.md`
(in .gitignore; das Repo ist öffentlich, darum keine IPs, Schlüsselpfade oder Infos zu anderen Projekten committen).
Updates auf dem Server laufen automatisch: `server/update.sh` (cron, alle 5 Minuten) holt `main` von GitHub;
Website-Änderungen sind sofort live, bei Änderungen an `server.js`/`Dockerfile`/`compose.yaml` wird der Container neu gebaut.
Also: committen und pushen genügt, nach spätestens 5 Minuten ist es auch auf dem Server.
Sicherung: `server/backup.sh` (cron nachts 3:30) kopiert die Datenbank per `VACUUM INTO` nach `~/blind-cubing-backups/` (14 Stück);
der PC des Nutzers holt die neueste Kopie per geplanter Aufgabe (Details nur in `SERVER-LOCAL.md`).
Zusätzlich ohne Konto: https://donkey458.github.io/blind-cubing/ (GitHub Pages, jeder Push auf `main`). Repo `Donkey458/blind-cubing`.
Hosten: `public/` auf einen statischen Webspace. Netlify liest `netlify.toml`, Vercel liest `vercel.json` (Header dort doppelt zu `_headers` pflegen), GitHub Pages nutzt den Workflow
(Settings → Pages → Source „GitHub Actions“). Beide prüfen vorher mit `tools/check-site.js`.

## Konventionen

- Orientierung: **Weiß oben (U), Grün vorne (F)**, Rot rechts, Orange links, Blau hinten, Gelb unten.
  Ausnahme Algorithmen-Tab: Gelb oben, Grün vorne (CFOP mit weißem Kreuz unten), der Player startet mit `z2`.
- Mobile first, ausgelegt auf ca. 380 px Breite; ab 760 px Navigation oben, Timer und Algorithmen nutzen die Breite.
  **PC-Layout ab 1000 px**: Kopf und Inhalt nutzen die ganze Fensterbreite (keine Seitenränder, Innenabstand `clamp(16px, 2.2vw, 44px)`);
  nur die Anleitung bleibt für bessere Lesbarkeit bei 1160 px. Timer-Seitenleiste ab 1500 px 420 px breit.
  Tracing und Buchstaben haben `<div class="cols"><div class="col-a">…</div><div class="col-b">…</div></div>`:
  links Würfel/Netz (bleibt ab 760 px Höhe beim Scrollen stehen), rechts Bedienung. Unter 1000 px sind die Wrapper
  normale Blöcke, auf dem Handy ändert sich nichts. Gespeichert: Karten zweispaltig. Anleitung: Inhaltsverzeichnis als
  Seitenleiste (aktiver Abschnitt per IntersectionObserver in `guide.js`). Animation: Player per Grid (Canvas links).
  Zwischen 760 und 1299 px zeigt die obere Leiste die Tabs ohne Symbole (sonst passen 9 Tabs und der Sprach-Knopf nicht).
  Neue Inhalte in diesen Tabs in die passende Spalte setzen; nach Änderungen bei 390, 1024, 1440 und 1920 px prüfen.
  Light- und Dark-Mode über CSS-Variablen (`--bg`, `--card`, `--ink`, …).
- Gespeichert wird nur in `localStorage`, immer in `try/catch`.
  - `bld-letter-trainer-v1`: Einstellungen und Statistik des Buchstaben-Trainers
  - `scramble-anim-v1`: zuletzt eingegebenes Scramble der Animation
  - `bld-tools-tab-v1`: zuletzt geöffneter Tab
  - `bld-memo-v1`: alter Memo-Trainer (nur noch gelesen: frühere Versuche zählen im Profil mit)
  - `bld-timer-v1`: Timer-Sessions `{sessions:[{id,name,event,solves:[{t,p,s,d}]}], cur, opts}`;
    `p` ist 0, 2000 (+2) oder -1 (DNF), `event` = Disziplin-ID aus `Puzzles.EVENTS` (`333`, `222`, `444`…`777`, `333oh`, `333bf`, `pyram`, `skewb`, `minx`);
    `opts.par` = Parität der 3x3-Scrambles (`any`/`yes`/`no`). Profil: nur `333` zählt als 3x3, andere unter „Weitere Puzzles“
  - `bld-algs-v1`: zuletzt gewähltes Set
  - `bld-cycquiz-v1`: Tracing (Steinart, Buffer, Hilfe, Quelle, Spicken, Easy, Serie, `st` = Statistik je Steinart;
    alte Gesamtzähler `rounds`/`perfect` werden beim ersten Laden als Kanten übernommen)
  - `bld-layout-v1`: eigenes Layout je Seite `{profile|timer: {pos:{id:{x, y, w, h}}, hidden, custom:[{id, title, src, ev, sub, metric, view, range, group, color}]}}` (widgets.js; alt: `{order, size, h}`)
  - `bld-setup-v1`: Setup-Training `{type, method:'op'|'m2', showSetup, times:{e:{idx:[ms]}, c:{…}, m:{…}}, hist:[{t, i, ms, d}], seen:{'t:i':ms}}`;
    `t` = `e` (Kante OP), `m` (Kante M2), `c` (Ecke)
  - `bld-smartcube-mac-v1`: MAC-Adressen der Smartcubes je Bluetooth-Geräte-ID (nur dieses Gerät)
  - `bld-lang-v1`: Sprache `de` | `en` (nur dieses Gerät, wird nicht synchronisiert)
  - `bld-sync-v1`: Konto-Zustand dieses Geräts `{user, rev, dirty:{key:mtime}, last}` (wird nicht synchronisiert)
  - `bld-activity-v1`: Aktivität je Tag `{days:{'JJJJ-MM-TT':{tracing, letters, memo}}}` (über `App.track`)
  - `bld-saved-v1`: gespeicherte Scrambles `{items:[{id,name,type:'e'|'c'|'both',scr,solE,solC}], removed, filter}`;
    fehlt der Key, gelten die Beispiele aus `DEFAULTS`. Neue Einträge in `DEFAULTS` (neue `id`) erscheinen
    automatisch, außer ihre id steht in `removed` (vom Nutzer gelöscht). Altes Feld `sol` wird beim Laden umgezogen.
    Vorgegebene Lösungen gelten als richtig, wenn `Cube.execMemo` sie akzeptiert (andere Zyklus-Brüche erlaubt).
  - Wenn sich das Format ändert, alte Daten weiter einlesen können oder den Key hochzählen.

## Buchstabenschema und Memo

- Reihenfolge der Seiten: `FACES = U, L, F, R, B, D` (Speffz-Reihenfolge).
- Sticker-Index `i = faceIndex*4 + k`, `k = 0..3` im Uhrzeigersinn:
  bei Ecken ab oben links, bei Kanten ab oben.
- Jede Seite wird in Netz-Ausrichtung betrachtet: U von oben (B ist oben), D von unten (F ist oben),
  Seitenflächen mit U oben. Die CSS-Transforms der 3D-Flächen (`.fU` usw.) und `FD` in `cube.js` sind darauf abgestimmt.
- Schema als 24-Zeichen-Strings `S.corners` / `S.edges`, Standard ist Speffz `A…X`.
- Buffer (`BUFFERS` im Trainer, `MEMO_BUFFERS` in `cube.js`) und Farbfilter werden über Sticker-Indizes gefiltert, nicht über Buchstaben.
- Gewichtung im Trainer: `stats.need[key]` steigt bei Fehlern um 3 und sinkt bei richtigen Antworten um 1.
- Trainer-Option `S.cube = 'solved' | 'mixed'`: Gemischt wird vor jeder Frage ein Zufalls-Scramble angewendet (`mix`).
  Fragen haben `loc` (markierter Platz) und `tgt` (Sticker dort, `content(t, loc)`); gefragt und gewichtet wird
  nach `tgt`. Buffer und Farbfilter gelten für den Sticker, nicht für den Platz.
- Memo (`Cube.trace`): Zyklus-Verfolgung ab Buffer; Zyklus-Bruch zum ungelösten Stein mit dem kleinsten Index.
  Parität = ungerade Zahl Kanten-Buchstaben. Eingaben (Übungsfeld in „Gespeichert“) zählen auch als richtig, wenn sie
  einen anderen Zyklus-Bruch nehmen (`Cube.execMemo` führt sie abstrakt aus).

## Züge

- Koordinaten: x = rechts, y = oben, z = vorne. Würfelchen liegen auf ganzzahligen Positionen −1..1.
- `MOVES` (in `cube.js`, von Modell und Player gemeinsam benutzt) legt Achse, Richtung und Auswahl fest.
  Ein Zug im Uhrzeigersinn (Blick auf die Seite) ist eine Drehung um die Außennormale mit Vorzeichen −1.
  Darum gilt: R/U/F haben `dir:-1`, L/D/B haben `dir:+1`. M folgt L, E folgt D, S folgt F.
- Unterstützt: `R L U D F B`, Wide (`Rw` oder `r`), `M E S`, `x y z`, mit `'`, `2` und `2'`. Klammern werden ignoriert.
- Player: Würfelchen an `pivot` hängen (`attach`), drehen, zurück an `root` hängen und
  anschließend Position und Rotation runden (`snap`), damit sich keine Rundungsfehler aufsummieren.
- Die Ansicht wird über die Rotation von `root` gesteuert. Das ändert nichts an den Zügen.
- Zufalls-Scrambles sind zufällige Zugfolgen (21 Züge), keine Random-State-Scrambles wie bei der WCA.
  `Cube.parityScramble(par)` zieht so lange neu, bis die Parität passt (`yes`/`no`, sonst egal); Option im Tracing (`O.par`) und im Timer (`D.opts.par`).

## Algorithmen

- `tools/gen-algs.js` erzeugt `js/alg-data.js`: F2L per Suche (kürzeste Lösungen in `<R,U>` und `<R,U,F>`,
  dazu `y'`-Varianten), OLL/PLL aus der Liste im Skript. Geprüft wird: F2L bleibt erhalten, PLL erhält die
  Orientierung, alle Fälle sind verschieden, jede Variante löst denselben Fall (nötiger AUF wird vorangestellt).
  Ausführen: `node tools/gen-algs.js` Fehler werden ausgegeben; nicht passende Varianten fallen weg.
- Das Fallbild wird aus dem ersten Algorithmus berechnet (gelöster Würfel, Algorithmus rückwärts).

## Prüfen

Es gibt kein Test-Framework.

Die Skripte finden `public/` selbst (optional Pfad als Argument, Projekt- oder Website-Ordner).

- `node tools/test-core.js`: Zug-Tests, Inverse und Memo-Selbsttest (Buchstaben abstrakt ausgeführt lösen den Würfel).
- `node tools/gen-op.js`: Old-Pochmann-Daten neu erzeugen und mit echten Algorithmen durchlösen.
- `node tools/test-solver.js`: Zwei-Phasen-Löser gegen das Würfel-Modell (Zugfolgen lösen, Zufallszustände, Längen, Zeit).
- `node tools/gen-m2.js`: M2-Daten (`js/m2-data.js`, nicht von Hand bearbeiten) neu erzeugen und an 500 Solves prüfen.
- `node tools/check-i18n.js`: alle festen `T('…')`-Texte haben eine englische Übersetzung (Exit-Code 1 sonst).
- `node tools/check-site.js`: vor dem Hochladen. Alle Verweise aus `index.html`, Manifest und `sw.js` existieren,
  jede JS-Datei ist eingebunden und im Offline-Cache, keine Entwickler-Dateien in `public/`.
- Hinweis: Nach Wide-Zügen können Mittelsteine im 3D-Player in sich verdreht sein. Das ist unsichtbar und kein Fehler;
  beim Prüfen von Solves nur Positionen vergleichen oder das Modell (`Cube.apply`) nehmen.
- Nach Änderungen am Player im Browser über `window.__test` (Animations-Tab):
  1. Nach `R` muss das Würfelchen mit Startposition `[1,0,1]` (FR-Kante) bei `[1,1,0]` liegen.
  2. Ein Scramble vorwärts und danach invertiert rückwärts anwenden: Alle Würfelchen müssen
     wieder auf ihrer Startposition sein und eine Einheits-Rotation haben.
- Timer-Rechnung über `window.__timer` (`avgOf`, `fmt`).

Nach Änderungen an der Oberfläche Screenshots bei 390 × 844, 1024 × 700, 1440 × 900 und 1920 × 1080 px ansehen
(auch auf waagerechten Überlauf prüfen: `document.scrollingElement.scrollWidth > innerWidth` in allen Tabs).
