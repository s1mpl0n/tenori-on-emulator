/* TENORI-ON Web Emulator – audio export: renders a recorded song to a WAV or MP3 file.
 *
 * A second, headless device replays the song. Its synth renders into an
 * OfflineAudioContext and a virtual clock drives the sequencer, the recorded
 * inputs and all timers, so a song renders faster than real time and without
 * dropouts, independent of the device on screen. Where the browser has
 * OfflineAudioContext.suspend() (Chrome, Edge, Safari) the song is fed in short
 * chunks while it renders; otherwise (Firefox) every note is scheduled first.
 * MP3 is encoded with lamejs (src/vendor/lamejs, LGPL-3.0), loaded on first use.
 */
'use strict';
(function (T) {
  const SR = 44100;             // output: 44.1 kHz, stereo, 16 bit
  const STEP_MS = 4;            // virtual clock resolution for inputs and timers
  const CHUNK = 128 * 172;      // frames per scheduling chunk (~0.5 s, whole render quanta)
  const LEAD_MS = 60;           // Files.playSong starts the song 60 ms after the call
  const TAIL_S = 4;             // room for note releases and the reverb tail
  const MAX_MIN = 10;           // longest song that can be exported (memory)
  const MP3_KBPS = 192;         // constant bit rate, joint stereo
  const LAME_SRC = 'vendor/lamejs/lame.all.js'; // relative to index.html; inlined in the single-file build

  /** Time source with timers that only moves when advance() is called. */
  class VirtualClock {
    constructor() { this.t = 0; this.q = []; this.n = 0; }
    now() { return this.t; }
    set(fn, ms) { const id = ++this.n; this.q.push({ id, at: this.t + Math.max(0, +ms || 0), fn }); return id; }
    clear(id) { if (id) this.q = this.q.filter((x) => x.id !== id); }
    advance(to) { // fire due timers in time order, then move to `to`
      for (;;) {
        let next = null;
        for (const x of this.q) if (x.at <= to && (!next || x.at < next.at)) next = x;
        if (!next) break;
        this.q.splice(this.q.indexOf(next), 1);
        this.t = Math.max(this.t, next.at); next.fn();
      }
      this.t = Math.max(this.t, to);
    }
  }

  const pause = () => new Promise((r) => setTimeout(r, 0));

  /**
   * Render a SONG file to an AudioBuffer.
   * env: the emulator on screen ({ synth, dev, files }) – voice cache, user voices,
   *      tuning and Pika Blue setting are taken from it.
   * opts.onProgress(0..1), opts.noSuspend (tests: force the Firefox path)
   * Resolves to { buffer, frames, device } – frames: length without the silent end;
   * device: the headless device after the song (tests compare its state).
   */
  async function renderSong(song, env, opts) {
    opts = opts || {};
    env = env || {};
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw Object.assign(new Error('OfflineAudioContext not supported'), { code: 'err.audioUnsupported' });
    if (!song || !song.init || !Array.isArray(song.ev)) throw Object.assign(new Error('Not a song'), { code: 'err.notSong' });
    const durMs = Math.max(0, +song.dur || 0);
    if (durMs > MAX_MIN * 60000) throw Object.assign(new Error('Song too long'), { code: 'err.audioTooLong', vars: { min: MAX_MIN } });

    const songEnd = (LEAD_MS + durMs) / 1000;
    const length = Math.ceil((songEnd + TAIL_S) * SR);
    const ctx = new OAC(2, length, SR);
    const clk = new VirtualClock();
    const synth = new T.Synth({ context: ctx, now: () => clk.t / 1000 });
    if (env.synth) synth.cache = env.synth.cache; // reuse voice buffers rendered for the live device
    synth.init();
    if (env.files) env.files.userData.forEach((u, i) => { if (u) synth.setUserSlot(i, u.tnw, u.name); });

    const dev = new T.Device(synth, { clock: clk, headless: true });
    const files = new T.Files(dev, { headless: true });
    new T.Menu(dev, files);            // function-button pages: jog turns recorded while L1–R5 were held
    if (env.dev) { dev.pika = env.dev.pika; dev.s.tuning = env.dev.s.tuning; }
    dev.power = true; dev.running = true;
    let ended = false, endMs = 0;
    files.playSong(song, '', { onEnd: () => { ended = true; endMs = clk.t; } });
    files.prefsBefore = null;          // keep the song's effects for the reverb tail
    dev.s.mute = false; dev.s.local = true; dev.applyAll();

    const drive = (toMs) => {
      while (!ended && clk.t < toMs) {
        clk.advance(Math.min(toMs, clk.t + STEP_MS));
        dev.schedule();                // sequencer (110 ms lookahead) and recorded inputs
        dev.runVq(clk.t);
      }
    };
    const totalMs = length / SR * 1000;

    if (typeof ctx.suspend === 'function' && !opts.noSuspend) {
      const at = (k) => k * CHUNK / SR;
      drive(at(1) * 1000);             // first chunk before rendering starts
      const plan = (k) => {
        if (ended || at(k) >= length / SR) return;
        ctx.suspend(at(k)).then(() => {
          drive(at(k + 1) * 1000);
          if (opts.onProgress) opts.onProgress(Math.min(1, at(k) / (length / SR)));
          plan(k + 1);
          ctx.resume();
        });
      };
      plan(1);
    } else {                           // no suspend(): schedule the whole song up front
      for (let t = 0; !ended && t < totalMs;) { t += 2000; drive(t); await pause(); }
    }
    const buffer = await ctx.startRendering();
    if (opts.onProgress) opts.onProgress(1);

    // cut the silence after the reverb tail, but never before the end of the song
    const minFrames = Math.min(length, Math.ceil(Math.max(songEnd, endMs / 1000) * SR));
    let last = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      for (let i = d.length - 1; i > last; i--) if (Math.abs(d[i]) > 1e-4) { last = i; break; }
    }
    const frames = Math.min(length, Math.max(minFrames, last + Math.round(0.05 * SR)));
    return { buffer, frames, device: dev };
  }

  const s16 = (x) => { x = Math.max(-1, Math.min(1, x)); return Math.round(x < 0 ? x * 0x8000 : x * 0x7FFF); };

  /** Encode the first `frames` frames of an AudioBuffer as a 16-bit PCM WAV file. */
  function toWav(buffer, frames) {
    frames = frames === undefined ? buffer.length : frames;
    const ch = buffer.numberOfChannels, sr = buffer.sampleRate, size = frames * ch * 2;
    const ab = new ArrayBuffer(44 + size), v = new DataView(ab);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + size, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, size, true);
    const data = [], out = new Int16Array(ab, 44);
    for (let c = 0; c < ch; c++) data.push(buffer.getChannelData(c));
    for (let i = 0, j = 0; i < frames; i++) {
      for (let c = 0; c < ch; c++) out[j++] = s16(data[c][i]);
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  /* ---------------- MP3 ---------------- */
  let lameP = null;
  function loadLame() { // the encoder is ~0.5 MB of script: load it only when an MP3 is wanted
    if (window.lamejs && window.lamejs.Mp3Encoder) return Promise.resolve(window.lamejs);
    if (!lameP) {
      lameP = new Promise((res, rej) => {
        const fail = () => { lameP = null; rej(Object.assign(new Error('MP3 encoder could not be loaded'), { code: 'err.mp3Load' })); };
        const el = document.createElement('script'); el.src = LAME_SRC;
        el.onload = () => (window.lamejs && window.lamejs.Mp3Encoder ? res(window.lamejs) : fail());
        el.onerror = fail;
        document.head.appendChild(el);
      });
    }
    return lameP;
  }

  // ID3v2.3 tag: title, artist (owner name, if set) and the encoding software
  function id3(meta) {
    const frames = [];
    const text = (id, str) => {
      if (!str) return;
      const b = [0]; for (const ch of String(str)) { const c = ch.codePointAt(0); b.push(c < 256 ? c : 63); } // ISO-8859-1
      const f = new Uint8Array(10 + b.length), v = new DataView(f.buffer);
      for (let i = 0; i < 4; i++) f[i] = id.charCodeAt(i);
      v.setUint32(4, b.length); f.set(b, 10); frames.push(f);
    };
    text('TIT2', meta.title); text('TPE1', meta.artist); text('TSSE', meta.software);
    const size = frames.reduce((n, f) => n + f.length, 0), tag = new Uint8Array(10 + size);
    tag.set([0x49, 0x44, 0x33, 3, 0, 0, (size >> 21) & 0x7F, (size >> 14) & 0x7F, (size >> 7) & 0x7F, size & 0x7F]);
    let o = 10; for (const f of frames) { tag.set(f, o); o += f.length; }
    return tag;
  }

  /** Encode the first `frames` frames of an AudioBuffer as MP3 (192 kbit/s CBR), in slices so the page stays responsive. */
  async function toMp3(buffer, frames, meta, onProgress) {
    const lame = await loadLame();
    const ch = Math.min(2, buffer.numberOfChannels), enc = new lame.Mp3Encoder(ch, buffer.sampleRate, MP3_KBPS);
    const L = buffer.getChannelData(0), R = ch > 1 ? buffer.getChannelData(1) : null;
    const B = 1152 * 8, l = new Int16Array(B), r = new Int16Array(B), parts = [id3(meta || {})];
    let t = performance.now();
    for (let i = 0; i < frames; i += B) {
      const n = Math.min(B, frames - i);
      for (let j = 0; j < n; j++) { l[j] = s16(L[i + j]); if (R) r[j] = s16(R[i + j]); }
      const out = R ? enc.encodeBuffer(l.subarray(0, n), r.subarray(0, n)) : enc.encodeBuffer(l.subarray(0, n));
      if (out.length) parts.push(out);
      if (performance.now() - t > 12) { if (onProgress) onProgress(i / frames); await pause(); t = performance.now(); }
    }
    const end = enc.flush(); if (end.length) parts.push(end);
    return new Blob(parts, { type: 'audio/mpeg' });
  }

  /**
   * Render a song and encode it. opts.format: 'wav' (default) or 'mp3'; opts.title, opts.artist
   * (MP3 tag); opts.onProgress(0..1) over rendering and encoding. Resolves to { blob, seconds, ext }.
   */
  async function exportSong(song, env, opts) {
    opts = opts || {};
    const mp3 = opts.format === 'mp3', prog = opts.onProgress || (() => {});
    if (mp3) await loadLame();         // fail early, before rendering
    const share = mp3 ? 0.7 : 1;       // rendering takes about 70 % of an MP3 export
    const r = await renderSong(song, env, { onProgress: (f) => prog(f * share), noSuspend: opts.noSuspend });
    const seconds = r.frames / SR;
    if (!mp3) return { blob: toWav(r.buffer, r.frames), seconds, ext: 'wav' };
    const meta = { title: opts.title, artist: opts.artist, software: 'TENORI-ON Web Emulator ' + (T.VERSION || '') };
    const blob = await toMp3(r.buffer, r.frames, meta, (f) => prog(share + f * (1 - share)));
    prog(1);
    return { blob, seconds, ext: 'mp3' };
  }

  T.AudioExport = { renderSong, exportSong, toWav, toMp3, loadLame, VirtualClock, SAMPLE_RATE: SR, MAX_MINUTES: MAX_MIN, MP3_KBPS };
})(window.TNR);
