# TENORI-ON Web-Emulator

[English](README.md) · **Deutsch**

Ein inoffizieller, vollständig im Browser laufender Nachbau des TENORI-ON – mit 16 × 16 LED-Matrix,
16 Layern, allen sechs Performance-Modi, 16 Blöcken, LCD-Menüs, Song-Recording, Interior-Uhr,
virtueller SD-Karte, Web-MIDI und User-Voices im TNW-Format. Grundlage sind das *TENORI-ON Manual*
und der *Quick Guide*; die Erweiterungen der Pika-Blue-Firmware lassen sich optional zuschalten.

> Fan-Projekt zu Lern- und Archivzwecken, nicht mit Yamaha verbunden. TENORI-ON ist eine Marke der
> Yamaha Corporation. Es sind keine Original-Samples oder Firmware-Teile enthalten.

![TENORI-ON Web-Emulator](docs/screenshot.png)

## Inhalt

* [Schnellstart](#schnellstart)
* [Auf dem eigenen Server (Docker)](#auf-dem-eigenen-server-docker)
* [Bedienung](#bedienung)
* [Was nachgebildet ist](#was-nachgebildet-ist)
* [Klänge und Pika Blue](#klänge-und-pika-blue)
* [Bekannte Grenzen](#bekannte-grenzen)
* [Projektaufbau](#projektaufbau)
* [Entwicklung](#entwicklung)
* [Einsatz von KI](#einsatz-von-ki)
* [Lizenz](#lizenz)

## Schnellstart

* **Online:** Nach Aktivierung von GitHub Pages (siehe [Veröffentlichen auf GitHub Pages](#veröffentlichen-auf-github-pages))
  läuft der Emulator unter `https://<benutzer>.github.io/<repository>/`.
* **Lokal ohne Server:** `src/index.html` in Chrome, Edge, Firefox oder Safari öffnen (Doppelklick genügt).
* **Lokal mit Server** (empfohlen für Web-MIDI):

  ```bash
  npm run serve
  ```

  und `http://localhost:8000` aufrufen. Nötig ist nur Node.js, kein `npm install`.
* **Eine Datei:** An jedem [Release](../../releases) hängt `tenori-on-emulator-<version>.html`, eine eigenständige
  Seite, die sich beliebig kopieren und offline öffnen lässt (lokal erzeugt sie `npm run build`).

Eingeschaltet wird mit dem **STANDBY/ON**-Schalter unter dem Gerät (oder einfach aufs Gerät tippen). Der Browser
erlaubt Ton erst nach dieser ersten Interaktion. Das Seitenpanel gibt es auf Englisch und Deutsch (Umschalter EN/DE
oben); das Gerät selbst – LCD und Menüs – ist wie das Original englisch.

## Auf dem eigenen Server (Docker)

Der Emulator ist eine rein statische Webseite. Das mitgelieferte Image liefert sie mit nginx aus
(ohne Root-Rechte, schreibgeschütztes Dateisystem, Healthcheck, gzip). Nötig sind nur Docker und Docker Compose.

```bash
git clone https://github.com/<benutzer>/<repository>.git tenori-on-emulator
```

```bash
cd tenori-on-emulator/docker
```

```bash
docker compose up -d --build
```

Danach im Browser `http://<server-ip>:8080` öffnen. Einen anderen Port stellst du in `docker/compose.yaml`
links bei `ports` ein (z. B. `"8090:8080"`).

**Aktualisieren:**

```bash
git pull && docker compose up -d --build
```

**Wo liegen die Daten?** Nicht auf dem Server: Gespeicherte Songs, Blöcke, *Save As Default* und User-Voices
landen im Browser des jeweiligen Geräts (IndexedDB). Zwischen Geräten überträgst du sie über Export/Import im
Seitenpanel. Der Container braucht deshalb kein Volume und kein Backup.

### HTTPS und Web-MIDI

Über `http://<server-ip>` funktioniert alles außer Web-MIDI – Browser bieten MIDI nur auf sicheren Seiten an
(HTTPS oder `localhost`). Möglichkeiten:

* **Vorhandener Reverse-Proxy** (Nginx Proxy Manager, Traefik, Caddy …): auf `tenori-on:8080`
  bzw. `<server-ip>:8080` weiterleiten.
* **Mitgelieferter Caddy** mit eigener lokaler Zertifizierungsstelle: `docker/.env` anlegen mit
  `TENORI_HOST=<IP oder Hostname des Servers>`, dann im Ordner `docker/`

  ```bash
  docker compose -f compose.yaml -f compose.https.yaml up -d --build
  ```

  und `https://<TENORI_HOST>:8443` öffnen. Damit der Browser nicht warnt, das Root-Zertifikat von Caddy
  exportieren und auf den Geräten als vertrauenswürdig installieren:

  ```bash
  docker cp tenori-on-caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
  ```

* **Nur zum Ausprobieren in Chrome:** unter `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
  die Adresse `http://<server-ip>:8080` eintragen.

Web-MIDI gibt es in Chromium-basierten Browsern und Firefox, nicht in Safari.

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

## Was nachgebildet ist

Alles folgt dem TENORI-ON Manual; Seitenangaben stehen im Quellcode.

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

**Audio-Export** – Die Knöpfe **WAV** und **MP3** neben einem Song im Seitenpanel (*Virtuelle SD-Karte*)
rendern ihn als Audiodatei: WAV mit 44,1 kHz, 16 Bit, Stereo (verlustfrei, etwa 10 MB pro Minute) oder MP3 mit
192 kbit/s (etwa 1,4 MB pro Minute, mit dem Songnamen als Titel-Tag). Ein unsichtbares zweites Gerät spielt den
Song dafür in virtueller Zeit in einen `OfflineAudioContext`. Der Export ist so schneller als Echtzeit und frei
von Aussetzern, und das Gerät auf dem Bildschirm spielt weiter. Songs bis 10 Minuten; der Nachhall bleibt
erhalten. Blöcke exportierst du, indem du sie vorher als Song aufnimmst (*Main menu → 9 Recording menu*).

**Speicher** – *Save As Default* (Blöcke und Layer-Einstellungen) und automatische Sicherung
(Preferences, Effekte, Interior, Owner Name) wie in der Backup-Tabelle des Manuals; virtuelle SD-Karte in IndexedDB
mit JSON-Export/-Import.

**MIDI** – Web-MIDI-Out (Layer = Kanal, Noten, Clock, Start/Stop), MIDI-In spielt die interne Klangerzeugung
(inkl. Volume/Pan/Programmwechsel) und dient als Clock-Quelle im SLAVE-Betrieb.

Alle Werkseinstellungen (Voices, Animationen, Lautstärke 96, Tempo 75, Hall HALL1, Alarm 00:00 …) entsprechen den
Tabellen auf den Seiten 39–41 des Manuals.

## Klänge und Pika Blue

Für die internen TENORI-ON-Voices gibt es keine frei verfügbaren Aufnahmen – auch Pika Blue stellt keine
bereit. Alle 253 Voices und 14 Drumkits werden deshalb anhand ihrer Namen und Kategorien des Manuals
synthetisch nachempfunden (FM, Modal-/Mallet-Synthese, Karplus-Strong, Chip-Wellen, Pads mit Filter-/LFO-Verläufen,
Drum-Synthese) und mit Hall/Chorus nach den Effekt-Typen des Geräts versehen. Sie klingen „im Geist“ des Originals,
aber nicht identisch.

Von Pika Blue übernommen:

* **TNW-Format** der User-Voices (Dekodierung inkl. Korrekturtabelle, 16 Slots, Grundton je Slot und
  Tasten-→Slot-Zuordnung). Die Korrekturtabelle für die Samples stammt aus dem Pika-Blue Voice Manager, und der
  Import ist bit-genau gegen dessen Encoder getestet. Eigene `.tnw`-Dateien lassen sich so direkt in User1–3 laden.
* **Firmware-Erweiterungen** (Schalter im Seitenpanel): zusätzliche Skalen, erweiterte Loop-Speeds (¼ … 16)
  und zusätzliche Animationsformen.

## Bekannte Grenzen

* Klangfarben sind Annäherungen (siehe oben); Master Tuning wirkt wie am Original nicht auf User-Voices.
* Dateien der virtuellen SD-Karte verwenden ein eigenes JSON-Format; originale `.tns`/Block-Dateien vom Gerät
  können nicht gelesen werden (nur `.tnw` wird importiert).
* Die Rückseite des Geräts (durchscheinende LEDs) wird nicht dargestellt.
* In Hintergrund-Tabs drosseln Browser Timer; ein Worker-Takt hält den Sequencer trotzdem stabil.
* Der Audio-Export rendert nur Songs (max. 10 Minuten). Der Random-Modus und Voices mit Zufallsanteil klingen
  bei jeder Wiedergabe etwas anders; die Datei ist also keine bitgenaue Kopie dessen, was beim Aufnehmen zu
  hören war.

## Projektaufbau

```
├── src/                  der Emulator – src/index.html öffnen
│   ├── index.html        Gerät und Seitenpanel
│   ├── css/tenori.css    Gehäuse, LEDs, Panel
│   ├── icons/            Favicon und Homescreen-Icons (erzeugt von npm run icons)
│   ├── manifest.webmanifest  Web-App-Manifest (Name und Icon auf dem Homescreen)
│   ├── vendor/lamejs/    MP3-Encoder (Fremdcode, LGPL-3.0, unverändert)
│   └── js/
│       ├── data.js       Voice-Liste, Skalen, Werkseinstellungen, LCD-Fonts
│       ├── i18n.js       Oberflächentexte (Englisch / Deutsch)
│       ├── synth.js      Audio-Engine (Offline-Rendering + Echtzeit-Synthese, Drumkits, Effekte, TNW-Decoder)
│       ├── core.js       Sequencer, sechs Modi, Blöcke, Funktionstasten, LED-Animationen, Interior-Uhr
│       ├── lcd.js        122 × 32 Punkt-LCD
│       ├── menu.js       Menüsystem (Jog-Dial, OK/CANCEL)
│       ├── files.js      SD-Karte, Backup, Recording/Wiedergabe, Interior-Modus, Demo
│       ├── audio-export.js  Song → WAV/MP3 (unsichtbares Gerät, virtuelle Uhr, OfflineAudioContext)
│       ├── midi.js       Web-MIDI
│       └── ui.js         Darstellung, Maus-/Touch-/Tastatureingabe, Seitenpanel
├── docker/               Dockerfile, nginx-Konfiguration, Compose-Dateien, optional Caddy (HTTPS)
├── scripts/              build.js (Ein-Datei-Version), serve.js (lokaler Server), icons.js (App-Icons)
├── tests/                Node-Tests (Menüs, Sequencer, Oberflächentexte) und Playwright-Smoke-Test
├── docs/                 Screenshot
└── .github/workflows/    CI-Tests, GitHub-Pages-Veröffentlichung, Releases
```

Debug-Zugriff in der Browser-Konsole: `tenori.dev`, `tenori.synth`, `tenori.files`, `tenori.menu`.

## Entwicklung

Der Emulator ist reines HTML/CSS/JavaScript ohne Build-Schritt und ohne Laufzeit-Abhängigkeiten. Die Skripte sind
klassische `<script>`-Dateien mit gemeinsamem Namensraum `window.TNR`; `src/index.html` läuft daher auch per `file://`.

```bash
npm test
```

prüft ohne Browser alle Menüseiten, Funktionstasten-Anzeigen, den Sequencer und die Oberflächentexte (nur Node.js nötig).

```bash
npm install && npx playwright install chromium && npm run test:browser
```

startet einen Smoke-Test in Chromium (alle Modi, Menüs, Speichern, Recording, WAV-/MP3-Export, Demo-Song,
Interior, keine Konsolenfehler).

```bash
npm run build
```

erzeugt die Ein-Datei-Version `dist/tenori-on-emulator.html`.

Bei jedem Push laufen über GitHub Actions (`.github/workflows/test.yml`) beide Tests, der Test der
Ein-Datei-Version und ein Test gegen den gebauten Docker-Container.

### Mitmachen

Issues und Pull Requests sind willkommen. Bitte vorher `npm test` und `npm run test:browser` ausführen.
Neue Oberflächentexte gehören in beiden Sprachen nach `src/js/i18n.js`.

### Neue Version veröffentlichen

Änderungen stehen in [CHANGELOG.md](CHANGELOG.md). Für eine neue Version: Versionsnummer in `package.json`,
`package-lock.json` und `T.VERSION` in `src/js/data.js` erhöhen (`npm test` prüft, dass sie übereinstimmen),
Abschnitt im Changelog ergänzen, committen, dann taggen und pushen:

```bash
git tag -a v0.1.2 -m "Version 0.1.2" && git push origin main v0.1.2
```

Der Workflow `.github/workflows/release.yml` legt daraufhin das GitHub-Release an – mit dem Changelog-Abschnitt
als Beschreibung und der Ein-Datei-Version als Anhang.

### Veröffentlichen auf GitHub Pages

Der Workflow `.github/workflows/pages.yml` veröffentlicht den Emulator bei jedem Push auf `main`.
Einmalig unter *Settings → Pages → Build and deployment → Source* „GitHub Actions“ auswählen.
Die Ein-Datei-Version liegt danach zusätzlich unter `…/dist/tenori-on-emulator.html`.

## Einsatz von KI

Dieses Projekt wird von [s1mpl0n](https://github.com/s1mpl0n) betreut und mit Hilfe von
[Claude](https://www.anthropic.com/claude) entwickelt, einem KI-Programmierassistenten von Anthropic. Der größte
Teil von Code und Dokumentation wurde von Claude geschrieben – auf Grundlage des TENORI-ON Manuals, des Quick Guides
und der Pika-Blue-Dokumentation; s1mpl0n gibt Ziele und Richtung vor, prüft die Änderungen und veröffentlicht sie.

Die Historie zeigt das offen: Die ersten Commits stammen von Claude als Autor, spätere vom Maintainer mit dem
Vermerk `Co-Authored-By: Claude`, wann immer KI beteiligt war.

## Lizenz

Code unter der [MIT-Lizenz](LICENSE). Ausnahme: Der MP3-Encoder in `src/vendor/lamejs/`
([lamejs](https://github.com/zhuker/lamejs), eine JavaScript-Portierung von [LAME](https://lame.sourceforge.io/))
ist Fremdcode unter der GNU LGPL v3 und unverändert enthalten; siehe die [README](src/vendor/lamejs/README.md)
dort. TENORI-ON ist eine Marke der Yamaha Corporation; dieses Projekt ist weder mit Yamaha verbunden noch von
Yamaha unterstützt.

## Quellen

* TENORI-ON Manual und Quick Guide (Yamaha)
* Pika Blue – TENORI-ON Firmware-Erweiterungen und User Voice Manager: <https://www.pika.blue>
  (TNW-Format, Korrekturtabelle, Beschreibungen der Firmware-Erweiterungen). Vielen Dank!
