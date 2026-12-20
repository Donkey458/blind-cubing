# Blind-Cubing

Eine Web-App zum Zauberwürfel-Training: **https://blind-cubing.duckdns.org/** (mit Konto: gleiche Daten auf iPad, Handy und PC)

Ohne Konto auch auf https://donkey458.github.io/blind-cubing/

Sie läuft auf dem Handy und am PC: Auf großen Bildschirmen steht der Würfel links und die Bedienung rechts
daneben, sodass du nicht scrollen musst. Die App gibt es auf **Deutsch und Englisch**: Sie richtet sich nach der Sprache
des Browsers, oben rechts schaltest du mit **DE/EN** um. Sie hat diese Bereiche:

- **Timer**: Disziplinen 2x2 bis 7x7, 3x3 One-Handed, 3BLD, Pyraminx, Skewb und Megaminx, jede mit eigenen Sessions. 3x3-Scrambles kommen wie bei der WCA aus einem zufälligen Würfelzustand (eigener Zwei-Phasen-Löser); du wählst, ob sie Parität haben sollen. Import aus csTimer, Export als CSV. Mit einem GAN-Smartcube (Bluetooth, Chrome/Edge) startet und stoppt die Zeit von selbst. Leertaste halten und loslassen (oder antippen). Dazu gibt es eine optionale 15-s-Inspection
  nach WCA, Strafen mit +2 und DNF sowie die Werte Single, ao5, ao12, ao50, ao100 und das Mittel.
  Du kannst mehrere Sessions anlegen und alle Zeiten exportieren. Darunter siehst du Diagramme: deinen **Verlauf** (jede Zeit plus ao5/ao12),
  die **Verteilung** deiner Zeiten und dein Mittel **pro Tag** – für die letzten 25, 100 oder alle Solves.
  Einzelne Zeiten löschst du direkt mit dem **×** in der Liste (mit „Rückgängig“). Im **3BLD-Modus** zeigt der Timer
  zum Scramble direkt die Buchstabenfolge nach Old Pochmann, mit Parität. Dazu kommen mo3 und die Erfolgsquote.
- **Setups**: auch mit **M2** für Kanten (Buffer DF), mit Tabelle aller Setups. Lange nicht geübte Buchstaben kommen öfter dran (auch im Buchstaben-Trainer).
- **Eigene Widgets**: Im Profil und im Timer unter „⚙ Anpassen“ baust du dir eigene Karten zusammen (z. B. „3x3 ao12 Verlauf“, „Solves pro Woche“, „Setup Ø pro Tag“): Datenquelle, Kennzahl, Zahl/Verlauf/Balken, Zeitraum und Farbe wählen, mit Vorschau. „☰ Alle Widgets“ blendet Karten ein und aus.
- **Zähler**: Buchstaben, Tracing, Setups und Timer zeigen, wie oft du heute, in 7 Tagen und insgesamt geübt bzw. gelöst hast.
- **Tracing** (früher „Zyklus-Quiz“): Zufalls-Scrambles wahlweise nur mit oder ohne Parität. Ein gemischter Würfel in 3D zum Drehen. Du verfolgst die Buchstaben Schritt für Schritt,
  meldest „Buffer erreicht“, wählst Zyklus-Brüche und sagst „Fertig“. Die App prüft jeden Schritt und erklärt Fehler,
  z. B. „Beim Zyklus-Bruch schreibst du den letzten Buchstaben immer“. Der **Tipp**-Knopf hilft in drei Stufen
  (wohin schauen → Farben und Ziel → nächster Buchstabe), und unter **„Warum?“** steht nach jedem Schritt die Begründung.
  Mit **Easy** am Würfel siehst du, welche Steine schon in einem Zyklus sind (abgedunkelt mit ✓) oder schon gelöst
  (grüner Rahmen). Hell bleibt nur, was noch offen ist, mit Zählern darunter. Zufalls-Scrambles (auf Wunsch nur solche mit
  Zyklus-Bruch) oder deine gespeicherten Übungen. Mit **Beide** machst du Kanten und danach Ecken am selben Würfel in einem Durchgang,
  wie beim echten Blind-Memo. Pro Kanten/Ecken/Beide zählt die App Runden, perfekte Runden (ohne Fehler,
  Tipp und Easy), deine **Bestzeit** und den Schnitt der letzten 5. **Spicken** zeigt dein Schema am gelösten Würfel.
  Nach jeder Runde führt dich der **Lösungs-Assistent** Buchstabe für Buchstabe durch den Solve nach Old Pochmann,
  in deiner Reihenfolge, mit 3D-Animation für jeden Schritt.
- **Setups**: ein Spiel gegen die Uhr. Ein Buchstabe (Kante oder Ecke) erscheint, du bringst den Sticker am echten Würfel
  mit Setup-Zügen auf den Tauschplatz und zurück und drückst die Leertaste. Die App misst die Zeit pro Buchstabe und zeigt
  den Schnitt je Buchstabe und deinen Verlauf als Diagramm. Langsame Buchstaben kommen öfter dran.
- **Buchstaben**: Eine Stelle wird markiert und du nennst den Buchstaben, oder umgekehrt. Oben wählst du **Kanten, Ecken oder Beide**. Im Modus **Einzelstein** ist nur der gefragte Stein farbig.
  Hier legst du auch dein Schema fest (Standard: Speffz). Es gilt für die ganze App.
  Mit **Würfel: Gemischt** wird der Würfel vor jeder Frage verdreht. Dann nennst du den Buchstaben
  des markierten Stickers (wohin er gehört), oder du tippst an, wo ein Sticker gerade liegt.
  Unter **„Daten sichern und übertragen“** lädst du alle deine Daten als Datei herunter und liest sie woanders wieder ein.
