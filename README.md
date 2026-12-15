# TENORI-ON Web Emulator

**English** · [Deutsch](README.de.md)

An unofficial recreation of the TENORI-ON that runs entirely in the browser: 16 × 16 LED matrix,
16 layers, all six performance modes, 16 blocks, LCD menus, song recording, Interior clock,
a virtual SD card, Web MIDI and user voices in TNW format. It is based on the *TENORI-ON Manual* and
the *Quick Guide*; the extensions of the Pika Blue firmware can be switched on optionally.

> Fan project for learning and archival purposes, not affiliated with Yamaha. TENORI-ON is a trademark
> of Yamaha Corporation. No original samples or firmware code are included.

![TENORI-ON Web Emulator](docs/screenshot.png)

## Contents

* [Quick start](#quick-start)
* [Self-hosting with Docker](#self-hosting-with-docker)
* [Controls](#controls)
* [What is emulated](#what-is-emulated)
* [Sounds and Pika Blue](#sounds-and-pika-blue)
* [Known limitations](#known-limitations)
* [Project structure](#project-structure)
* [Development](#development)
* [Use of AI](#use-of-ai)
* [License](#license)

## Quick start

* **Online:** once GitHub Pages is enabled (see [Publishing on GitHub Pages](#publishing-on-github-pages)),
  the emulator runs at `https://<user>.github.io/<repository>/`.
* **Locally without a server:** open `src/index.html` in Chrome, Edge, Firefox or Safari (a double-click is enough).
* **Locally with a server** (recommended for Web MIDI):

  ```bash
  npm run serve
  ```

  and open `http://localhost:8000`. Only Node.js is needed, no `npm install`.
* **Single file:** every [release](../../releases) has `tenori-on-emulator-<version>.html` attached, a
  self-contained page that can be copied anywhere and opened offline (`npm run build` creates it locally).

Switch the device on with the **STANDBY/ON** switch below it (or just tap the device). Browsers only allow
audio after this first interaction. The side panel is available in English and German (EN/DE switch at the top);
the device itself – LCD and menus – is in English, as on the original.

## Self-hosting with Docker

The emulator is a purely static web page. The included image serves it with nginx (unprivileged,
read-only file system, health check, gzip). All you need is Docker with Docker Compose.

```bash
git clone https://github.com/<user>/<repository>.git tenori-on-emulator
```

```bash
cd tenori-on-emulator/docker
```

```bash
docker compose up -d --build
```

Then open `http://<server-ip>:8080`. To use a different port, change the left-hand side of `ports`
in `docker/compose.yaml` (e.g. `"8090:8080"`).

**Update:**

```bash
git pull && docker compose up -d --build
```

**Where is the data stored?** Not on the server: saved songs, blocks, *Save As Default* and user voices
are kept in the browser of each device (IndexedDB). Use export/import in the side panel to move them between
devices. The container therefore needs no volume and no backup.

### HTTPS and Web MIDI

Everything works over `http://<server-ip>` except Web MIDI: browsers only offer MIDI on secure pages
(HTTPS or `localhost`). Options:

* **An existing reverse proxy** (Nginx Proxy Manager, Traefik, Caddy …): forward to `tenori-on:8080`
  or `<server-ip>:8080`.
* **The included Caddy** with its own local certificate authority: create `docker/.env` containing
  `TENORI_HOST=<IP or host name of the server>`, then run inside `docker/`

  ```bash
  docker compose -f compose.yaml -f compose.https.yaml up -d --build
  ```

  and open `https://<TENORI_HOST>:8443`. To avoid certificate warnings, export Caddy's root certificate and
  install it as trusted on your devices:

  ```bash
  docker cp tenori-on-caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
  ```

* **Just for trying it out in Chrome:** add `http://<server-ip>:8080` under
  `chrome://flags/#unsafely-treat-insecure-origin-as-secure`.

Web MIDI is available in Chromium-based browsers and Firefox, not in Safari.

## Controls

| Hardware | Mouse / touch | Keyboard |
|---|---|---|
| LED matrix | click, hold, drag; multi-touch | – |
| L1–L5 | hold (Shift-click / right-click, or the "latch" option in the panel) | hold `1`–`5` |
| R1–R5 | as above | hold `6`–`0` |
| CLEAR | tap = layer, hold 1 s = all blocks | `Delete` / `Backspace` |
| OK / CANCEL | buttons below the matrix | `Enter` / `Space`, `Esc` |
| Jog dial | mouse wheel over the dial or LCD, drag vertically | `↑` `↓` (`←` `→`) |
| Name entry | jog dial + OK | type directly, `Backspace`, `Enter` |

## What is emulated

Everything follows the TENORI-ON Manual; page references are given in the source code.

**Performance modes** – layers 1–7 *Score* (running light, holding longer than the push sensitivity sets or
removes notes, loop indicator, repositioning while stopped), 8–11 *Random* (the light travels between up to
64 points, rotation by a circular gesture with L4, double tap / hold stops it), 12–13 *Draw* (finger movements
are recorded as a loop, quantised to ¼ step), 14 *Bounce* (drop height = repeat interval, sound at the bottom),
15 *Push* (holding longer than 1 s latches, block changes retrigger), 16 *Solo* (row = repeat rate,
quantize, swiping changes the pitch).

**Function buttons** – L1 Instrument (256 voices: 253 presets, 14 drum kits, 3 user voices), L2 Sound Length,
L3 Octave, L4 Loop Point / Rotation, L5 Loop Speed, R1 Layer, R2 Tempo, R3 Transpose, R4 Volume (all layers),
R5 Block including copying via the three brightness levels.

**LCD and menus** – status display (layer/mode, block, instrument, time, START/STOP) and all nine main menus:
1 Play (Hardware Volume, Master Tempo/Scale/Transpose/Loop Speed/Loop Point, Reset Loop Timing, Mute),
2 Layer (Instrument, Volume, Loop Speed, Sound Length, Panpot, Animation), 3 Edit (copy and clear block/layer,
Clear/Reset All Blocks, each with UNDO), 4 Preference (Quantize, Push Sensitivity, Master Tuning, Local Control,
Synchronize, Loop Indicator), 5 File (Song, All Blocks, Current Block, Current Layer, All Settings, Samplings –
Load/Save/Rename/Delete/Info, overwrite confirmation, name entry), 6 Effect (reverb/chorus type and parameter),
7 Interior (Start, Type, Saver, Time Signal, Alarm, custom signal/alarm blocks, Clock Adjust), 8 System
(Save As Default, SD Format, Owner Name, Version Check, Factory Reset), 9 Recording.

**Interior mode** – clock on the matrix (hours/minutes as digits, a seconds dot running around the 60 edge LEDs,
an expanding square), demo song or random songs from the SD card, clock + song combined, screen saver
(Interior / Power Save) after an adjustable time, hourly time signal (8 s) and alarm (48 s).

**Song recording** – every LED, function button and CLEAR action is recorded in real time and played back
faithfully; the demo song is such a recording itself.

**Audio export** – the **WAV** and **MP3** buttons next to a song in the side panel (*Virtual SD card*) render
it as an audio file: WAV with 44.1 kHz, 16 bit, stereo (lossless, about 10 MB per minute) or MP3 with
192 kbit/s (about 1.4 MB per minute, with the song name as title tag). An invisible second device replays the
song on virtual time into an `OfflineAudioContext`, so the export is faster than real time and free of
dropouts; the device on screen keeps playing. Songs up to 10 minutes; the reverb tail is kept. To export
blocks, record them as a song first (*Main menu → 9 Recording menu*).

**Memory** – *Save As Default* (blocks and layer settings) and automatic backup (preferences, effects, Interior,
owner name) as listed in the backup table of the manual; virtual SD card in IndexedDB with JSON export/import.

**MIDI** – Web MIDI out (layer = channel, notes, clock, start/stop); MIDI in plays the internal tone generator
(including volume, pan and program change) and serves as the clock source in SLAVE mode.

All factory defaults (voices, animations, volume 96, tempo 75, HALL1 reverb, alarm 00:00 …) match the
tables on pages 39–41 of the manual.

## Sounds and Pika Blue

There are no freely available recordings of the internal TENORI-ON voices, and Pika Blue does not provide any
either. All 253 voices and 14 drum kits are therefore synthesised from their names and categories in the
manual (FM, modal/mallet synthesis, Karplus-Strong, chip waveforms, pads with filter/LFO movement, drum synthesis)
and run through reverb/chorus modelled on the device's effect types. They sound *in the spirit* of the original,
not identical to it.

Taken from Pika Blue:

* **TNW format** of the user voices (decoding including the correction table, 16 slots, root note per slot and
  key → slot allocation). The sample correction table comes from the Pika Blue Voice Manager, and the importer
  is tested bit-exact against its encoder, so your own `.tnw` files can be loaded straight into User1–3.
* **Firmware extensions** (switch in the side panel): additional scales, extended loop speeds (¼ … 16) and
  additional animation shapes.

## Known limitations

* Voices are approximations (see above); as on the original, Master Tuning does not affect user voices.
* Files on the virtual SD card use their own JSON format; original `.tns`/block files from the device cannot be
  read (only `.tnw` is imported).
* The back of the device (LEDs shining through) is not shown.
* Browsers throttle timers in background tabs; a worker-based clock keeps the sequencer stable anyway.
* The audio export renders songs only (max. 10 minutes). Random mode and the voices with random components
  sound slightly different on every playback, so the file is not a bit-exact copy of what was heard while
  recording.

## Project structure

```
├── src/                  the emulator – open src/index.html
│   ├── index.html        device markup and side panel
│   ├── css/tenori.css    housing, LEDs, panel
│   ├── icons/            favicon and home-screen icons (generated by npm run icons)
│   ├── manifest.webmanifest  web app manifest (name and icon when added to a home screen)
│   ├── vendor/lamejs/    MP3 encoder (third-party, LGPL-3.0, unmodified)
│   └── js/
│       ├── data.js       voice list, scales, factory defaults, LCD fonts
│       ├── i18n.js       interface texts (English / German)
│       ├── synth.js      audio engine (offline rendering + realtime synthesis, drum kits, effects, TNW decoder)
│       ├── core.js       sequencer, six modes, blocks, function buttons, LED animations, Interior clock
│       ├── lcd.js        122 × 32 dot LCD
│       ├── menu.js       menu system (jog dial, OK/CANCEL)
│       ├── files.js      SD card, backup, recording/playback, Interior mode, demo material
│       ├── audio-export.js  song → WAV/MP3 (headless device, virtual clock, OfflineAudioContext)
│       ├── midi.js       Web MIDI
│       └── ui.js         rendering, pointer/touch/keyboard input, side panel
├── docker/               Dockerfile, nginx config, Compose files, optional Caddy (HTTPS)
├── scripts/              build.js (single-file version), serve.js (local server), icons.js (app icons)
├── tests/                Node tests (menus, sequencer, interface texts) and Playwright smoke test
├── docs/                 screenshot
└── .github/workflows/    CI tests, GitHub Pages deployment, releases
```

For debugging, the browser console exposes `tenori.dev`, `tenori.synth`, `tenori.files` and `tenori.menu`.

## Development

The emulator is plain HTML/CSS/JavaScript with no build step and no runtime dependencies. The scripts are
classic `<script>` files sharing the `window.TNR` namespace, so `src/index.html` also works from `file://`.

```bash
npm test
```

checks every menu page, every function button display, the sequencer and the interface texts without a browser (Node.js only).

```bash
npm install && npx playwright install chromium && npm run test:browser
```

runs a smoke test in Chromium (all modes, menus, saving, recording, WAV/MP3 export, demo song, Interior mode,
no console errors).

```bash
npm run build
```

creates the single-file version `dist/tenori-on-emulator.html`.

On every push, GitHub Actions (`.github/workflows/test.yml`) runs both tests, tests the single-file version and
the built Docker container.

### Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run test:browser` before submitting.
New interface texts go into `src/js/i18n.js` in both languages.

### Releasing

Changes are listed in [CHANGELOG.md](CHANGELOG.md). For a new version: raise the version in `package.json`,
`package-lock.json` and `T.VERSION` in `src/js/data.js` (`npm test` checks that they match), add a section to
the changelog, commit, then tag and push:

```bash
git tag -a v0.1.2 -m "Version 0.1.2" && git push origin main v0.1.2
```

The workflow `.github/workflows/release.yml` then creates the GitHub release with the changelog section as
notes and the single-file version attached.

### Publishing on GitHub Pages

The workflow `.github/workflows/pages.yml` publishes the emulator on every push to `main`. Enable it once under
*Settings → Pages → Build and deployment → Source* by selecting "GitHub Actions". The single-file version is then
also available at `…/dist/tenori-on-emulator.html`.

## Use of AI

This project is maintained by [s1mpl0n](https://github.com/s1mpl0n) and developed with the help of
[Claude](https://www.anthropic.com/claude), an AI coding assistant by Anthropic. Most of the code and
documentation was written by Claude, based on the TENORI-ON Manual, the Quick Guide and the Pika Blue
documentation; s1mpl0n sets the goals and direction, reviews the changes and publishes them.

The history shows this openly: the first commits are authored by Claude, later ones by the maintainer
with a `Co-Authored-By: Claude` trailer whenever AI was involved.

## License

Code under the [MIT License](LICENSE). Exception: the MP3 encoder in `src/vendor/lamejs/`
([lamejs](https://github.com/zhuker/lamejs), a JavaScript port of [LAME](https://lame.sourceforge.io/)) is
third-party code under the GNU LGPL v3 and is included unmodified; see the
[README](src/vendor/lamejs/README.md) there. TENORI-ON is a trademark of Yamaha Corporation; this project is
neither affiliated with nor endorsed by Yamaha.

## Sources

* TENORI-ON Manual and Quick Guide (Yamaha)
* Pika Blue – TENORI-ON firmware extensions and User Voice Manager: <https://www.pika.blue>
  (TNW format, correction table, descriptions of the firmware extensions). Many thanks!
