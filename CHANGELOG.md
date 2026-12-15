# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.2] – 2026-12-15

Songs can now be exported as audio files (WAV and MP3). The release also brings an app icon, CI on
Node.js 24 and notes on the maintainer and on the use of AI. It consists of the five commits made since
0.1.1 plus the release commit; they are listed at the end of this section.

### Added
- Audio export as **WAV** (44.1 kHz, 16 bit, stereo): new button next to each song in the side panel
  (*Virtual SD card*). A second, invisible device replays the song into an `OfflineAudioContext`, driven by
  a virtual clock: faster than real time, without dropouts, and independent of the device on screen. Songs
  up to 10 minutes; the reverb tail is kept, trailing silence is cut. Chrome, Edge and Safari feed the song
  in chunks while it renders (`OfflineAudioContext.suspend()`); Firefox schedules all notes first.
- Audio export as **MP3** (192 kbit/s, stereo) with an ID3 tag: song name as title, owner name as artist
  (if set), encoder software. Encoder: [lamejs](https://github.com/zhuker/lamejs) 1.2.1, a JavaScript port
  of LAME, unmodified in `src/vendor/lamejs/` with the LGPL-3.0 and GPL-3.0 texts and a README (origin,
  checksum, how to replace it). It is loaded on the first MP3 export only.
- Progress display on the export button, messages when an export starts, ends or fails (English/German).
- App icon: favicon, home-screen icon for iOS and Android and a web app manifest (linked over http(s)
  only). `npm run icons` (`scripts/icons.js`) regenerates the icons in `src/icons/`.
- "Use of AI" / "Einsatz von KI" section in `README.md` and `README.de.md`: how the project is developed
  with Claude and how AI-assisted commits are marked.

### Changed
- Side panel, SD card list: songs have the buttons WAV, MP3 and JSON; the JSON download (formerly
  "Export") is labelled **JSON**, and tooltips describe each format. The panel footer credits lamejs/LAME
  and their licence.
- The single-file version (`npm run build`) also inlines the icons and the MP3 encoder with its licence
  text; it grows from about 250 KB (0.1.1) to about 950 KB.
- Docker (nginx) and `npm run serve` deliver `manifest.webmanifest` as `application/manifest+json`.
- Internals: timing in device, files and menus goes through an exchangeable clock (`T.REAL_CLOCK`);
  `Device` and `Files` accept a `headless` option, `Synth` can render into a given `OfflineAudioContext`,
  and `Files.read()` returns the data of an SD card file.
- Browser smoke test: additionally checks the icons and the web app manifest, the WAV and MP3 files, and
  that the export replay ends in the state the recording ended in.
- `LICENSE`: maintainer (s1mpl0n) in the copyright line, note on the LGPL-licensed MP3 encoder;
  `package.json`: `author` field.
- GitHub Actions updated to their Node 24 versions (checkout v7, setup-node v7, configure-pages v6,
  upload-pages-artifact v5, deploy-pages v5); CI runs on Node.js 24.

### Commits in this release
In order, as listed by `git log v0.1.1..v0.1.2`:
1. `CI: update GitHub Actions to Node 24 versions` – workflows on Node 24.
2. `Docs: add "Use of AI" section, name the maintainer` – READMEs, `LICENSE`, `package.json`.
3. `Add app icon: favicon, home-screen icons and web app manifest` – icons, manifest, build, nginx, tests.
4. `Add audio export: render songs as WAV files` – exchangeable clock, headless device, WAV export, tests.
5. `Add MP3 export (lamejs)` – MP3 export, vendored encoder with licence texts, tests.
6. `Release 0.1.2` – version number and this changelog section.

## [0.1.1] – 2026-12-08

### Added
- English/German interface: side panel, tooltips and messages, with an EN/DE switch
  (follows the browser language, choice is remembered). LCD and menus stay English as on the original.
- English `README.md` and German `README.de.md`.
- `npm run serve`: small local web server (Node.js only), e.g. for Web MIDI on `localhost`.
- Test for the interface texts (`tests/i18n-test.js`); the version shown on the LCD is checked against `package.json`.
- Release workflow: pushing a `v*` tag creates a GitHub release with the single-file version attached.
- `CHANGELOG.md`, `.gitattributes`, `package-lock.json` (CI uses `npm ci`).

### Changed
- New folder layout: the emulator lives in `src/`, everything Docker-related in `docker/`,
  build and dev scripts in `scripts/`.
- The single-file build is now a Node.js script (`npm run build`); Python is no longer needed.
- Docker is started from the `docker/` folder (`cd docker && docker compose up -d --build`);
  the optional HTTPS setup reads `TENORI_HOST` from `docker/.env`.
- All comments in Docker, nginx and workflow files are now in English; the TNW decoder is documented
  in more detail, including the origin of the correction table (Pika Blue Voice Manager).
- The LCD start screen and *System → Version Check* show the real version number.

### Fixed
- Factory default of the alarm time is 00:00 (was 07:00), as listed in the manual.
- *System → Version Check*: the Pika Blue line no longer runs off the edge of the LCD.

### Upgrading a Docker installation from an earlier checkout
The Compose files moved to `docker/`. Stop the old container once from the repository root
(`docker compose down`), then `git pull` and start it again with `cd docker && docker compose up -d --build`.

## [0.1.0] – 2026-12-08

First public version: TENORI-ON emulator with 16 × 16 LED matrix, 16 layers, all six performance modes,
16 blocks, LCD menus, song recording, Interior mode, virtual SD card, Web MIDI, TNW user voices and
optional Pika Blue firmware extensions, plus tests and GitHub workflows. (Its `package.json` still carried
the placeholder version 1.0.0.)

[Unreleased]: ../../compare/v0.1.2...HEAD
[0.1.2]: ../../compare/v0.1.1...v0.1.2
[0.1.1]: ../../compare/v0.1.0...v0.1.1
[0.1.0]: ../../releases/tag/v0.1.0
