/* TENORI-ON Web Emulator – device core
 * State (16 blocks x 16 layers), sequencer clock (96 PPQ), the six performance
 * modes, function buttons [L1]-[L5]/[R1]-[R5], CLEAR, light animations and the
 * LED matrix composition. Behaviour follows the TENORI-ON Manual (Yamaha 2007).
 */
'use strict';
(function (T) {
  const PPQ = 96;
  const LV = { OFF: 0, DIM: 0.22, MID: 0.5, ON: 0.82, FULL: 1 };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const I = (x, y) => y * 16 + x;
  const SOLO_MULT = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192]; // top row -> row 1
  const ROT_CLOCKS = [384, 288, 192, 96, 72, 48, 24, 12];
  const LATCH_MS = 1000; // Push mode: hold longer than this and the note keeps sounding

  /* ------------------------------------------------------------------ */
  function newLayer(l) {
    const d = { octave: 0, len: 100, speed: l === 13 ? 8 : 4, top: 0, end: 15 };
    switch (T.MODE_OF_LAYER[l]) {
      case 'Score': d.grid = new Uint8Array(256); break;
      case 'Random': d.pts = []; break;
      case 'Draw': d.ev = []; break;
      case 'Bounce': d.balls = new Array(16).fill(0); break;
      case 'Push': d.latch = []; break;
      default: break;
    }
    return d;
  }
  function cloneLayer(d) {
    const c = { octave: d.octave, len: d.len, speed: d.speed, top: d.top, end: d.end };
    if (d.grid) c.grid = new Uint8Array(d.grid);
    if (d.pts) c.pts = d.pts.map((p) => ({ x: p.x, y: p.y }));
    if (d.ev) c.ev = d.ev.map((e) => ({ t: e.t, x: e.x, y: e.y }));
    if (d.balls) c.balls = d.balls.slice();
    if (d.latch) c.latch = d.latch.map((p) => ({ x: p.x, y: p.y }));
    return c;
  }
  function layerHasNotes(d) {
    if (d.grid) return d.grid.some((v) => v);
    if (d.pts) return d.pts.length > 0;
    if (d.ev) return d.ev.length > 0;
    if (d.balls) return d.balls.some((v) => v);
    if (d.latch) return d.latch.length > 0;
    return false;
  }
  function clearLayerNotes(d) {
    if (d.grid) d.grid.fill(0);
    if (d.pts) d.pts.length = 0;
    if (d.ev) d.ev.length = 0;
    if (d.balls) d.balls.fill(0);
    if (d.latch) d.latch.length = 0;
  }
  T.newLayer = newLayer; T.cloneLayer = cloneLayer; T.layerHasNotes = layerHasNotes;

  function defaultState() {
    return {
      blocks: Array.from({ length: 16 }, () => ({ layers: Array.from({ length: 16 }, (_, l) => newLayer(l)) })),
      lc: Array.from({ length: 16 }, (_, l) => ({
        voice: T.DEFAULT_VOICES[l], vol: 96, pan: 0,
        anim: { type: T.DEFAULT_ANIM[l][0], size: T.DEFAULT_ANIM[l][1], dir: T.DEFAULT_ANIM[l][2] },
        rot: { dir: 0, clocks: 96 },
      })),
      tempo: 75, transpose: 0, scale: 'Ionian', hwVol: 96, masterVol: 96, mute: false,
      quantize: true, pushSens: 120, tuning: 0, local: true, sync: 'MASTER', loopInd: true,
      revType: 'HALL1', revParam: 40, choType: 'NO EFFECT', choParam: 0,
      interior: { type: 'Song(DEMO)', saver: 'Interior', saverTime: 10, timeSig: false, alarm: false, alarmH: 0, alarmM: 0, clockOffset: 0 },
      owner: 'No Name',
      curLayer: 0, curBlock: 0,
    };
  }
  T.defaultState = defaultState;

  /* ================================================================== */
  // performance.now()-based time source with timers; see Device(synth, { clock })
  T.REAL_CLOCK = {
    now: () => performance.now(),
    set: (fn, ms) => setTimeout(fn, ms),
    clear: (h) => clearTimeout(h),
  };

  class Device {
    // opts.clock: time source and timers (default: the real clock). The audio export
    // passes a virtual clock to run a second, headless device faster than real time.
    constructor(synth, opts) {
      opts = opts || {};
      this.clk = opts.clock || T.REAL_CLOCK;
      this.headless = !!opts.headless; // no LED output: visual stamps are dropped
      this.synth = synth;
      this.s = defaultState();
      this.pika = false;          // Pika Blue firmware extensions
      this.power = false;
      this.running = true;
      this.clock = 0; this.free = 0; this.nextTick = 0;
      this.led = new Float32Array(256);
      this.glow = new Float32Array(256);
      this.stamps = []; this.vq = [];
      this.fnStack = []; this.fnState = {};
      this.press = new Map();      // pointer id -> press info
      this.lastInput = this.clk.now();
      this.listeners = [];
      this.midiOut = null;
      this.overlay = null;        // transient full-matrix animation (clear, startup)
      this.interior = null;
      this.resetRuntime();
    }
    on(fn) { this.listeners.push(fn); }
    emit(what) { this.listeners.forEach((f) => f(what)); }

    /* ------------------------- accessors ------------------------- */
    get cl() { return this.s.curLayer; }
    get cb() { return this.s.curBlock; }
    L(l, b) { return this.s.blocks[b === undefined ? this.s.curBlock : b].layers[l]; }
    mode(l) { return T.MODE_OF_LAYER[l === undefined ? this.s.curLayer : l]; }
    scaleNotes() { return T.SCALES[this.s.scale] || T.SCALES.Ionian; }
    secPerClock() { return 60 / (this.s.tempo * PPQ); }
    audioToPerf(t) { return this.clk.now() + (t - this.synth.now()) * 1000; }

    resetRuntime() {
      this.rt = Array.from({ length: 16 }, () => ({
        lastStep: -1, col: 15, vis: -1, from: 0, k: 0, light: null, prevPos: -1e-6,
        ph: new Int32Array(16), bvis: new Int8Array(16).fill(-1), rotStep: 0,
        held: new Map(), latched: new Map(), solo: new Map(),
      }));
      for (let l = 0; l < 16; l++) this.rt[l].col = this.L(l).end;
    }

    /* ------------------------- power ------------------------- */
    powerOn() {
      this.synth.init();
      this.power = true; this.running = true;
      this.applyAll();
      this.nextTick = this.synth.now() + 0.05;
      this.resetTiming();
      this.startup = this.clk.now();
      this.prewarmAll();
      this.emit('power');
    }
    powerOff() {
      this.power = false; this.synth.allOff();
      this.rt.forEach((r) => { r.latched.clear(); r.solo.clear(); r.held.clear(); });
      this.emit('power');
    }
    applyAll() {
      const s = this.s, sy = this.synth;
      for (let l = 0; l < 16; l++) { sy.setLayerVolume(l, s.lc[l].vol); sy.setLayerPan(l, s.lc[l].pan); }
      sy.setMaster(s.hwVol, s.masterVol, s.mute); sy.setReverb(s.revType, s.revParam);
      sy.setChorus(s.choType, s.choParam); sy.setTuning(s.tuning);
    }
    prewarmAll() { for (let l = 0; l < 16; l++) this.prewarmLayer(l); }
    prewarmLayer(l) {
      if (!this.synth.ready) return;
      const sc = this.scaleNotes(), L = this.L(l), notes = [];
      for (let r = 0; r < 16; r++) notes.push(sc[r] + 12 * L.octave + this.s.transpose);
      this.synth.prewarm(this.s.lc[l].voice, notes);
    }

    /* ------------------------- setters (used by menus) ------------------------- */
    setVoice(l, v) {
      const prevUser = T.isUser(this.s.lc[l].voice);
      this.s.lc[l].voice = clamp(v, 0, 255);
      const nowUser = T.isUser(this.s.lc[l].voice);
      if (nowUser && !prevUser) this.s.blocks.forEach((b) => { b.layers[l].len = 1000; });
      if (!nowUser && prevUser) this.s.blocks.forEach((b) => { b.layers[l].len = 100; });
      this.prewarmLayer(l); this.emit('voice');
    }
    setVolume(l, v) { this.s.lc[l].vol = clamp(Math.round(v), 0, 127); this.synth.setLayerVolume(l, this.s.lc[l].vol); }
    setPan(l, p) { this.s.lc[l].pan = clamp(Math.round(p), -64, 63); this.synth.setLayerPan(l, this.s.lc[l].pan); }
    setMasterVol(v) { this.s.masterVol = clamp(Math.round(v), 0, 127); this.applyMaster(); }
    setHwVol(v) { this.s.hwVol = clamp(Math.round(v), 0, 127); this.applyMaster(); }
    setMute(m) { this.s.mute = !!m; this.applyMaster(); }
    applyMaster() { this.synth.setMaster(this.s.hwVol, this.s.masterVol, this.s.mute); }
    setTempo(b) { this.s.tempo = clamp(Math.round(b), 40, 240); }
    setTranspose(t) { this.s.transpose = clamp(Math.round(t), -7, 8); this.prewarmAll(); }
    setScale(n) { this.s.scale = n; this.prewarmAll(); }
    setOctave(l, o) { this.L(l).octave = clamp(Math.round(o), -5, 5); this.prewarmLayer(l); }
    setLen(l, ms) { this.L(l).len = clamp(Math.round(ms / 10) * 10, 10, 9990); }
    speeds() { return this.pika ? T.LOOP_SPEEDS_PIKA : T.LOOP_SPEEDS; }
    setSpeed(l, sp) { this.L(l).speed = sp; this.rt[l].lastStep = Math.floor(this.clock * sp / PPQ) - 1; }
    setMasterSpeed(sp) { for (let b = 0; b < 16; b++) for (let l = 0; l < 16; l++) this.s.blocks[b].layers[l].speed = sp; this.rt.forEach((r, l) => { r.lastStep = Math.floor(this.clock * sp / PPQ) - 1; }); }
    setLoop(l, top, end) { const L = this.L(l); L.top = clamp(top, 0, 15); L.end = clamp(Math.max(end, L.top), 0, 15); }
    setMasterLoop(top, end) { for (let b = 0; b < 16; b++) for (let l = 0; l < 7; l++) { const L = this.s.blocks[b].layers[l]; L.top = top; L.end = Math.max(end, top); } }
    setLayer(l) { this.s.curLayer = clamp(l, 0, 15); this.emit('layer'); }
    setFx() { const s = this.s; this.synth.setReverb(s.revType, s.revParam); this.synth.setChorus(s.choType, s.choParam); }

    /* ------------------------- timing ------------------------- */
    resetTiming() {
      this.clock = 0;
      for (let l = 0; l < 16; l++) {
        const r = this.rt[l]; r.lastStep = -1; r.col = this.L(l).end; r.from = 0; r.k = 0; r.prevPos = -1e-6; r.ph.fill(0); r.vis = -1;
      }
    }
    toggleRun() {
      this.running = !this.running;
      if (this.midiOut && this.s.sync === 'MASTER') this.midiOut.send([this.running ? 0xFB : 0xFC]);
      this.emit('run');
    }
    schedule() {
      if (!this.power || !this.synth.ready) return;
      const now = this.synth.now();
      if (this.s.sync === 'SLAVE' && this.midiIn) { this.pollSong(); return; }
      if (this.nextTick < now - 0.25) this.nextTick = now + 0.02;
      const ahead = now + 0.11;
      let guard = 0;
      while (this.nextTick < ahead && guard++ < 2000) { this.tick(this.nextTick); this.nextTick += this.secPerClock(); }
      this.pollSong();
    }
    pollSong() { if (this.files) this.files.poll(); }
    midiClock(t) { for (let i = 0; i < 4; i++) this.tick(t + i * 0.001); } // one MIDI clock = 4 internal ticks
    tick(t) {
      this.free++;
      this.tickSolo(t);
      if (this.running) {
        const B = this.s.blocks[this.s.curBlock];
        for (let l = 0; l < 16; l++) {
          const L = B.layers[l], r = this.rt[l], m = T.MODE_OF_LAYER[l];
          if (m === 'Draw') { this.tickDraw(l, L, r, t); continue; }
          if (m === 'Push' || m === 'Solo') continue;
          const st = Math.floor(this.clock * L.speed / PPQ);
          if (st !== r.lastStep) {
            r.lastStep = st;
            if (m === 'Score') this.stepScore(l, L, r, t);
            else if (m === 'Random') this.stepRandom(l, L, r, t);
            else if (m === 'Bounce') this.stepBounce(l, L, r, t);
          }
          if (m === 'Random') { const rot = this.s.lc[l].rot; if (rot.dir && this.clock % rot.clocks === 0 && this.clock > 0) r.rotStep += rot.dir; }
        }
        if (this.midiOut && this.s.sync === 'MASTER' && this.clock % 4 === 0) this.midiOut.send([0xF8], this.audioToPerf(t));
        this.clock++;
      }
    }

    /* ------------------------- notes ------------------------- */
    keyFor(l, pos) {
      const v = this.s.lc[l].voice;
      if (T.isKit(v)) return pos;
      return this.scaleNotes()[pos] + 12 * this.L(l).octave + this.s.transpose;
    }
    play(l, pos, x, y, t, opts) {
      opts = opts || {};
      const L = this.L(l), lc = this.s.lc[l], key = this.keyFor(l, pos);
      const gate = opts.gate === undefined ? L.len / 1000 : opts.gate;
      let h = null;
      if (this.s.local) h = this.synth.play(l, lc.voice, key, t, gate, opts.vel === undefined ? 0.8 : opts.vel);
      if (this.midiOut) {
        const k = T.isKit(lc.voice) ? 36 + pos : clamp(key, 0, 127), ts = this.audioToPerf(t);
        this.midiOut.send([0x90 | l, k, 100], ts);
        if (gate !== null) this.midiOut.send([0x80 | l, k, 0], ts + gate * 1000);
        else if (h) h.midi = [0x80 | l, k];
        else h = { midi: [0x80 | l, k], release() {}, kill() {} };
      }
      if (!opts.noAnim) this.animate(l, x, y, t);
      return h;
    }
    releaseNote(h, t) {
      if (!h) return;
      if (h.release) h.release(t);
      if (h.midi && this.midiOut) this.midiOut.send(h.midi, this.audioToPerf(t));
    }

    /* ------------------------- Score ------------------------- */
    stepScore(l, L, r, t) {
      let c = r.col + 1; if (c > L.end || c < L.top) c = L.top; r.col = c;
      for (let y = 0; y < 16; y++) if (L.grid[I(c, y)]) this.play(l, y, c, y, t);
      this.vqPush(t, () => { r.vis = c; });
    }
    /* ------------------------- Random ------------------------- */
    rotPts(l, b) {
      const L = this.L(l, b), r = this.rt[l], pts = L.pts;
      if (!r.rotStep || !pts.length) return pts;
      let cx = 0, cy = 0; pts.forEach((p) => { cx += p.x; cy += p.y; }); cx /= pts.length; cy /= pts.length;
      const a = r.rotStep * Math.PI / 16, ca = Math.cos(a), sa = Math.sin(a);
      return pts.map((p) => ({
        x: clamp(Math.round(cx + (p.x - cx) * ca - (p.y - cy) * sa), 0, 15),
        y: clamp(Math.round(cy + (p.x - cx) * sa + (p.y - cy) * ca), 0, 15),
      }));
    }
    stepRandom(l, L, r, t) {
      const P = this.rotPts(l), n = P.length;
      if (!n) { this.vqPush(t, () => { r.light = null; }); return; }
      if (r.from >= n) { r.from = 0; r.k = 0; }
      const to = (r.from + 1) % n, a = P[r.from], b = P[to];
      const len = Math.max(1, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      r.k++;
      let light;
      if (r.k >= len) { r.k = 0; r.from = to; light = { x: b.x, y: b.y }; this.play(l, b.y, b.x, b.y, t); }
      else light = { x: Math.round(a.x + (b.x - a.x) * r.k / len), y: Math.round(a.y + (b.y - a.y) * r.k / len) };
      this.vqPush(t, () => { r.light = light; });
    }
    stopRotation(l) {
      const r = this.rt[l]; if (r.rotStep) { const P = this.rotPts(l); this.L(l).pts = P; }
      r.rotStep = 0; this.s.lc[l].rot.dir = 0; this.emit('rot');
    }
    /* ------------------------- Draw ------------------------- */
    drawPos(L) { return (this.clock * L.speed / PPQ) % 16; }
    tickDraw(l, L, r, t) {
      const pos = this.drawPos(L), prev = r.prevPos; r.prevPos = pos;
      if (!L.ev.length) return;
      const loop = Math.floor(this.clock * L.speed / PPQ / 16);
      for (const e of L.ev) {
        const hit = prev <= pos ? (e.t > prev && e.t <= pos) : (e.t > prev || e.t <= pos);
        if (hit && e._lp !== loop) { e._lp = loop; this.play(l, e.y, e.x, e.y, t); }
      }
    }
    drawRecord(l, x, y) {
      const L = this.L(l), pos = this.drawPos(L);
      let tq = Math.round(pos * 4) / 4; if (tq >= 16) tq -= 16;
      const loop = Math.floor(this.clock * L.speed / PPQ / 16);
      if (L.ev.some((e) => e.t === tq && e.x === x && e.y === y)) return;
      L.ev.push({ t: tq, x, y, _lp: tq >= pos ? loop : -1 });
      if (L.ev.length > 64) L.ev.shift();
    }
    /* ------------------------- Bounce ------------------------- */
    stepBounce(l, L, r, t) {
      for (let x = 0; x < 16; x++) {
        const h = L.balls[x]; if (!h) { if (r.bvis[x] !== -1) this.vqPush(t, () => { r.bvis[x] = -1; }); continue; }
        r.ph[x]++;
        const k = r.ph[x] % (2 * h), y = k <= h ? h - k : k - h;
        if (y === 0) this.play(l, x, x, 0, t);
        this.vqPush(t, () => { r.bvis[x] = y; });
      }
    }
    /* ------------------------- Push ------------------------- */
    pushStart(l, x, y, id) {
      const r = this.rt[l], key = x + ',' + y;
      if (r.latched.has(key)) { const e = r.latched.get(key); this.releaseNote(e.h, this.synth.now()); r.latched.delete(key); const L = this.L(l); L.latch = L.latch.filter((p) => p.x !== x || p.y !== y); return; }
      if (r.latched.size + r.held.size >= 64) return;
      const h = this.play(l, x, x, y, this.synth.now(), { gate: null, noAnim: true });
      r.held.set(id, { x, y, t0: this.clk.now(), h });
    }
    pushEnd(l, id) {
      const r = this.rt[l], e = r.held.get(id); if (!e) return; r.held.delete(id);
      if (this.clk.now() - e.t0 >= LATCH_MS) {
        const key = e.x + ',' + e.y; r.latched.set(key, e); this.L(l).latch.push({ x: e.x, y: e.y });
      } else this.releaseNote(e.h, this.synth.now());
    }
    pushRetrigger(l) { // block change: latched notes are retriggered
      const r = this.rt[l]; const now = this.synth.now();
      r.latched.forEach((e) => this.releaseNote(e.h, now)); r.latched.clear();
      for (const p of this.L(l).latch) {
        const h = this.play(l, p.x, p.x, p.y, now, { gate: null, noAnim: true });
        r.latched.set(p.x + ',' + p.y, { x: p.x, y: p.y, t0: this.clk.now() - LATCH_MS * 2, h });
      }
    }
    pushStopAll(l) { const r = this.rt[l], now = this.synth.now(); r.latched.forEach((e) => this.releaseNote(e.h, now)); r.held.forEach((e) => this.releaseNote(e.h, now)); r.latched.clear(); r.held.clear(); }
    /* ------------------------- Solo ------------------------- */
    soloInterval(l, y) { return SOLO_MULT[15 - y] * (PPQ / 2) / this.L(l).speed; }
    soloStart(l, x, y, id) {
      const r = this.rt[l]; const e = { x, y, next: 0, h: null };
      r.solo.set(id, e); this.soloFire(l, e, this.synth.now());
      if (y > 0) { const Iv = this.soloInterval(l, y), base = this.running ? this.clock : this.free; e.next = this.s.quantize ? (Math.floor(base / Iv) + 1) * Iv : base + Iv; e.base = this.running && this.s.quantize ? 'clock' : 'free'; }
    }
    soloFire(l, e, t) {
      const sus = T.isSustained(this.s.lc[l].voice);
      let gate = this.L(l).len / 1000;
      if (sus && e.y > 0) gate = Math.max(gate, this.soloInterval(l, e.y) * this.secPerClock() * 1.02);
      if (sus && e.y === 0) gate = null;
      if (e.h && sus) this.releaseNote(e.h, t);
      e.h = this.play(l, e.x, e.x, e.y, t, { gate, noAnim: true });
      this.soloFlash(l, e.x, e.y, t);
    }
    soloMove(l, id, x, y) {
      const r = this.rt[l], e = r.solo.get(id); if (!e) return;
      const nx = x !== e.x; e.x = x; e.y = y;
      if (nx) this.soloFire(l, e, this.synth.now());
    }
    soloEnd(l, id) { const r = this.rt[l], e = r.solo.get(id); if (!e) return; r.solo.delete(id); if (e.h && T.isSustained(this.s.lc[l].voice)) this.releaseNote(e.h, this.synth.now()); }
    tickSolo(t) {
      const l = 15, r = this.rt[l]; if (!r.solo.size) return;
      r.solo.forEach((e) => {
        if (e.y === 0) return;
        const c = e.base === 'clock' ? this.clock : this.free;
        if (e.base === 'clock' && !this.running) return;
        if (c >= e.next) { this.soloFire(l, e, t); const Iv = this.soloInterval(l, e.y); e.next = this.s.quantize ? (Math.floor(c / Iv) + 1) * Iv : c + Iv; }
      });
    }
    soloFlash(l, x, y, t) {
      if (this.headless) return;
      const t0 = this.audioToPerf(t);
      for (let yy = y; yy < 16; yy++) this.stamps.push({ t: t0 + (yy - y) * 22, cells: [I(x, yy)], lv: 1 - (yy - y) * 0.03, l });
    }

    /* ------------------------- animation ------------------------- */
    runVq(nowMs) { if (this.vq.length) { const keep = []; for (const q of this.vq) { if (q.t <= nowMs) q.fn(); else keep.push(q); } this.vq = keep; } }
    vqPush(t, fn) { this.vq.push({ t: this.audioToPerf(t), fn }); }
    ring(type, cx, cy, r) {
      const out = [], add = (x, y) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) out.push(I(x, y)); };
      if (r === 0) { add(cx, cy); return out; }
      switch (type) {
        case 'Circle': for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) if (Math.round(Math.hypot(x, y)) === r) add(cx + x, cy + y); break;
        case 'Square': for (let k = -r; k <= r; k++) { add(cx + k, cy - r); add(cx + k, cy + r); if (Math.abs(k) < r) { add(cx - r, cy + k); add(cx + r, cy + k); } } break;
        case 'Diamond': for (let k = 0; k < r; k++) { add(cx + k, cy + r - k); add(cx + r - k, cy - k); add(cx - k, cy - r + k); add(cx - r + k, cy + k); } break;
        case 'Cross': case 'ThinCross': add(cx + r, cy + r); add(cx - r, cy + r); add(cx + r, cy - r); add(cx - r, cy - r); break;
        case 'Plus': add(cx + r, cy); add(cx - r, cy); add(cx, cy + r); add(cx, cy - r); break;
        case 'V-Bar': add(cx, cy + r); add(cx, cy - r); break;
        case 'H-Bar': add(cx + r, cy); add(cx - r, cy); break;
        case 'Block': for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) add(cx + x, cy + y); break;
        case 'SpiralL': case 'SpiralR': { const a = (type === 'SpiralL' ? 1 : -1) * r * 0.9; add(Math.round(cx + Math.cos(a) * r * 0.7), Math.round(cy + Math.sin(a) * r * 0.7)); break; }
        case 'Heart': for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; const hx = 16 * Math.pow(Math.sin(a), 3), hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); add(Math.round(cx + hx * r / 16), Math.round(cy + hy * r / 16)); } break;
        case 'Firework': add(cx + r, cy); add(cx - r, cy); add(cx, cy + r); add(cx, cy - r); add(cx + r, cy + r); add(cx - r, cy + r); add(cx + r, cy - r); add(cx - r, cy - r); break;
        case 'Drop': add(cx, cy - r); break;
        default: break; // Simple
      }
      return out;
    }
    animate(l, x, y, t) {
      if (this.headless) return;
      const a = this.s.lc[l].anim, t0 = this.audioToPerf(t), RING = 42;
      this.stamps.push({ t: t0, cells: [I(x, y)], lv: 1, l });
      if (a.type === 'Simple' || a.dir === 'None' || T.MODE_OF_LAYER[l] === 'Bounce') return;
      const S = clamp(a.size, 1, 22);
      const seq = [];
      if (a.dir === 'Shrink') for (let r = S; r >= 1; r--) seq.push(r);
      else if (a.dir === 'Exp/Shr') { for (let r = 1; r <= S; r++) seq.push(r); for (let r = S - 1; r >= 1; r--) seq.push(r); }
      else for (let r = 1; r <= S; r++) seq.push(r);
      seq.forEach((r, k) => this.stamps.push({ t: t0 + (k + (a.dir === 'Shrink' ? 0 : 1)) * RING, cells: this.ring(a.type, x, y, r), lv: 0.62 - 0.3 * r / S, l }));
    }
    stampVisible(l) {
      const m = T.MODE_OF_LAYER[l];
      return (m === 'Score' || m === 'Random') ? true : l === this.s.curLayer;
    }
    flashAll(kind) { this.overlay = { kind, t0: this.clk.now() }; }

    /* ------------------------- block ops ------------------------- */
    switchBlock(b) {
      b = clamp(b, 0, 15); if (b === this.s.curBlock) return;
      const old = this.s.curBlock; this.s.curBlock = b;
      for (let l = 0; l < 16; l++) {
        const m = T.MODE_OF_LAYER[l], r = this.rt[l];
        if (m === 'Push') this.pushRetrigger(l);
        if (m === 'Random' || m === 'Bounce') {
          const A = this.s.blocks[old].layers[l], B = this.s.blocks[b].layers[l];
          const same = JSON.stringify(A.pts || A.balls) === JSON.stringify(B.pts || B.balls);
          if (!same) { r.from = 0; r.k = 0; r.ph.fill(0); r.light = null; r.bvis.fill(-1); }
        }
        if (m === 'Score' && (r.col > this.L(l).end || r.col < this.L(l).top)) r.col = this.L(l).end;
      }
      this.emit('block');
    }
    copyLayerTo(srcB, l, dstB) { this.s.blocks[dstB].layers[l] = cloneLayer(this.s.blocks[srcB].layers[l]); }
    copyBlockTo(srcB, dstB) { for (let l = 0; l < 16; l++) this.copyLayerTo(srcB, l, dstB); }
    clearLayer(l, b) {
      const L = this.L(l, b); clearLayerNotes(L);
      if (b === undefined || b === this.s.curBlock) { if (T.MODE_OF_LAYER[l] === 'Push') this.pushStopAll(l); this.rt[l].light = null; this.rt[l].bvis.fill(-1); }
    }
    clearBlock(b) { for (let l = 0; l < 16; l++) this.clearLayer(l, b); }
    clearAll() { for (let b = 0; b < 16; b++) this.clearBlock(b); }
    resetAllBlocks() {
      const keep = { tempo: 75 };
      this.synth.allOff();
      const d = defaultState();
      this.s.blocks = d.blocks; this.s.lc = d.lc; this.s.tempo = keep.tempo; this.s.transpose = 0; this.s.scale = 'Ionian';
      this.s.curLayer = 0; this.s.curBlock = 0; this.resetRuntime(); this.applyAll(); this.prewarmAll();
    }
    snapshotBlocks() { return this.s.blocks.map((b) => ({ layers: b.layers.map(cloneLayer) })); }
    restoreBlocks(bl) { this.s.blocks = bl.map((b) => ({ layers: b.layers.map(cloneLayer) })); for (let l = 0; l < 16; l++) if (T.MODE_OF_LAYER[l] === 'Push') this.pushRetrigger(l); }

    /* ================================================================== */
    /* Input – every physical action goes through here (also recorded)      */
    input(e, fromSong) {
      if (!this.power) return;
      this.lastInput = this.clk.now();
      if (this.interior && !fromSong) { // any operation leaves Interior / Power Save mode
        this.exitInterior();
        if (e.t === 'led' && e.a === 'down') this.swallowId = e.id;
        if (e.t === 'fn' && e.a === 'down') this.swallowFn = e.k;
        if (e.t === 'clear' && e.a === 'down') this.swallowClear = true;
        return;
      }
      if (e.t === 'led' && this.swallowId !== undefined && e.id === this.swallowId) { if (e.a === 'up') this.swallowId = undefined; return; }
      if (e.t === 'fn' && e.a === 'up' && this.swallowFn === e.k) { this.swallowFn = undefined; return; }
      if (e.t === 'clear' && e.a === 'up' && this.swallowClear) { this.swallowClear = false; return; }
      if (this.inputFilter && !fromSong && this.inputFilter(e)) return undefined;
      if (this.onInput && !fromSong) this.onInput(e);
      switch (e.t) {
        case 'led': return this.ledInput(e);
        case 'fn': return e.a === 'down' ? this.fnDown(e.k) : this.fnUp(e.k);
        case 'clear': return e.a === 'down' ? this.clearDown() : this.clearUp();
        default: if (this.menu) this.menu.key(e); return undefined;
      }
    }

    /* ------------------------- CLEAR ------------------------- */
    clearDown() {
      this.clearT0 = this.clk.now();
      this.clk.clear(this.clearTimer);
      this.clearTimer = this.clk.set(() => { this.clearAll(); this.pushStopAll(14); this.flashAll('clearAll'); this.clearLong = true; this.emit('clear'); }, 1000);
    }
    clearUp() {
      this.clk.clear(this.clearTimer);
      if (this.clearLong) { this.clearLong = false; return; }
      this.clearLayer(this.s.curLayer); this.flashAll('clear'); if (this.menu) this.menu.cancelUndo(); this.emit('clear');
    }

    /* ------------------------- function buttons ------------------------- */
    get fn() { return this.fnStack.length ? this.fnStack[this.fnStack.length - 1] : null; }
    fnDown(k) {
      if (this.fnStack.includes(k)) return;
      this.fnStack.push(k);
      if (k === 'R5') this.fnState.r5 = { sel: this.s.curBlock, level: 0 };
      if (k === 'L4' && this.mode() === 'Random') this.fnState.rot = { samples: [], taps: [] };
      if (this.menu) this.menu.fnPage(k);
      this.emit('fn');
    }
    fnUp(k) {
      this.fnStack = this.fnStack.filter((x) => x !== k);
      if (this.menu) this.menu.fnRelease(k);
      this.emit('fn');
    }
    fnLed(k, e) {
      const l = this.s.curLayer, x = e.x, y = e.y, L = this.L(l), m = this.mode();
      const isNew = e.a === 'down' || e.cellChanged;
      switch (k) {
        case 'L1':
          if (isNew) { this.setVoice(l, y * 16 + x); if (m !== 'Push') this.preview(l); }
          break;
        case 'L2': if (m !== 'Push') this.setLen(l, T.LEN_COLS[x]); break;
        case 'L3': if (y >= 2 && y <= 12) this.setOctave(l, y - 7); break;
        case 'L4':
          if (m === 'Score') { if (y >= 8) this.setLoop(l, x, Math.max(L.end, x)); else this.setLoop(l, L.top, Math.max(x, L.top)); }
          else if (m === 'Random') this.rotGesture(e);
          break;
        case 'L5': { const sp = this.speeds(); if (m !== 'Push' && x < sp.length) this.setSpeed(l, sp[x]); break; }
        case 'R1': this.setLayer(y); break;
        case 'R2': this.setTempo(T.TEMPO_COLS[x]); break;
        case 'R3': this.setTranspose(y - 7); break;
        case 'R4': this.setVolume(y, T.VOL_COLS[x]); break;
        case 'R5': {
          const st = this.fnState.r5; if (!isNew) break;
          if (e.a === 'down' && x === st.sel && y === 0) { st.level = (st.level + 1) % 3; break; }
          if (st.level === 0 || e.a !== 'down') { this.switchBlock(x); st.sel = x; }
          else {
            if (st.level === 1) this.copyLayerTo(st.sel, l, x); else this.copyBlockTo(st.sel, x);
            this.switchBlock(x); st.sel = x; st.level = 0;
          }
          break;
        }
        default: break;
      }
      this.emit('param');
    }
    preview(l) { if (this.synth.ready) { this.play(l, 7, 7, 7, this.synth.now(), { gate: 0.3, noAnim: true }); } }
    rotGesture(e) {
      const st = this.fnState.rot, l = this.s.curLayer; if (!st) return;
      const now = this.clk.now();
      if (e.a === 'down') {
        const last = st.taps[st.taps.length - 1];
        if (last && now - last.t < 400 && last.x === e.x && last.y === e.y) { this.stopRotation(l); st.taps = []; return; }
        st.taps.push({ t: now, x: e.x, y: e.y }); st.samples = [];
        st.holdTimer = this.clk.set(() => { if (st.samples.length < 3) this.stopRotation(l); }, 700);
      }
      if (e.a === 'up') { this.clk.clear(st.holdTimer); return; }
      const pts = this.L(l).pts; if (pts.length < 2) return;
      let cx = 0, cy = 0; pts.forEach((p) => { cx += p.x; cy += p.y; }); cx /= pts.length; cy /= pts.length;
      const ang = Math.atan2(e.fy - cy, e.fx - cx);
      const s = st.samples;
      if (s.length) { let d = ang - s[s.length - 1].a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s.push({ t: now, a0: ang, a: s[s.length - 1].a + d }); }
      else s.push({ t: now, a0: ang, a: 0 });
      if (s.length > 2) this.clk.clear(st.holdTimer);
      while (s.length > 2 && now - s[0].t > 600) s.shift();
      const tot = s[s.length - 1].a - s[0].a, dt = (s[s.length - 1].t - s[0].t) / 1000;
      if (Math.abs(tot) > Math.PI / 3 && dt > 0.08) {
        const w = Math.abs(tot) / dt, secPerStep = (Math.PI / 16) / w, clocks = secPerStep / this.secPerClock();
        let best = ROT_CLOCKS[0]; ROT_CLOCKS.forEach((c) => { if (Math.abs(Math.log(c / clocks)) < Math.abs(Math.log(best / clocks))) best = c; });
        this.s.lc[l].rot = { dir: Math.sign(tot), clocks: best }; this.emit('rot');
      }
    }

    /* ------------------------- LED buttons ------------------------- */
    ledInput(e) {
      // track cell changes per pointer
      const p = this.press.get(e.id);
      if (e.a === 'down') this.press.set(e.id, { x: e.x, y: e.y });
      else if (p) { e.cellChanged = p.x !== e.x || p.y !== e.y; if (e.a === 'move' && !e.cellChanged && !(this.fn === 'L4' && this.mode() === 'Random')) return; p.x = e.x; p.y = e.y; }
      if (e.a === 'up') this.press.delete(e.id);
      if (this.fn) return this.fnLed(this.fn, e);
      if (this.menu && this.menu.led(e)) return undefined;
      return this.modeLed(e, p);
    }
    modeLed(e, prev) {
      const l = this.s.curLayer, m = T.MODE_OF_LAYER[l], r = this.rt[l], now = this.synth.now();
      const x = e.x, y = e.y;
      switch (m) {
        case 'Score': case 'Random': {
          const endHold = () => { const h = r.held.get(e.id); if (h) { this.clk.clear(h.timer); r.held.delete(e.id); } };
          if (e.a === 'up') { endHold(); return; }
          endHold();
          if (m === 'Random' && this.s.lc[l].rot.dir) { // rotation active: a long press stops it
            r.held.set(e.id, { timer: this.clk.set(() => this.stopRotation(l), Math.max(400, this.s.pushSens * 3)) });
            return;
          }
          this.play(l, y, x, y, now, { noAnim: false });
          if (m === 'Score' && !this.running && e.a === 'down') { r.col = x - 1 < L0(this, l) ? this.L(l).end : x - 1; r.vis = x; }
          const timer = this.clk.set(() => this.toggleNote(l, x, y), this.s.pushSens);
          r.held.set(e.id, { timer });
          return;
        }
        case 'Draw':
          if (e.a === 'up') return;
          this.play(l, y, x, y, now); this.drawRecord(l, x, y); return;
        case 'Bounce':
          if (e.a === 'up') return;
          { const L = this.L(l); L.balls[x] = y; r.ph[x] = 0; r.bvis[x] = y ? y : -1; }
          return;
        case 'Push':
          if (e.a === 'down') this.pushStart(l, x, y, e.id);
          else if (e.a === 'move') { const h = r.held.get(e.id); if (h && h.x !== x) { this.pushEnd(l, e.id); this.pushStart(l, x, y, e.id); } else if (h) { h.y = y; } }
          else this.pushEnd(l, e.id);
          return;
        case 'Solo':
          if (e.a === 'down') this.soloStart(l, x, y, e.id);
          else if (e.a === 'move') this.soloMove(l, e.id, x, y);
          else this.soloEnd(l, e.id);
          return;
        default: return;
      }
    }
    toggleNote(l, x, y) {
      const L = this.L(l);
      if (T.MODE_OF_LAYER[l] === 'Score') { L.grid[I(x, y)] ^= 1; }
      else {
        const i = L.pts.findIndex((p) => p.x === x && p.y === y);
        if (i >= 0) { L.pts.splice(i, 1); const r = this.rt[l]; if (r.from >= L.pts.length) { r.from = 0; r.k = 0; } }
        else if (L.pts.length < 64) { L.pts.push({ x, y }); if (L.pts.length === 1) { this.rt[l].from = 0; this.rt[l].k = 0; } }
      }
      this.emit('notes');
    }

    /* ================================================================== */
    /* LED matrix composition                                              */
    frame(nowMs) {
      const out = this.led; out.fill(0);
      if (!this.power) return out;
      // visual queue & stamps
      this.runVq(nowMs);
      const dtf = this.lastFrame ? Math.min(100, nowMs - this.lastFrame) : 16; this.lastFrame = nowMs;
      const dec = Math.exp(-dtf / 95);
      for (let i = 0; i < 256; i++) this.glow[i] *= dec;
      if (this.stamps.length) {
        const keep = [];
        for (const s of this.stamps) {
          if (s.t <= nowMs) { if (nowMs - s.t < 250 && this.stampVisible(s.l)) for (const c of s.cells) this.glow[c] = Math.max(this.glow[c], s.lv); }
          else keep.push(s);
        }
        this.stamps = keep.length > 4000 ? keep.slice(-4000) : keep;
      }
      if (this.startup && nowMs - this.startup < 1800) { this.renderStartup(out, (nowMs - this.startup) / 1800); return out; }
      if (this.interior) { this.renderInterior(out, nowMs); return out; }
      const fn = this.fn;
      if (fn) this.renderFn(fn, out);
      else if (this.menu && this.menu.leds(out)) { /* menu page drew */ }
      else this.renderLayer(out, nowMs);
      if (this.overlay) {
        const k = (nowMs - this.overlay.t0) / (this.overlay.kind === 'clearAll' ? 700 : 350);
        if (k >= 1) this.overlay = null;
        else if (this.overlay.kind === 'clearAll') { const r = k * 12; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.abs(Math.hypot(x - 7.5, y - 7.5) - r); if (d < 1.2) out[I(x, y)] = Math.max(out[I(x, y)], 1 - k); } }
        else { const col = Math.floor(k * 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (x === col || x === col - 1) out[I(x, y)] = Math.max(out[I(x, y)], 0.7 * (1 - k)); }
      }
      return out;
    }
    renderLayer(out, nowMs) {
      const l = this.s.curLayer, L = this.L(l), r = this.rt[l], m = T.MODE_OF_LAYER[l];
      switch (m) {
        case 'Score':
          for (let i = 0; i < 256; i++) if (L.grid[i]) out[i] = LV.ON * 0.85;
          if (this.s.loopInd && r.vis >= 0) for (const yy of [0, 5, 10, 15]) out[I(r.vis, yy)] = Math.max(out[I(r.vis, yy)], LV.MID * 0.8);
          break;
        case 'Random':
          for (const p of this.rotPts(l)) out[I(p.x, p.y)] = LV.ON * 0.8;
          if (r.light) out[I(r.light.x, r.light.y)] = LV.FULL;
          break;
        case 'Draw':
          for (const e of L.ev) out[I(e.x, e.y)] = Math.max(out[I(e.x, e.y)], 0.12);
          break;
        case 'Bounce':
          for (let x = 0; x < 16; x++) if (L.balls[x] && r.bvis[x] >= 0) out[I(x, r.bvis[x])] = LV.FULL;
          break;
        case 'Push': {
          const draw = (e, held) => {
            const age = (nowMs - e.t0) / 1000, grow = Math.min(1, age / (LATCH_MS / 1000));
            const R = 2 + Math.round(3 * grow), ph = (nowMs / 600) % 1, rr = held || age > 1 ? Math.round(ph * R) : 0;
            const lv = 0.35 + 0.6 * grow;
            out[I(e.x, e.y)] = LV.FULL;
            if (rr > 0) { const a = this.ring('Circle', e.x, e.y, rr); const v = lv * (1 - (rr - 1) / (R + 1) * 0.6); a.forEach((c) => { out[c] = Math.max(out[c], v); }); }
          };
          r.held.forEach((e) => draw(e, true)); r.latched.forEach((e) => draw(e, false));
          break;
        }
        case 'Solo':
          r.solo.forEach((e) => { out[I(e.x, e.y)] = LV.FULL; });
          break;
        default: break;
      }
      for (let i = 0; i < 256; i++) if (this.glow[i] > out[i]) out[i] = this.glow[i];
    }
    renderFn(k, out) {
      const l = this.s.curLayer, L = this.L(l), m = this.mode();
      const row = (y, v) => { for (let x = 0; x < 16; x++) out[I(x, y)] = Math.max(out[I(x, y)], v); };
      const col = (x, v, y0 = 0, y1 = 15) => { for (let y = y0; y <= y1; y++) out[I(x, y)] = Math.max(out[I(x, y)], v); };
      switch (k) {
        case 'L1': { const v = this.s.lc[l].voice, vy = Math.floor(v / 16), vx = v % 16; row(vy, LV.MID); col(vx, LV.MID); out[I(vx, vy)] = LV.FULL; break; }
        case 'L2': if (m !== 'Push') col(T.lenToCol(L.len), LV.ON); break;
        case 'L3': row(7 + L.octave, LV.ON); break;
        case 'L4':
          if (m === 'Score') { col(L.top, LV.ON, 8, 15); col(L.end, LV.ON, 0, 7); }
          else if (m === 'Random') this.renderLayer(out, this.clk.now());
          break;
        case 'L5': { if (m === 'Push') break; const i = this.speeds().indexOf(L.speed); col(i < 0 ? 2 : i, LV.ON); break; }
        case 'R1': row(l, LV.ON); break;
        case 'R2': col(T.tempoToCol(this.s.tempo), LV.ON); break;
        case 'R3': row(7 + this.s.transpose, LV.ON); break;
        case 'R4': for (let y = 0; y < 16; y++) { const c = T.volToCol(this.s.lc[y].vol); for (let x = 0; x < c; x++) out[I(x, y)] = y === l ? 0.3 : 0.12; out[I(c, y)] = y === l ? LV.FULL : LV.MID; } break;
        case 'R5': { const st = this.fnState.r5 || { sel: this.s.curBlock, level: 0 }; col(st.sel, [0.3, 0.6, 1][st.level]); break; }
        default: break;
      }
    }
    renderStartup(out, k) {
      const r = k * 13;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const d = Math.abs(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) - r);
        if (d < 1) out[I(x, y)] = (1 - d) * (1 - k * 0.6);
      }
    }

    /* ------------------------- Interior / clock ------------------------- */
    clockNow() { return new Date(Date.now() + (this.s.interior.clockOffset || 0)); }
    renderInterior(out, nowMs) {
      const it = this.interior, type = it.type;
      if (type === 'PowerSave') return;
      if (type.includes('Song')) { for (let i = 0; i < 256; i++) out[i] = Math.max(out[i], this.glow[i] * 0.9); this.renderLayerGlowOnly(out); }
      if (type.includes('Clock')) {
        const d = this.clockNow(), hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0'), ss = d.getSeconds();
        const dig = (ch, x0, y0, v) => { const g = T.FONT5[ch.charCodeAt(0) - 32]; for (let cx = 0; cx < 5; cx++) for (let cy = 0; cy < 7; cy++) if (g[cx] & (1 << cy)) { const i = I(x0 + cx, y0 - cy); if (i >= 0 && i < 256) out[i] = Math.max(out[i], v); } };
        const dim = type === 'Clock' ? LV.ON : LV.MID;
        dig(hh[0], 1, 14, dim); dig(hh[1], 7, 14, dim); dig(mm[0], 4, 7, dim); dig(mm[1], 10, 7, dim);
        const p = this.perimeter(ss); out[I(p.x, p.y)] = LV.FULL;
        const ms = (Date.now() % 1000) / 1000; const r = Math.round(ms * 3);
        if (ms < 0.7) this.ring('Square', p.x, p.y, r).forEach((c) => { out[c] = Math.max(out[c], 0.6 * (1 - ms)); });
      }
    }
    renderLayerGlowOnly(out) { for (let i = 0; i < 256; i++) if (this.glow[i] > out[i]) out[i] = this.glow[i]; }
    perimeter(s) { // 60 outer LEDs, clockwise from the top-left
      if (s < 15) return { x: s, y: 15 };
      if (s < 30) return { x: 15, y: 15 - (s - 15) };
      if (s < 45) return { x: 15 - (s - 30), y: 0 };
      return { x: 0, y: s - 45 };
    }
    exitInterior() { if (this.interior && this.interior.exit) this.interior.exit(); this.interior = null; this.emit('interior'); }
  }
  // helper used in Score paused reposition
  function L0(dev, l) { return dev.L(l).top; }
  T.Device = Device;
  T.LV = LV;
  T.PPQ = PPQ;
})(window.TNR);
