# TENORI-ON Web-Emulator

Ein inoffizieller, vollständig im Browser laufender Nachbau des TENORI-ON – mit 16 × 16 LED-Matrix,
16 Layern, allen sechs Performance-Modi, 16 Blöcken, LCD-Menüs, Song-Recording, Interior-Uhr,
virtueller SD-Karte, Web-MIDI und User-Voices im TNW-Format. Grundlage sind das *TENORI-ON Manual*
und der *Quick Guide*; die Erweiterungen der Pika-Blue-Firmware lassen sich optional zuschalten.

> Fan-Projekt zu Lern- und Archivzwecken, nicht mit Yamaha verbunden. TENORI-ON ist eine Marke der
> Yamaha Corporation. Es sind keine Original-Samples oder Firmware-Teile enthalten.

![TENORI-ON Web-Emulator](docs/screenshot.png)

## Starten

* **Online:** Nach Aktivierung von GitHub Pages läuft der Emulator unter
  `https://<benutzer>.github.io/<repository>/` (siehe [Veröffentlichen](#veröffentlichen-github-pages)).
* **Lokal:** `index.html` im Browser öffnen (Chrome, Edge, Firefox, Safari – auch direkt per Doppelklick,
  ohne Server), **oder** mit `python3 tools/bundle.py` die Ein-Datei-Version `dist/tenori-on-emulator.html` erzeugen.
* Optional lokal servieren (nötig für Web-MIDI in manchen Browsern):

```bash
python3 -m http.server 8000
```

  und `http://localhost:8000` aufrufen.
* Zum Einschalten den **STANDBY/ON**-Schalter unter dem Gerät betätigen (oder einfach aufs Gerät tippen).
  Der Browser erlaubt Ton erst nach dieser ersten Interaktion.

## Auf dem Homeserver (Docker)

Der Emulator ist eine rein statische Webseite. Das mitgelieferte Image liefert sie mit nginx aus
(ohne Root-Rechte, schreibgeschütztes Dateisystem, Healthcheck, gzip). Nötig sind nur Docker und Docker Compose.

```bash
git clone https://github.com/<benutzer>/<repository>.git tenori-on-emulator
```

```bash
cd tenori-on-emulator
```

```bash
docker compose up -d --build
```

Danach im Browser `http://<server-ip>:8080` öffnen. Einen anderen Port stellst du in `docker-compose.yml`
links bei `ports` ein (z. B. `"8090:8080"`).

**Aktualisieren:**

```bash
git pull && docker compose up -d --build
```

**Wo liegen die Daten?** Nicht auf dem Server: Gespeicherte Songs, Blöcke, „Save As Default“ und User-Voices
landen im Browser des jeweiligen Geräts (IndexedDB). Zwischen Geräten überträgst du sie über
Export/Import im Seitenpanel. Der Container braucht deshalb kein Volume und kein Backup.

**HTTPS und Web-MIDI:** Über `http://<server-ip>` funktioniert alles außer Web-MIDI – Browser bieten MIDI nur
auf sicheren Seiten an (HTTPS oder `localhost`). Möglichkeiten:

* **Vorhandener Reverse-Proxy** (Nginx Proxy Manager, Traefik, Caddy …): einfach auf `tenori-on:8080`
  bzw. `<server-ip>:8080` weiterleiten.
* **Mitgelieferter Caddy** mit eigener lokaler Zertifizierungsstelle: `.env.example` nach `.env` kopieren,
  dort `TENORI_HOST` auf IP oder Hostnamen des Servers setzen, dann

  ```bash
  docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
  ```

  und `https://<TENORI_HOST>:8443` öffnen. Damit der Browser nicht warnt, das Root-Zertifikat von Caddy
  exportieren und auf den Geräten als vertrauenswürdig installieren:

  ```bash
  docker cp tenori-on-caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
  ```

* **Nur zum Ausprobieren in Chrome:** unter `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
  die Adresse `http://<server-ip>:8080` eintragen.

## Bedienung

| Hardware | Maus / Touch | Tastatur |
|---|---|---|
| LED-Matrix | klicken, halten, ziehen; Multitouch | – |
| L1–L5 | gedrückt halten (Shift-/Rechtsklick oder Panel-Option „einrasten“) | `1`–`5` halten |
| R1–R5 | wie oben | `6`–`0` halten |
| CLEAR | kurz = Layer, 1 s = alle Blöcke | `Entf` / `⌫` |
| OK / CANCEL | Tasten unter der Matrix | `Enter`/`Leertaste` / `Esc` |
| Jog-Dial | Mausrad über Dial oder LCD, vertikal ziehen | `↑` `↓` (`←` `→`) |
| Namenseingabe | Jog + OK | direkt tippen, `⌫`, `Enter` |

## Umgesetzt (nach Manual)

**Performance-Modi** – Layer 1–7 *Score* (Lauflicht, Halten > Push-Sensitivity setzt/entfernt Noten, Loop-Indikator,
Neupositionierung im Stopp), 8–11 *Random* (Licht wandert zwischen bis zu 64 Punkten, Rotation per Kreisgeste mit
L4, Doppeltipp/Halten stoppt), 12–13 *Draw* (Fingerbewegungen werden in ¼-Schritt-Quantisierung als Loop aufgezeichnet),
14 *Bounce* (Fallhöhe = Wiederholintervall, Ton am Boden), 15 *Push* (Halten > 1 s rastet ein, Blockwechsel triggert neu),
16 *Solo* (Zeilenhöhe = Wiederholrate, Quantize, Wischen ändert die Tonhöhe).

**Funktionstasten** – L1 Instrument (256 Voices: 253 Presets, 14 Drumkits, 3 User-Voices), L2 Sound Length,
L3 Octave, L4 Loop Point / Rotation, L5 Loop Speed, R1 Layer, R2 Tempo, R3 Transpose, R4 Volume (alle Layer),
R5 Block inkl. Kopieren über die drei Helligkeitsstufen.

**LCD & Menüs** – Statusanzeige (Layer/Modus, Block, Instrument, Uhrzeit, START/STOP) und alle neun Hauptmenüs:
1 Play (Hardware Volume, Master Tempo/Scale/Transpose/Loop Speed/Loop Point, Reset Loop Timing, Mute),
2 Layer (Instrument, Volume, Loop Speed, Sound Length, Panpot, Animation), 3 Edit (Block/Layer kopieren und löschen,
Clear/Reset All Blocks, jeweils mit UNDO), 4 Preference (Quantize, Push Sensitivity, Master Tuning, Local Control,
Synchronize, Loop Indicator), 5 File (Song, All Blocks, Current Block, Current Layer, All Settings, Samplings –
Load/Save/Rename/Delete/Info, Überschreib-Abfrage, Namenseingabe), 6 Effect (Reverb/Chorus Typ + Parameter),
7 Interior (Start, Typ, Saver, Zeitsignal, Alarm, eigene Signal-/Alarm-Blöcke, Clock Adjust), 8 System
(Save As Default, SD Format, Owner Name, Version Check, Factory Reset), 9 Recording.

**Interior-Modus** – Uhr auf der Matrix (Stunden/Minuten als Ziffern, Sekundenpunkt auf den 60 Randtasten,
sich ausdehnendes Quadrat), Demo-Song bzw. zufällige Songs der SD-Karte, Kombination Uhr + Song, Bildschirmschoner
(Interior / Power Save) nach einstellbarer Zeit, stündliches Zeitsignal (8 s) und Alarm (48 s).

**Song-Recording** – Alle LED-, Funktions- und CLEAR-Bedienungen werden in Echtzeit aufgezeichnet und
originalgetreu wiedergegeben; der Demo-Song ist selbst so eine Aufnahme.

**Speicher** – „Save As Default“ (Blöcke und Layer-Einstellungen) und automatische Sicherung
(Preferences, Effekte, Interior, Owner Name) wie in der Backup-Tabelle des Manuals; virtuelle SD-Karte in IndexedDB
mit JSON-Export/-Import.

**MIDI** – Web-MIDI-Out (Layer = Kanal, Noten, Clock, Start/Stop), MIDI-In spielt die interne Klangerzeugung
(inkl. Volume/Pan/Programmwechsel) und dient als Clock-Quelle im SLAVE-Betrieb.

## Klänge und Pika Blue

Für die internen TENORI-ON-Voices gibt es keine frei verfügbaren Aufnahmen – auch Pika Blue stellt keine
bereit. Alle 253 Voices und 14 Drumkits werden deshalb anhand ihrer Namen und Kategorien des Manuals
synthetisch nachempfunden (FM, Modal-/Mallet-Synthese, Karplus-Strong, Chip-Wellen, Pads mit Filter-/LFO-Verläufen,
Drum-Synthese) und mit Hall/Chorus nach den Effekt-Typen des Geräts versehen. Sie klingen „im Geist“ des Originals,
aber nicht identisch.

Von Pika Blue übernommen:

* **TNW-Format** der User-Voices (Dekodierung inkl. Korrekturtabelle, 16 Slots, Grundton je Slot und
  Tasten-→Slot-Zuordnung). Der Import ist bit-genau gegen den Encoder des Pika-Blue Voice Managers getestet.
  Eigene `.tnw`-Dateien lassen sich so direkt in User1–3 laden.
* **Firmware-Erweiterungen** (Schalter im Seitenpanel): zusätzliche Skalen, erweiterte Loop-Speeds (¼ … 16)
  und zusätzliche Animationsformen.

## Bekannte Grenzen

* Klangfarben sind Annäherungen (siehe oben); Master Tuning wirkt wie am Original nicht auf User-Voices.
* Dateien der virtuellen SD-Karte verwenden ein eigenes JSON-Format; originale `.tns`/Block-Dateien vom Gerät
  können nicht gelesen werden (nur `.tnw` wird importiert).
* Die Rückseite des Geräts (durchscheinende LEDs) wird nicht dargestellt.
* In Hintergrund-Tabs drosseln Browser Timer; ein Worker-Takt hält den Sequencer trotzdem stabil.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/data.js` | Voice-Liste, Skalen, Werkseinstellungen, LCD-Fonts |
| `js/synth.js` | Audio-Engine (Offline-Rendering + Echtzeit-Synthese, Drumkits, Effekte, TNW-Decoder) |
| `js/core.js` | Sequencer, sechs Modi, Blöcke, Funktionstasten, LED-Animationen, Interior-Uhr |
| `js/lcd.js` | 122 × 32 Punkt-LCD |
| `js/menu.js` | Menüsystem (Jog-Dial, OK/CANCEL) |
| `js/files.js` | SD-Karte, Backup, Recording/Wiedergabe, Interior, Demo |
| `js/midi.js` | Web-MIDI |
| `js/ui.js`, `css/tenori.css`, `index.html` | Gehäuse, Eingabe, Seitenpanel |
| `tools/bundle.py` | baut die Ein-Datei-Version |
| `Dockerfile`, `docker-compose*.yml`, `docker/` | Container (nginx) und optionales HTTPS über Caddy |
| `tests/` | Node-Test (Menüs, Sequencer) und Playwright-Smoke-Test |

Debug-Zugriff in der Browser-Konsole: `tenori.dev`, `tenori.synth`, `tenori.files`, `tenori.menu`.

## Entwicklung

Der Emulator ist reines HTML/CSS/JavaScript ohne Build-Schritt und ohne Laufzeit-Abhängigkeiten.

```bash
npm test
```

prüft ohne Browser alle Menüseiten, Funktionstasten-Anzeigen und den Sequencer (nur Node nötig).

```bash
npm install && npx playwright install chromium && npm run test:browser
```

startet einen Smoke-Test in Chromium (alle Modi, Menüs, Speichern, Recording, Demo-Song, Interior,
keine Konsolenfehler).

```bash
npm run build
```

erzeugt die Ein-Datei-Version `dist/tenori-on-emulator.html`.

Bei jedem Push laufen über GitHub Actions (`.github/workflows/test.yml`) beide Tests, der Test der
Ein-Datei-Version und ein Test gegen den gebauten Docker-Container.

## Veröffentlichen (GitHub Pages)

Der Workflow `.github/workflows/pages.yml` veröffentlicht den Emulator bei jedem Push auf `main`.
Einmalig unter *Settings → Pages → Build and deployment → Source* „GitHub Actions“ auswählen.
Die Ein-Datei-Version liegt danach zusätzlich unter `…/dist/tenori-on-emulator.html`.

## Lizenz

Code unter der [MIT-Lizenz](LICENSE). TENORI-ON ist eine Marke der Yamaha Corporation; dieses Projekt ist
weder mit Yamaha verbunden noch von Yamaha unterstützt.

## Quellen

* TENORI-ON Manual und Quick Guide (Yamaha)
* Pika Blue – TENORI-ON Firmware-Erweiterungen und User Voice Manager: <https://www.pika.blue>
