# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Audio export: songs on the virtual SD card can be saved as WAV files (44.1 kHz, 16 bit, stereo) with the
  new **WAV** button in the side panel. A second, invisible device replays the song into an
  `OfflineAudioContext`, driven by a virtual clock: faster than real time, without dropouts, and independent
  of the device on screen. Songs up to 10 minutes; the reverb tail is kept, trailing silence is cut.
- MP3 export (192 kbit/s, stereo, ID3 tag with song title) with the **MP3** button next to WAV. Encoder:
  [lamejs](https://github.com/zhuker/lamejs) 1.2.1, unmodified in `src/vendor/lamejs/` (LGPL-3.0), loaded only
  when needed; the single-file version carries it inline and is therefore about 950 KB.
- App icon: favicon, home-screen icon for iOS and Android and a web app manifest (linked over http(s) only);
  the single-file version carries the icons inline. `npm run icons` regenerates them.
- "Use of AI" section in the README: how the project is developed with Claude and how AI-assisted
  commits are marked.

### Changed
- The SD card list in the side panel labels the JSON download as **JSON**.
- Device, file and menu timing goes through an exchangeable clock (`T.REAL_CLOCK`), so the sequencer can
  also run on virtual time.
- Maintainer (s1mpl0n) named in `LICENSE` and `package.json`.
- GitHub Actions updated to their Node 24 versions (checkout v7, setup-node v7, configure-pages v6,
  upload-pages-artifact v5, deploy-pages v5); CI runs on Node.js 24.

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

[Unreleased]: ../../compare/v0.1.1...HEAD
[0.1.1]: ../../compare/v0.1.0...v0.1.1
[0.1.0]: ../../releases/tag/v0.1.0
