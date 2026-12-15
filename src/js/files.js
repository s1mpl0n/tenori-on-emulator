/* TENORI-ON Web Emulator – virtual SD card, Save As Default / automatic backup,
 * song recording & playback, Interior mode (clock, saver, time signal, alarm),
 * demo blocks and demo song.
 */
'use strict';
(function (T) {
  const p2 = (n) => String(n).padStart(2, '0');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const PREFIX = { SONG: 'SONG', ALLB: 'ALLB', BLCK: 'BLCK', LAYR: 'LAYR', SETT: 'SETT', SMPL: 'SAMPLE' };
  const SCALAR = ['tempo', 'transpose', 'scale', 'masterVol', 'mute'];
  const AUTO_KEYS = ['hwVol', 'quantize', 'pushSens', 'tuning', 'local', 'sync', 'loopInd', 'revType', 'revParam', 'choType', 'choParam', 'interior', 'owner'];
  const SONG_PREFS = ['quantize', 'pushSens', 'revType', 'revParam', 'choType', 'choParam'];
  const MAX_EVENTS = 30000;
  const pick = (o, keys) => { const r = {}; keys.forEach((k) => { if (o[k] !== undefined) r[k] = clone(o[k]); }); return r; };

  /* ------------------------------------------------------------------ */
  /* key/value store: IndexedDB, in-memory fallback                       */
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  class Store {
    constructor() {
      this.mem = new Map(); this.db = null;
      this.ready = new Promise((res) => {
        try {
          const rq = indexedDB.open('tenori-on-web-emulator', 1);
          rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
          rq.onsuccess = () => { this.db = rq.result; res(); };
          rq.onerror = () => res(); rq.onblocked = () => res();
        } catch (e) { res(); }
      });
    }
    async get(k) { await this.ready; if (!this.db) return this.mem.get(k); return req(this.db.transaction('kv').objectStore('kv').get(k)); }
    async put(k, v) {
      await this.ready; if (!this.db) { this.mem.set(k, v); return; }
      const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k);
      await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Write aborted')); });
    }
    async del(k) {
      await this.ready; if (!this.db) { this.mem.delete(k); return; }
      const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k);
      await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
    }
    async keys() { await this.ready; if (!this.db) return [...this.mem.keys()]; return req(this.db.transaction('kv').objectStore('kv').getAllKeys()); }
  }

  /* ------------------------------------------------------------------ */
  /* serialization                                                        */
  const serLayer = (L, notes = true) => {
    const o = { octave: L.octave, len: L.len, speed: L.speed, top: L.top, end: L.end };
    if (!notes) return o;
    if (L.grid) { o.grid = []; L.grid.forEach((v, i) => { if (v) o.grid.push(i); }); }
    if (L.pts) o.pts = L.pts.map((p) => [p.x, p.y]);
    if (L.ev) o.ev = L.ev.map((e) => [e.t, e.x, e.y]);
    if (L.balls) o.balls = L.balls.slice();
    if (L.latch) o.latch = L.latch.map((p) => [p.x, p.y]);
    return o;
  };
  const deserLayer = (o, l, keepNotesFrom) => {
    const L = keepNotesFrom ? T.cloneLayer(keepNotesFrom) : T.newLayer(l);
    ['octave', 'len', 'speed', 'top', 'end'].forEach((k) => { if (o[k] !== undefined) L[k] = o[k]; });
    if (keepNotesFrom) return L;
    if (o.grid && L.grid) o.grid.forEach((i) => { L.grid[i] = 1; });
    if (o.pts && L.pts) L.pts = o.pts.map(([x, y]) => ({ x, y }));
    if (o.ev && L.ev) L.ev = o.ev.map(([t, x, y]) => ({ t, x, y }));
    if (o.balls && L.balls) L.balls = o.balls.slice(0, 16);
    if (o.latch && L.latch) L.latch = o.latch.map(([x, y]) => ({ x, y }));
    return L;
  };
  const mergeLc = (src) => {
    const def = T.defaultState().lc;
    return def.map((d, l) => {
      const s = (src && src[l]) || {};
      return Object.assign({}, d, s, { anim: Object.assign({}, d.anim, s.anim), rot: Object.assign({}, d.rot, s.rot) });
    });
  };
  function snapFull(s) {
    return Object.assign({
      blocks: s.blocks.map((b) => b.layers.map((L) => serLayer(L))), lc: clone(s.lc),
      curLayer: s.curLayer, curBlock: s.curBlock,
    }, pick(s, SCALAR.concat(SONG_PREFS)));
  }

  /* typed arrays inside JSON exports */
  const f32ToB64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const b64ToF32 = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };
  const jsonReplacer = (k, v) => (v instanceof Float32Array ? { __f32: f32ToB64(v) } : v);
  const jsonReviver = (k, v) => (v && typeof v === 'object' && typeof v.__f32 === 'string' ? b64ToF32(v.__f32) : v);

  /* ------------------------------------------------------------------ */
  /* demo material (original composition for this emulator)              */
  const BAR = (bpm) => 240000 / bpm; // one 16-step loop at loop speed 4 (ms)
  function buildBlock(spec) { // spec: { l: {notes, pts, ev, balls, latch, octave, len, speed} }
    return Array.from({ length: 16 }, (_, l) => {
      const L = T.newLayer(l), o = spec[l];
      if (!o) return serLayer(L);
      ['octave', 'len', 'speed', 'top', 'end'].forEach((k) => { if (o[k] !== undefined) L[k] = o[k]; });
      if (o.notes && L.grid) o.notes.forEach(([x, y]) => { L.grid[y * 16 + x] = 1; });
      if (o.pts && L.pts) L.pts = o.pts.map(([x, y]) => ({ x, y }));
      if (o.ev && L.ev) L.ev = o.ev.map(([t, x, y]) => ({ t, x, y }));
      if (o.balls && L.balls) o.balls.forEach(([x, h]) => { L.balls[x] = h; });
      if (o.latch && L.latch) L.latch = o.latch.map(([x, y]) => ({ x, y }));
      return serLayer(L);
    });
  }
  const chords = [[7, 9, 11, 14], [5, 7, 9, 12], [3, 5, 7, 10], [4, 6, 8, 11]]; // C  Am  F  G  (scale rows)
  const arp = (order) => { const n = []; chords.forEach((c, i) => order.forEach((k, j) => n.push([i * 4 + j, c[k]]))); return n; };
  const pad = () => { const n = []; chords.forEach((c, i) => c.slice(0, 3).forEach((y) => n.push([i * 4, y]))); return n; };
  const bass = (full) => { const n = []; chords.forEach((c, i) => { const r = c[0] - 7 < 0 ? c[0] : c[0] - 7; n.push([i * 4, r]); if (full) n.push([i * 4 + 2, r + 7]); }); return n; };
  const drums = (o) => { const n = []; (o.k || []).forEach((x) => n.push([x, 0])); (o.s || []).forEach((x) => n.push([x, 3])); (o.h || []).forEach((x) => n.push([x, 7])); (o.oh || []).forEach((x) => n.push([x, 11])); (o.c || []).forEach((x) => n.push([x, 4])); return n; };
  const melody = [[0, 14], [2, 11], [4, 12], [6, 11], [8, 10], [10, 9], [12, 8], [14, 11]];

  T.demoBlocks = function () {
    const blocks = Array.from({ length: 16 }, () => buildBlock({}));
    blocks[0] = buildBlock({ 0: { notes: arp([0, 1, 2, 3]) }, 3: { notes: pad(), octave: -1, len: 1000 } });
    blocks[1] = buildBlock({
      0: { notes: arp([0, 1, 2, 3]) }, 2: { notes: bass(true), octave: -1, len: 200 }, 3: { notes: pad(), octave: -1, len: 1000 },
      6: { notes: drums({ k: [0, 8], h: [2, 6, 10, 14] }) },
      13: { balls: [[0, 7], [4, 5], [7, 11], [9, 3]] },
    });
    blocks[2] = buildBlock({
      0: { notes: arp([3, 1, 2, 0]) }, 1: { notes: melody, len: 400 }, 2: { notes: bass(true), octave: -1, len: 200 }, 3: { notes: pad(), octave: -1, len: 1000 },
      5: { notes: [[0, 3], [8, 3]], len: 300 }, 6: { notes: drums({ k: [0, 6, 8], s: [4, 12], h: [2, 6, 10, 14], oh: [15] }) },
      7: { pts: [[2, 11], [6, 14], [10, 11], [13, 9], [8, 7]] }, 8: { pts: [[1, 4], [5, 0], [12, 2], [14, 7]], octave: 1 },
      11: { ev: [[4, 4, 9], [4.25, 5, 11], [4.5, 6, 12], [4.75, 7, 14], [12, 12, 11], [12.5, 13, 9], [13, 14, 7]] },
      13: { balls: [[0, 7], [4, 5], [7, 11], [9, 3], [11, 9]] },
    });
    blocks[3] = buildBlock({
      2: { notes: [[0, 0], [8, 3]], octave: -1, len: 1000 }, 3: { notes: pad(), octave: -1, len: 2000 },
      6: { notes: drums({ h: [2, 6, 10, 14] }) }, 7: { pts: [[3, 9], [12, 11], [7, 14]] },
      14: { latch: [[0, 8], [7, 8]] },
    });
    const lc = mergeLc(null);
    lc[2].vol = 84; lc[3].vol = 64; lc[5].vol = 90; lc[6].vol = 80; lc[7].vol = 80; lc[8].vol = 72; lc[11].vol = 84; lc[13].vol = 88; lc[14].vol = 60; lc[15].vol = 84;
    return { blocks, lc, tempo: 92, transpose: 0, scale: 'Ionian', masterVol: 96, mute: false, curLayer: 0, curBlock: 0, quantize: true, pushSens: 120, revType: 'HALL1', revParam: 52, choType: 'NO EFFECT', choParam: 0 };
  };

  T.demoSong = function () {
    const init = T.demoBlocks(), bar = BAR(init.tempo), ev = [];
    const at = (b, e) => ev.push([Math.round(b * bar), e]);
    const fnTap = (b, k, x, y) => { at(b, { t: 'fn', a: 'down', k }); at(b + 0.03, { t: 'led', a: 'down', x, y, id: 'demo' }); at(b + 0.06, { t: 'led', a: 'up', x, y, id: 'demo' }); at(b + 0.09, { t: 'fn', a: 'up', k }); };
    const block = (b, n) => fnTap(b - 0.12, 'R5', n, 6);
    const layer = (b, l) => fnTap(b, 'R1', 7, l);
    block(4, 1); layer(6, 13);
    block(12, 2); layer(12.5, 7);
    layer(15.6, 15); at(16, { t: 'led', a: 'down', x: 11, y: 13, id: 's1' }); at(17.5, { t: 'led', a: 'move', x: 9, y: 13, id: 's1' }); at(18.4, { t: 'led', a: 'move', x: 7, y: 12, id: 's1' }); at(19, { t: 'led', a: 'up', x: 7, y: 12, id: 's1' });
    layer(19.2, 11);
    block(20, 3); layer(20.3, 14);
    block(24, 1); layer(24.2, 0);
    block(28, 2); layer(28.4, 13);
    block(36, 0); layer(36.2, 0);
    ev.sort((a, b) => a[0] - b[0]);
    return { owner: 'WEB EMULATOR', init, run: true, ev, dur: Math.round(40 * bar) };
  };

  function signalBlock(kind) { // factory time signal / alarm
    const lc = mergeLc(null);
    if (kind === 'timeSig') {
      lc[0].voice = 1 * 16 + 7; // 02/08 Chime
      return { layers: buildBlock({ 0: { notes: [[0, 14], [0, 7], [2, 11], [4, 9], [6, 7], [8, 11], [8, 4], [10, 9], [12, 7], [14, 4]], speed: 2, len: 2000 } }), lc, tempo: 75 };
    }
    return {
      layers: buildBlock({
        0: { notes: arp([0, 2, 1, 3]) }, 2: { notes: bass(true), octave: -1, len: 200 },
        6: { notes: drums({ k: [0, 4, 8, 12], s: [4, 12], h: [2, 6, 10, 14] }) }, 13: { balls: [[0, 4], [4, 6], [7, 8], [11, 3]] },
      }), lc, tempo: 118,
    };
  }

  /* ================================================================== */
  class Files {
    // opts.headless: song playback only (audio export) – no SD card, no Interior timer
    constructor(dev, opts) {
      opts = opts || {};
      this.dev = dev; dev.files = this; this.store = opts.headless ? null : new Store();
      this.play = null; this.rec = null; this.signal = null; this.signals = {};
      this.userData = [null, null, null];
      this.lastAuto = '';
      if (!opts.headless) this.timer = setInterval(() => this.tick(), 500);
      dev.inputFilter = (e) => this.filter(e);
      dev.on((w) => { if (w === 'power' && dev.power) this.applyUserSlots(); });
    }

    /* ---------------- boot / backup ---------------- */
    async boot() {
      const d = this.dev;
      if (!(await this.store.get('sys/inited'))) { // fresh virtual SD card: put demo files on it
        await this.store.put('sd/SONG/DEMO-SONG', { data: T.demoSong(), date: Date.now() });
        await this.store.put('sd/ALLB/DEMO-BLOCKS', { data: this.blocksData(T.demoBlocks()), date: Date.now() });
        await this.store.put('sys/inited', 1);
      }
      const def = await this.store.get('sys/default');
      if (def) this.applyFull(def, false);
      const auto = await this.store.get('sys/auto');
      if (auto) { AUTO_KEYS.forEach((k) => { if (auto[k] !== undefined) d.s[k] = k === 'interior' ? Object.assign(d.s.interior, auto[k]) : auto[k]; }); }
      this.lastAuto = JSON.stringify(pick(d.s, AUTO_KEYS));
      for (let i = 0; i < 3; i++) { const u = await this.store.get('sys/user' + i); if (u) this.userData[i] = u; }
      for (const k of ['timeSig', 'alarm']) { const b = await this.store.get('sys/' + k); if (b) this.signals[k] = b; }
    }
    applyUserSlots() {
      const sy = this.dev.synth;
      this.userData.forEach((u, i) => { if (u) sy.setUserSlot(i, u.tnw, u.name); else sy.setUserSlot(i, null, 'User' + (i + 1)); });
    }
    autoBackup() {
      const j = JSON.stringify(pick(this.dev.s, AUTO_KEYS));
      if (j !== this.lastAuto) { this.lastAuto = j; this.store.put('sys/auto', JSON.parse(j)).catch(() => {}); }
    }
    saveDefault() { return this.store.put('sys/default', snapFull(this.dev.s)); }
    async factoryReset() {
      const d = this.dev;
      this.stopSong(true); if (d.interior) d.exitInterior();
      for (const k of ['sys/default', 'sys/auto', 'sys/user0', 'sys/user1', 'sys/user2', 'sys/timeSig', 'sys/alarm']) await this.store.del(k);
      this.userData = [null, null, null]; this.signals = {};
      d.synth.allOff(); d.s = T.defaultState(); d.resetRuntime();
      this.lastAuto = JSON.stringify(pick(d.s, AUTO_KEYS));
      d.powerOff(); setTimeout(() => d.powerOn(), 400);
    }

    /* ---------------- state application ---------------- */
    applyFull(o, withPrefs) {
      const d = this.dev, s = d.s;
      if (d.power) { d.synth.allOff(); d.pushStopAll(14); }
      s.blocks = o.blocks.map((b) => ({ layers: b.map((L, l) => deserLayer(L, l)) }));
      s.lc = mergeLc(o.lc);
      SCALAR.forEach((k) => { if (o[k] !== undefined) s[k] = o[k]; });
      if (withPrefs) SONG_PREFS.forEach((k) => { if (o[k] !== undefined) s[k] = o[k]; });
      if (o.curLayer !== undefined) s.curLayer = o.curLayer;
      if (o.curBlock !== undefined) s.curBlock = o.curBlock;
      d.resetRuntime(); d.applyAll(); d.prewarmAll(); d.pushRetrigger(14);
      d.emit('load');
    }
    blocksData(full) { return Object.assign({ blocks: full.blocks, lc: full.lc }, pick(full, SCALAR)); }
    loadDemoBlocks() { const demo = T.demoBlocks(); this.stopSong(true); this.applyFull(demo, false); this.dev.resetTiming(); }

    /* ---------------- virtual SD card ---------------- */
    key(type, name) { return 'sd/' + type + '/' + name; }
    async list(type) {
      const ks = await this.store.keys(), pre = 'sd/' + type + '/';
      return ks.filter((k) => k.startsWith(pre)).map((k) => ({ name: k.slice(pre.length) })).sort((a, b) => (a.name < b.name ? -1 : 1));
    }
    async exists(type, name) { return !!(await this.store.get(this.key(type, name))); }
    async defaultName(type) {
      const n = this.dev.clockNow(), base = PREFIX[type] + p2(n.getFullYear() % 100) + p2(n.getMonth() + 1) + p2(n.getDate()) + '-';
      const names = new Set((await this.list(type)).map((f) => f.name));
      for (let i = 1; i < 100; i++) if (!names.has(base + p2(i))) return base + p2(i);
      return base + '99';
    }
    build(type) {
      const d = this.dev, s = d.s, l = s.curLayer;
      switch (type) {
        case 'ALLB': return this.blocksData(snapFull(s));
        case 'BLCK': return Object.assign({ layers: s.blocks[s.curBlock].layers.map((L) => serLayer(L)), lc: clone(s.lc) }, pick(s, SCALAR));
        case 'LAYR': return { layer: l, mode: T.MODE_OF_LAYER[l], data: serLayer(d.L(l)), lc: clone(s.lc[l]) };
        case 'SETT': return Object.assign({ blocks: s.blocks.map((b) => b.layers.map((L) => serLayer(L, false))), lc: clone(s.lc) }, pick(s, SCALAR.concat(AUTO_KEYS.filter((k) => k !== 'owner' && k !== 'interior'))));
        default: throw new Error('Unknown type');
      }
    }
    async save(type, name, data) {
      if (type === 'SMPL') throw new Error('Use Samplings: Save');
      await this.store.put(this.key(type, name), { data: data || this.build(type), date: Date.now() });
      return 'Completed!';
    }
    saveSong(song, name) { return this.save('SONG', name, song); }
    async load(type, name) {
      const rec = await this.store.get(this.key(type, name)); if (!rec) throw new Error('File not found');
      const d = this.dev, s = d.s, o = rec.data;
      switch (type) {
        case 'SONG': this.playSong(o, name, {}); return null;
        case 'ALLB': this.applyFull(Object.assign({}, o, { curLayer: s.curLayer, curBlock: s.curBlock }), false); break;
        case 'BLCK':
          d.synth.allOff(); d.pushStopAll(14);
          s.blocks[s.curBlock] = { layers: o.layers.map((L, l) => deserLayer(L, l)) }; s.lc = mergeLc(o.lc);
          SCALAR.forEach((k) => { if (o[k] !== undefined) s[k] = o[k]; });
          d.resetRuntime(); d.applyAll(); d.prewarmAll(); d.pushRetrigger(14); break;
        case 'LAYR': {
          const l = s.curLayer;
          if (o.mode !== T.MODE_OF_LAYER[l]) throw new Error('Mode different');
          if (T.MODE_OF_LAYER[l] === 'Push') d.pushStopAll(l);
          s.blocks[s.curBlock].layers[l] = deserLayer(o.data, l); s.lc[l] = mergeLc(Object.assign([], { [l]: o.lc }))[l];
          d.applyAll(); d.prewarmLayer(l); if (T.MODE_OF_LAYER[l] === 'Push') d.pushRetrigger(l); break;
        }
        case 'SETT':
          s.blocks.forEach((b, bi) => b.layers.forEach((L, l) => { b.layers[l] = deserLayer(o.blocks[bi][l], l, L); }));
          s.lc = mergeLc(o.lc);
          Object.keys(o).forEach((k) => { if (k !== 'blocks' && k !== 'lc' && k in s) s[k] = o[k]; });
          d.applyAll(); d.prewarmAll(); break;
        default: throw new Error('Unknown type');
      }
      d.emit('load');
      return 'Completed!';
    }
    async del(type, name) { await this.store.del(this.key(type, name)); return 'Completed!'; }
    async rename(type, name, nn) {
      if (name === nn) return 'Completed!';
      if (await this.exists(type, nn)) throw new Error('Already Exists!');
      const rec = await this.store.get(this.key(type, name)); if (!rec) throw new Error('File not found');
      await this.store.put(this.key(type, nn), rec); await this.store.del(this.key(type, name));
      return 'Completed!';
    }
    async format() {
      const ks = await this.store.keys();
      for (const k of ks) if (k.startsWith('sd/')) await this.store.del(k);
      return 'Completed!';
    }
    /* samplings (user voices 01/16, 02/16, 03/16) */
    async loadSampling(name, slot) {
      const rec = await this.store.get(this.key('SMPL', name)); if (!rec) throw new Error('File not found');
      await this.setUserVoice(slot, rec.data.tnw, name);
      return 'Completed!';
    }
    async saveSampling(slot, name) {
      const u = this.userData[slot]; if (!u) throw new Error('User' + (slot + 1) + ' is empty');
      await this.store.put(this.key('SMPL', name), { data: { name, tnw: u.tnw }, date: Date.now() });
      return 'Completed!';
    }
    async setUserVoice(slot, tnw, name) { // tnw: {slots, notes, alloc}
      this.userData[slot] = { name, tnw };
      this.dev.synth.setUserSlot(slot, tnw, name.slice(0, 8));
      await this.store.put('sys/user' + slot, this.userData[slot]);
      this.dev.emit('voice');
    }
    async storeSampling(name, tnw) { await this.store.put(this.key('SMPL', name), { data: { name, tnw }, date: Date.now() }); }
    /* export / import (JSON) */
    async read(type, name) {
      const rec = await this.store.get(this.key(type, name)); if (!rec) throw new Error('File not found');
      return rec.data;
    }
    async exportFile(type, name) {
      const rec = await this.store.get(this.key(type, name)); if (!rec) throw new Error('File not found');
      return JSON.stringify({ format: 'tenori-on-web-emulator', version: 1, type, name, data: rec.data }, jsonReplacer);
    }
    async importJSON(text) {
      const o = JSON.parse(text, jsonReviver);
      if (o.format !== 'tenori-on-web-emulator' || !PREFIX[o.type]) throw new Error('Unknown file format');
      const name = String(o.name || 'IMPORT').toUpperCase().replace(/[^A-Z0-9-]/g, '-').slice(0, 16);
      await this.store.put(this.key(o.type, name), { data: o.data, date: Date.now() });
      return { type: o.type, name };
    }

    /* ---------------- song playback ---------------- */
    filter(e) { // live input while a song plays: only OK / CANCEL (stop) are accepted
      if (!this.play || this.play.interior) return false;
      if ((e.t === 'ok' || e.t === 'cancel')) this.stopSong();
      return true;
    }
    releaseInputs() {
      const d = this.dev;
      d.fnStack = []; d.fnState = {}; if (d.menu) d.menu.fnPg = null;
      d.press.clear();
      d.rt.forEach((r) => { r.held.forEach((h) => { if (h.timer) d.clk.clear(h.timer); }); });
      d.rt[15].solo.clear(); d.rt[14].held.forEach((e) => d.releaseNote(e.h, d.synth.now())); d.rt[14].held.clear();
      d.rt.forEach((r, l) => { if (l !== 14) r.held.clear(); });
    }
    playSong(song, name, o) {
      const d = this.dev;
      this.stopSong(true);
      if (!o.interior) this.prefsBefore = pick(d.s, SONG_PREFS);
      this.releaseInputs();
      this.applyFull(song.init, true);
      d.resetTiming(); d.running = song.run !== false; d.nextTick = d.synth.now() + 0.06;
      this.play = { song, name, owner: song.owner || '', t0: this.dev.clk.now() + 60, i: 0, onEnd: o.onEnd, interior: !!o.interior };
      d.songPlaying = true;
      if (!o.interior && d.menu) d.menu.songPage(this.play);
      d.emit('song');
    }
    poll() {
      const p = this.play; if (!p || this.signal) return;
      const el = this.dev.clk.now() - p.t0, ev = p.song.ev;
      while (p.i < ev.length && ev[p.i][0] <= el) { this.dev.input(Object.assign({}, ev[p.i][1]), true); if (this.play !== p) return; p.i++; }
      if (p.i >= ev.length && el >= p.song.dur) { if (p.onEnd) { this.stopSong(true); p.onEnd(); } else this.stopSong(); }
    }
    stopSong(silent) {
      const p = this.play; if (!p) return;
      const d = this.dev;
      this.play = null; d.songPlaying = false;
      this.releaseInputs();
      if (!p.interior) {
        d.running = false; d.synth.allOff(); d.pushStopAll(14);
        if (this.prefsBefore) { Object.assign(d.s, this.prefsBefore); d.setFx(); this.prefsBefore = null; }
        if (d.menu) d.menu.closeSongPage();
      }
      if (!silent) d.emit('song');
      d.emit('lcd');
    }
    elapsed() {
      const t0 = this.rec ? this.rec.t0 : this.play ? this.play.t0 : this.dev.clk.now();
      const s = Math.max(0, Math.floor((this.dev.clk.now() - t0) / 1000));
      return p2(Math.floor(s / 3600)) + ':' + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60);
    }

    /* ---------------- recording ---------------- */
    startRecording() {
      const d = this.dev; if (this.play || this.rec) return;
      d.resetTiming(); d.running = true; d.nextTick = d.synth.now() + 0.03;
      this.rec = { t0: this.dev.clk.now(), init: snapFull(d.s), ev: [] };
      d.recording = true;
      d.onInput = (e) => {
        if (!(e.t === 'led' || e.t === 'fn' || e.t === 'clear' || (e.t === 'jog' && d.fn))) return;
        const c = {}; ['t', 'a', 'x', 'y', 'fx', 'fy', 'id', 'k', 'd'].forEach((k) => { if (e[k] !== undefined) c[k] = e[k]; });
        this.rec.ev.push([Math.round(this.dev.clk.now() - this.rec.t0), c]);
        if (this.rec.ev.length >= MAX_EVENTS) setTimeout(() => this.stopRecording(), 0);
      };
      d.emit('rec');
    }
    stopRecording() {
      const r = this.rec, d = this.dev; if (!r) return;
      this.rec = null; d.recording = false; d.onInput = null;
      const song = { owner: d.s.owner, init: r.init, run: true, ev: r.ev, dur: Math.round(this.dev.clk.now() - r.t0) };
      d.emit('rec');
      if (d.menu) d.menu.askSaveSong(song);
    }
    cancelRecording() { const d = this.dev; if (!this.rec) return; this.rec = null; d.recording = false; d.onInput = null; if (d.menu) d.menu.home(); d.emit('rec'); }

    /* ---------------- Interior mode ---------------- */
    startInterior(type) {
      const d = this.dev;
      if (!d.power || d.interior || this.rec) return;
      this.stopSong(true);
      if (d.menu) d.menu.home();
      this.releaseInputs();
      const it = { type, run: d.running, snap: snapFull(d.s), exit: () => this.endInterior(it) };
      d.interior = it;
      if (type === 'PowerSave') { d.running = false; d.synth.allOff(); }
      else if (type.includes('Song')) { it.song = true; this.nextInteriorSong(it); }
      this.lastMinute = undefined;
      d.emit('interior');
    }
    nextInteriorSong(it) {
      const d = this.dev; if (d.interior !== it) return;
      if (it.type.includes('DEMO')) { it.songName = 'DEMO'; it.owner = 'WEB EMULATOR'; this.playSong(T.demoSong(), 'DEMO', { interior: true, onEnd: () => this.nextInteriorSong(it) }); return; }
      this.list('SONG').then(async (fs) => {
        if (d.interior !== it) return;
        if (!fs.length) { it.songName = 'No Song File'; it.owner = ''; d.emit('lcd'); return; }
        let f = fs[Math.floor(Math.random() * fs.length)];
        if (fs.length > 1 && f.name === it.songName) f = fs[(fs.indexOf(f) + 1) % fs.length];
        const rec = await this.store.get(this.key('SONG', f.name));
        if (d.interior !== it || !rec) return;
        it.songName = f.name; it.owner = rec.data.owner || '';
        this.playSong(rec.data, f.name, { interior: true, onEnd: () => setTimeout(() => this.nextInteriorSong(it), 1500) });
      });
    }
    endInterior(it) {
      const d = this.dev;
      this.endSignal(true);
      this.stopSong(true);
      d.synth.allOff();
      if (it.song) { this.applyFull(it.snap, true); d.resetTiming(); }
      else if (it.type === 'PowerSave') d.pushRetrigger(14);
      d.running = it.run; d.nextTick = d.synth.now() + 0.05;
      this.lastMinute = undefined;
    }
    saveSignal(kind) {
      const d = this.dev, s = d.s;
      const b = { layers: s.blocks[s.curBlock].layers.map((L) => serLayer(L)), lc: clone(s.lc), tempo: s.tempo, scale: s.scale, transpose: s.transpose };
      this.signals[kind] = b; return this.store.put('sys/' + kind, b);
    }
    playSignal(kind, sec) {
      const d = this.dev; this.endSignal(true);
      const b = this.signals[kind] || signalBlock(kind);
      const sg = { kind, until: this.dev.clk.now() + sec * 1000, snap: snapFull(d.s), run: d.running, hadSong: !!this.play };
      this.stopSong(true);
      d.synth.allOff(); d.pushStopAll(14);
      const s = d.s;
      s.blocks[s.curBlock] = { layers: b.layers.map((L, l) => deserLayer(L, l)) }; s.lc = mergeLc(b.lc);
      ['tempo', 'scale', 'transpose'].forEach((k) => { if (b[k] !== undefined) s[k] = b[k]; });
      d.resetRuntime(); d.applyAll(); d.prewarmAll(); d.resetTiming(); d.pushRetrigger(14);
      d.running = true; d.nextTick = d.synth.now() + 0.05;
      this.signal = sg; d.emit('lcd');
    }
    endSignal(noResume) {
      const sg = this.signal; if (!sg) return;
      const d = this.dev; this.signal = null;
      d.synth.allOff(); this.applyFull(sg.snap, true); d.running = sg.run;
      const it = d.interior;
      if (!noResume && it && it.song) this.nextInteriorSong(it);
    }

    /* ---------------- housekeeping (2x per second) ---------------- */
    tick() {
      const d = this.dev; if (!d.power) return;
      const it = d.s.interior, now = this.dev.clk.now();
      if (this.signal && now >= this.signal.until) this.endSignal();
      if (!d.interior && !this.rec && !this.play && it.saver !== 'OFF' && !d.fn && !d.press.size && now - d.lastInput > it.saverTime * 60000) {
        this.startInterior(it.saver === 'Interior' ? it.type : 'PowerSave');
      }
      if (d.interior && d.interior.type !== 'PowerSave') {
        const c = d.clockNow(), key = c.getHours() * 60 + c.getMinutes();
        if (this.lastMinute === undefined) this.lastMinute = key;
        else if (key !== this.lastMinute) {
          this.lastMinute = key;
          if (it.alarm && c.getHours() === it.alarmH && c.getMinutes() === it.alarmM) this.playSignal('alarm', 48);
          else if (it.timeSig && c.getMinutes() === 0) this.playSignal('timeSig', 8);
        }
      }
      if (!this.autoT || now - this.autoT > 2000) { this.autoT = now; this.autoBackup(); }
      d.emit('tick');
    }
  }
  T.Files = Files;
  T._ser = { serLayer, deserLayer, snapFull, mergeLc, jsonReplacer, jsonReviver };
})(window.TNR);
