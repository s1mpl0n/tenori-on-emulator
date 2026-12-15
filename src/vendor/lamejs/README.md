# lamejs (third-party)

MP3 encoder used by the audio export (`src/js/audio-export.js`), loaded only when an MP3 is
requested. The single-file version (`npm run build`) carries it inline, followed by the licence text.

| | |
|---|---|
| Project | lamejs – pure JavaScript MP3 encoder, a port of [LAME](https://lame.sourceforge.io/) |
| Source | <https://github.com/zhuker/lamejs>, npm package `lamejs` 1.2.1 |
| File | `lame.all.js`, **unmodified** (SHA-256 `026bd88846040f357a937cd85821a48492a362eff0812cda734f23fca55fea3b`) |
| Licence | GNU Lesser General Public License v3 – [`COPYING.LESSER`](COPYING.LESSER), which builds on the GNU GPL v3 – [`COPYING`](COPYING); notes of the authors in [`LICENSE`](LICENSE) |

The rest of the emulator is MIT-licensed; the LGPL applies to the files in this folder only.

**Replacing the encoder:** any build that defines a global `lamejs.Mp3Encoder` with the lamejs API
(`new Mp3Encoder(channels, sampleRate, kbps)`, `encodeBuffer(left, right)`, `flush()`) can be dropped in
as `lame.all.js`; in the single-file version, replace the inlined `<script>` that starts with the
`lamejs 1.2.1` comment.