- **Algs**: CFOP mit allen 41 F2L-, 57 OLL- und 21 PLL-Fällen, mehreren Varianten pro Fall
  und einer 3D-Animation zu jedem Algorithmus.
- **Gespeichert**: Übungs-Scrambles mit Lösung. Schon drin sind 17 Übungen: Tracing (Kanten, Ecken),
  Cycle Breaking (Kanten, Kanten + Ecken), Full Memorisation und zwei Kanten-Übungen aus Fotos. Zu jedem gibt es
  die 3D-Animation, die Lösung mit Würfelnetz, ein Übungsfeld zum Prüfen und den Sprung ins Tracing.
  Eigene Scrambles legst du mit „+ Neu“ an oder speicherst sie per Lesezeichen im Timer und im Memo-Tab.
  Mit **„Aus Foto erkennen“** liest die App ein Scramble aus einem Foto oder Screenshot (auswählen, ins Feld
  ziehen oder mit Strg+V einfügen). Die Texterkennung läuft komplett auf deinem Gerät, auch offline.
  Das gibt es auch im Animations-Tab unter „Anderes Scramble eingeben“.
- **Anleitung**: Blindlösen mit Old Pochmann, Schritt für Schritt: Halten, Memo, Kanten mit T-Perm,
  Parität, Ecken mit Y-Perm. Dazu Setup-Tabellen in deinem Schema (jede Zeile in 3D ansehbar) und ein
  Beispiel-Solve, den du komplett in 3D abspielen kannst.
- **Animation**: Ein Scramble wird Zug für Zug in 3D vorgeführt, mit Erklärung auf Deutsch. Über den Würfel-Knopf neben
  „Neues Scramble“ (Tracing, Timer) bzw. „Scramble“ (Buchstaben, gemischt) geht das auch als Fenster, ohne den Tab zu verlassen.
- **Profil**: oben **Konto & Sync** (Benutzername und Passwort, keine E-Mail). Darunter dein Dashboard.
  Mit Diagrammen zu Aktivität, 3x3-Fortschritt, Tracing-Fortschritt und deinen Fehler-Buchstaben.
  Über **⚙ Anpassen** (Profil und Timer) verschiebst du jede Karte, ziehst sie mit der Maus an Rand oder Ecke beliebig
  breit und hoch oder blendest sie aus – das Layout wird mit deinem Konto auf alle Geräte übernommen. Gestoppte Solves, aktive Tage, Tage in Folge, ein Aktivitäts-Kalender der letzten
  18 Wochen und je Bereich die wichtigsten Werte (Bestzeit, bester ao5/ao12, Blind-Quote, Tracing-Bestzeiten, Trefferquoten).

## Starten

Doppelklick auf **Blind-Cubing** auf dem Desktop. Die Verknüpfung öffnet `public/index.html` mit Microsoft Edge
in einem eigenen App-Fenster. Eine Installation ist nicht nötig, und alles läuft offline.

Ohne Verknüpfung: `public/index.html` im Browser öffnen.

## Ordner

```
public/            die Website – genau dieser Ordner wird gehostet
  index.html, sw.js, manifest.webmanifest, _headers, robots.txt
  css/ js/ icons/ vendor/
tools/             Prüf- und Erzeugungs-Skripte (Node), werden nicht hochgeladen
netlify.toml       Einstellungen für Netlify
vercel.json        Einstellungen für Vercel
.github/workflows/ automatisches Veröffentlichen auf GitHub Pages
app-icon.ico       Icon der Desktop-Verknüpfung
```

## Im Web veröffentlichen

Hochgeladen wird nur der Ordner **`public/`**. Es gibt keinen Build-Schritt. Vorher prüfen:

```
node tools/check-site.js
```

Einfache Wege:

0. **Vercel**: auf vercel.com mit GitHub anmelden, „Add New → Project“, das Repo `blind-cubing` importieren, „Deploy“.
   `vercel.json` stellt alles ein (nur `public/` wird veröffentlicht, vorher Prüfung). Jeder Push aktualisiert die Seite.
1. **Netlify Drop** (ohne Konto-Einrichtung, am schnellsten): auf app.netlify.com/drop den Ordner `public`
   ins Browserfenster ziehen.
2. **Netlify mit Git**: Projekt in ein Git-Repository legen und bei Netlify verbinden. `netlify.toml` sagt
   Netlify, dass `public/` veröffentlicht und vorher geprüft wird.
3. **GitHub Pages**: Projekt auf GitHub pushen (Branch `main`), dann unter *Settings → Pages → Source*
   „GitHub Actions“ wählen. Der Workflow prüft und veröffentlicht `public/` bei jedem Push.

Über https ist die App installierbar (PWA, „Zum Startbildschirm“) und läuft nach dem ersten Besuch offline.
Die Texterkennung (ca. 8 MB) wird erst beim ersten Foto geladen.

**Deine Daten:** Jede Adresse hat ihren eigenen Speicher. Die Zeiten aus der Desktop-App sind auf der Website
also erst mal nicht da. Übertragen geht im Tab **Buchstaben → Daten sichern und übertragen**.

Lokal testen:

```
npx serve public
```

## Mit Claude Code weiterarbeiten

In `CLAUDE.md` stehen Aufbau, Konventionen und wie man Änderungen prüft.
