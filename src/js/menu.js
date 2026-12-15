/* TENORI-ON Web Emulator – LCD menu system (jog dial / OK / CANCEL)
 * Status display, Main menu with the nine sub menus of the TENORI-ON Manual,
 * function button displays, name entry, file lists, UNDO.
 */
'use strict';
(function (T) {
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const p2 = (n) => String(n).padStart(2, '0');
  const sgn = (n) => (n > 0 ? '+' + n : String(n));
  const panStr = (p) => (p === 0 ? 'CENTER' : p < 0 ? 'L' + p2(-p) : 'R' + p2(p));
  const NAMECHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ-0123456789←↵';
  const TYPE_TITLE = { SONG: 'Song', ALLB: 'All Blocks', BLCK: 'Current Block', LAYR: 'Current Layer', SETT: 'All Settings', SMPL: 'Samplings' };

  /* ------------------------------------------------------------------ */
  class ListPage {
    constructor(m, title, items) { this.m = m; this.title = title; this.items = items; this.sel = 0; this.off = 0; }
    draw(L) {
      L.title(this.title);
      for (let i = 0; i < 3; i++) {
        const k = this.off + i; if (k >= this.items.length) break;
        L.line(i + 1, (this.numbered ? '' : ' ') + this.items[k].label, k === this.sel);
      }
    }
    jog(d) {
      this.sel = clamp(this.sel + d, 0, this.items.length - 1);
      if (this.sel < this.off) this.off = this.sel; if (this.sel > this.off + 2) this.off = this.sel - 2;
    }
    ok() { const it = this.items[this.sel]; const p = it.page && it.page(); if (p) this.m.push(p); }
    cancel() { this.m.pop(); }
  }

  class ParamPage {
    // fields: {line, x, label, get, set, fmt, min, max, step, opts, wrap}
    constructor(m, title, fields, o) { this.m = m; this.title = title; this.fields = fields; this.o = o || {}; this.focus = 0; }
    enter() { this.orig = this.fields.map((f) => f.get()); this.focus = 0; }
    draw(L) {
      L.title(typeof this.title === 'function' ? this.title() : this.title);
      (this.o.static || []).forEach((s) => L.text(s.x === undefined ? 6 : s.x, s.line * 8, typeof s.t === 'function' ? s.t() : s.t));
      this.fields.forEach((f, i) => {
        const x = f.x === undefined ? 6 : f.x, lab = typeof f.label === 'function' ? f.label() : (f.label || '');
        L.text(x, f.line * 8, lab);
        const v = f.fmt ? f.fmt(f.get()) : String(f.get());
        L.text(x + lab.length * 6, f.line * 8, v, i === this.focus && !this.o.plain);
      });
    }
    jog(d) {
      const f = this.fields[this.focus]; if (!f || f.ro) return;
      if (f.opts) {
        const os = typeof f.opts === 'function' ? f.opts() : f.opts, n = os.length;
        let j = os.indexOf(f.get()) + d; j = f.wrap ? ((j % n) + n) % n : clamp(j, 0, n - 1); f.set(os[j]);
      } else f.set(clamp(f.get() + d * (f.step || 1), f.min, f.max));
      this.m.dev.emit('param');
    }
    ok() {
      if (this.focus < this.fields.length - 1) { this.focus++; return; }
      if (this.o.onOk) this.o.onOk(); else this.m.pop();
    }
    cancel() { if (!this.o.live && this.orig) this.fields.forEach((f, i) => { if (!f.ro) f.set(this.orig[i]); }); this.m.pop(); }
    leds(out) { if (this.o.ledFn) { this.m.dev.renderFn(this.o.ledFn, out); return true; } if (this.o.leds) return this.o.leds(out); return false; }
    led(e) { if (this.o.ledFn) { this.m.dev.fnLed(this.o.ledFn, e); return true; } if (this.o.led) return this.o.led(e); return false; }
  }

  class MsgPage {
    constructor(m, lines, ms, then) { this.m = m; this.lines = lines; this.ms = ms; this.then = then; }
    enter() { if (this.ms) this.tm = this.m.dev.clk.set(() => this.done(), this.ms); }
    done() { this.m.dev.clk.clear(this.tm); if (this.m.page === this) { this.m.pop(); if (this.then) this.then(); } }
    draw(L) { this.lines.forEach((s, i) => { if (s) (i === 0 ? L.title(s) : L.text(6, i * 8, s)); }); }
    jog() {} ok() { this.done(); } cancel() { this.done(); }
  }

  class UndoPage {
    constructor(m, undo) { this.m = m; this.undo = undo; this.isUndo = true; }
    enter() { this.tm = this.m.dev.clk.set(() => { if (this.m.page === this) this.m.pop(); }, 15000); }
    exit() { this.m.dev.clk.clear(this.tm); }
    draw(L) { L.title(''); L.text(46, 12, 'UNDO?', true); }
    jog() {} ok() { this.undo(); this.m.pop(); this.m.push(new MsgPage(this.m, ['', '', '   Undo completed'], 900)); }
    cancel() { this.m.pop(); }
    led() { this.m.pop(); return false; }
  }

  class NamePage {
    constructor(m, title, initial, done) { this.m = m; this.title = title; this.name = initial.slice(0, 16); this.done = done; this.sel = NAMECHARS.length - 1; }
    draw(L) {
      L.title(this.title);
      L.text(0, 8, '['); L.text(6, 8, (this.name + (this.name.length < 16 ? '_' : '')).padEnd(16, ' ')); L.text(108, 8, ']');
      for (let i = 0; i < NAMECHARS.length; i++) {
        const row = i < 20 ? 2 : 3, col = i < 20 ? i : i - 20;
        L.text(1 + col * 6, row * 8, NAMECHARS[i], i === this.sel);
      }
    }
    jog(d) { this.sel = (this.sel + d + NAMECHARS.length) % NAMECHARS.length; }
    ok() {
      const ch = NAMECHARS[this.sel];
      if (ch === '←') this.name = this.name.slice(0, -1);
      else if (ch === '↵') { if (this.name.length) { this.m.pop(); this.done(this.name); } }
      else if (this.name.length < 16) this.name += ch;
    }
    cancel() { this.m.pop(); }
    type(ch) { // physical keyboard support
      if (ch === 'Backspace') this.name = this.name.slice(0, -1);
      else if (ch === 'Enter') { this.sel = NAMECHARS.length - 1; this.ok(); }
      else if (/^[a-zA-Z0-9-]$/.test(ch) && this.name.length < 16) this.name += ch.toUpperCase();
    }
  }

  class FileListPage {
    constructor(m, type, op, pick) { this.m = m; this.type = type; this.op = op; this.pick = pick; this.files = null; this.sel = 0; this.off = 0; }
    enter() { this.m.files.list(this.type).then((f) => { this.files = f; this.m.dev.emit('lcd'); }); }
    draw(L) {
      L.title(TYPE_TITLE[this.type].replace('Current ', '') + ': ' + this.op);
      if (!this.files) { L.text(6, 16, 'Reading...'); return; }
      if (!this.files.length) { L.text(6, 16, 'No File'); return; }
      for (let i = 0; i < 3; i++) { const k = this.off + i; if (k >= this.files.length) break; L.line(i + 1, ' ' + this.files[k].name, k === this.sel); }
    }
    jog(d) { if (!this.files || !this.files.length) return; this.sel = clamp(this.sel + d, 0, this.files.length - 1); if (this.sel < this.off) this.off = this.sel; if (this.sel > this.off + 2) this.off = this.sel - 2; }
    ok() { if (this.files && this.files.length) this.pick(this.files[this.sel].name); else this.m.pop(); }
    cancel() { this.m.pop(); }
  }

  /* ================================================================== */
  class Menu {
    constructor(dev, files) { this.dev = dev; this.files = files; dev.menu = this; this.stack = []; this.fnPg = null; }
    get page() { return this.fnPg || (this.stack.length ? this.stack[this.stack.length - 1] : null); }
    push(p) { this.stack.push(p); if (p.enter) p.enter(); this.dev.emit('lcd'); }
    pop() { const p = this.stack.pop(); if (p && p.exit) p.exit(); this.dev.emit('lcd'); }
    home() { while (this.stack.length) this.pop(); }
    msg(lines, ms, then) { this.push(new MsgPage(this, lines, ms || 1200, then)); }

    key(e) {
      const d = this.dev;
      if (this.fnPg) { if (e.t === 'jog') this.fnPg.jog(e.d); return; }
      if (d.recording) { if (e.t === 'ok') this.files.stopRecording(); else if (e.t === 'cancel') this.files.cancelRecording(); return; } // menus are locked while recording
      const p = this.page;
      if (!p) {
        if (e.t === 'ok') { if (d.songPlaying) this.files.stopSong(); else d.toggleRun(); }
        else if (e.t === 'jog') this.push(this.mainMenu());
        return;
      }
      if (e.t === 'jog') p.jog(e.d); else if (e.t === 'ok') p.ok(); else if (e.t === 'cancel') p.cancel();
      else if (e.t === 'char' && p.type) p.type(e.ch);
    }
    led(e) { const p = this.page; return p && p.led ? p.led(e) : false; }
    leds(out) { const p = this.page; return p && !this.fnPg && p.leds ? p.leds(out) : false; }
    fnPage(k) { this.fnPg = this.makeFnPage(k); this.dev.emit('lcd'); }
    fnRelease(k) { if (this.fnPg && this.fnPg.fnKey === k) { this.fnPg = null; const f = this.dev.fn; if (f) this.fnPg = this.makeFnPage(f); } this.dev.emit('lcd'); }
    cancelUndo() { if (this.page && this.page.isUndo) this.pop(); }

    /* ------------------------- drawing ------------------------- */
    draw(L) {
      L.clear();
      const d = this.dev;
      if (!d.power) return;
      if (d.startup && d.clk.now() - d.startup < 1800) { L.logo(29, 2); L.text(9, 14, 'WEB EMULATOR'); { const v = 'Ver ' + T.VERSION; L.text(61 - v.length * 3, 24, v); } return; }
      if (d.interior) { this.drawInterior(L); return; }
      const p = this.page;
      if (p) { p.draw(L); return; }
      this.drawStatus(L);
    }
    drawStatus(L) {
      const d = this.dev, s = d.s, l = s.curLayer;
      L.logo(29, 0); L.power(114, 0);
      L.tag(0, 8, 'LAYER'); L.text(23, 8, p2(l + 1) + '-' + T.MODE_OF_LAYER[l]);
      L.tag(83, 8, 'BLOCK'); L.text(106, 8, p2(s.curBlock + 1));
      L.tag(0, 16, 'INST'); L.text(19, 16, this.instStr(l));
      let tag = 'TIME', t;
      if (d.recording) { tag = 'REC'; t = this.files.elapsed(); }
      else if (d.songPlaying) { tag = 'PLAY'; t = this.files.elapsed(); }
      else { const n = d.clockNow(); t = p2(n.getHours()) + ':' + p2(n.getMinutes()) + ':' + p2(n.getSeconds()); }
      const x = L.tag(0, 24, tag); L.text(x + 2, 24, t);
      const run = d.running || d.recording;
      if (run) { L.rect(91, 24, 31, 8, 1); L.text(92, 24, '■STOP', true); }
      else { L.rect(85, 24, 37, 8, 1); L.text(86, 24, '▶START', true); }
    }
    instStr(l) {
      const v = this.dev.s.lc[l].voice;
      const name = T.isUser(v) ? this.dev.synth.userNames[T.VOICES[v][2].slot] : T.voiceName(v);
      return T.voiceNum(v) + ':' + name.slice(0, 8);
    }
    drawInterior(L) {
      const it = this.dev.interior;
      if (it.type === 'PowerSave') return;
      const n = this.dev.clockNow();
      const sig = this.files.signal;
      L.title(sig ? (sig.kind === 'alarm' ? 'Alarm' : 'Time Signal') : it.type);
      if (it.song) { L.text(6, 8, ('"' + (it.songName || '') + '"').slice(0, 19)); L.text(6, 16, (it.owner || '').slice(0, 19)); }
      else L.text(6, 16, this.dev.s.owner.slice(0, 19));
      L.text(66, 24, p2(n.getHours()) + ':' + p2(n.getMinutes()) + ':' + p2(n.getSeconds()));
    }
    songPage(play) {
      this.home();
      const m = this;
      this.push({
        isSong: true,
        draw(L) {
          L.title('Song:'); L.text(6, 8, ('"' + play.name + '"').slice(0, 19)); L.text(6, 16, (play.owner || '').slice(0, 19));
          L.text(0, 24, '\u25B6' + m.files.elapsed()); L.rect(91, 24, 31, 8, 1); L.text(92, 24, '\u25A0STOP', true);
        },
        jog() {}, ok() { m.files.stopSong(); }, cancel() { m.files.stopSong(); },
      });
    }
    closeSongPage() { if (this.page && this.page.isSong) this.pop(); }

    /* ------------------------- function button displays ------------------------- */
    makeFnPage(k) {
      const d = this.dev, l = () => d.s.curLayer, L = () => d.L(d.s.curLayer), lay = () => ' Layer[' + p2(l() + 1) + ']';
      let pg;
      switch (k) {
        case 'L1': pg = new ParamPage(this, 'Instrument', [{ line: 2, get: () => d.s.lc[l()].voice, set: (v) => d.setVoice(l(), v), min: 0, max: 255, fmt: () => this.instStr(l()) }], { static: [{ line: 1, x: 0, t: lay }] }); break;
        case 'L2': pg = new ParamPage(this, 'Sound Length', [{ line: 2, get: () => L().len, set: (v) => d.setLen(l(), v), min: 10, max: 9990, step: 10, fmt: (v) => v + 'msec' }], { static: [{ line: 1, x: 0, t: lay }] }); break;
        case 'L3': pg = new ParamPage(this, 'Octave', [{ line: 2, get: () => L().octave, set: (v) => d.setOctave(l(), v), min: -5, max: 5, fmt: sgn }], { static: [{ line: 1, x: 0, t: lay }] }); break;
        case 'L4':
          if (d.mode() === 'Random') pg = new ParamPage(this, 'Rotation', [{ line: 2, ro: true, get: () => 0, set() {}, fmt: () => { const r = d.s.lc[l()].rot; return r.dir ? (r.dir > 0 ? 'Left ' : 'Right ') + (r.clocks / 96).toFixed(r.clocks % 96 ? 3 : 0).replace(/\.?0+$/, '') + ' beat' : 'Stop'; } }], { static: [{ line: 1, x: 0, t: () => lay() + ' [Random]' }], plain: true });
          else pg = new ParamPage(this, 'Loop Point', [{ line: 2, get: () => L().top, set: (v) => { const w = L().end - L().top; const t = clamp(v, 0, 15 - w); d.setLoop(l(), t, t + w); }, min: 0, max: 15, fmt: () => 'TOP:' + String(L().top + 1).padStart(2) + ' / END:' + String(L().end + 1).padStart(2) }], { static: [{ line: 1, x: 0, t: lay }] });
          break;
        case 'L5': pg = new ParamPage(this, 'Loop Speed', [{ line: 2, get: () => L().speed, set: (v) => d.setSpeed(l(), v), opts: () => d.speeds(), fmt: T.loopSpeedName }], { static: [{ line: 1, x: 0, t: lay }] }); break;
        case 'R1': pg = new ParamPage(this, 'Layer No.', [{ line: 2, get: () => l(), set: (v) => d.setLayer(v), min: 0, max: 15, fmt: (v) => p2(v + 1) + '-' + T.MODE_OF_LAYER[v] }]); break;
        case 'R2': pg = new ParamPage(this, 'Master Tempo', [{ line: 2, label: 'BPM:', get: () => d.s.tempo, set: (v) => d.setTempo(v), min: 40, max: 240 }]); break;
        case 'R3': pg = new ParamPage(this, 'Master Transpose', [{ line: 2, get: () => d.s.transpose, set: (v) => d.setTranspose(v), min: -7, max: 8, fmt: sgn }]); break;
        case 'R4': pg = new ParamPage(this, 'Volume', [{ line: 2, label: 'Master    : ', get: () => d.s.masterVol, set: (v) => d.setMasterVol(v), min: 0, max: 127, fmt: (v) => String(v).padStart(3) }], { static: [{ line: 1, t: () => 'Layer[' + p2(l() + 1) + '] : ' + String(d.s.lc[l()].vol).padStart(3) }] }); break;
        case 'R5': pg = new ParamPage(this, 'Block No.', [{ line: 2, label: 'Block: ', get: () => d.s.curBlock, set: (v) => { d.switchBlock(v); if (d.fnState.r5) d.fnState.r5.sel = v; }, min: 0, max: 15, fmt: (v) => p2(v + 1) }], { static: [{ line: 1, x: 0, t: lay }] }); break;
        default: return null;
      }
      pg.fnKey = k; pg.o.live = true;
      return pg;
    }

    /* ------------------------- main menu ------------------------- */
    mainMenu() {
      const pg = new ListPage(this, '[Main menu]', [
        { label: '1 Play menu', page: () => this.playMenu() },
        { label: '2 Layer menu', page: () => this.layerMenu() },
        { label: '3 Edit menu', page: () => this.editMenu() },
        { label: '4 Preference menu', page: () => this.prefMenu() },
        { label: '5 File menu', page: () => this.fileMenu() },
        { label: '6 Effect menu', page: () => this.effectMenu() },
        { label: '7 Interior menu', page: () => this.interiorMenu() },
        { label: '8 System menu', page: () => this.systemMenu() },
        { label: '9 Recording menu', page: () => this.recMenu() },
      ]);
      return pg;
    }
    val(title, field, o) { return () => new ParamPage(this, title, [Object.assign({ line: 2 }, field)], o); }

    playMenu() {
      const d = this.dev, s = d.s;
      return new ListPage(this, '[Play menu]', [
        { label: 'Hardware Volume', page: this.val('Hardware Volume', { get: () => s.hwVol, set: (v) => d.setHwVol(v), min: 0, max: 127 }) },
        { label: 'Master Tempo', page: this.val('Master Tempo', { label: 'BPM: ', get: () => s.tempo, set: (v) => d.setTempo(v), min: 40, max: 240 }, { ledFn: 'R2' }) },
        { label: 'Master Scale', page: this.val('Master Scale', { get: () => s.scale, set: (v) => d.setScale(v), opts: () => (d.pika ? T.SCALE_NAMES.concat(T.SCALE_NAMES_PIKA) : T.SCALE_NAMES) }) },
        { label: 'Master Transpose', page: this.val('Master Transpose', { get: () => s.transpose, set: (v) => d.setTranspose(v), min: -7, max: 8, fmt: sgn }, { ledFn: 'R3' }) },
        { label: 'Master Loop Speed', page: this.val('Master Loop Speed', { get: () => d.L(s.curLayer).speed, set: (v) => d.setMasterSpeed(v), opts: () => d.speeds(), fmt: T.loopSpeedName }) },
        { label: 'Master Loop Point', page: () => this.masterLoopPage() },
        { label: 'Reset Loop Timing', page: () => this.confirm('Reset Loop Timing', () => { d.resetTiming(); this.pop(); }) },
        { label: 'Mute', page: this.val('Mute', { get: () => (s.mute ? 'ON' : 'OFF'), set: (v) => d.setMute(v === 'ON'), opts: ['OFF', 'ON'] }) },
      ]);
    }
    masterLoopPage() {
      const d = this.dev, L = () => d.L(0);
      const st = { top: L().top, end: L().end };
      const apply = () => d.setMasterLoop(st.top, st.end);
      return new ParamPage(this, 'Master Loop Point', [{
        line: 2, get: () => st.top, set: (v) => { const w = st.end - st.top; st.top = clamp(v, 0, 15 - w); st.end = st.top + w; apply(); }, min: 0, max: 15,
        fmt: () => 'TOP:' + String(st.top + 1).padStart(2) + ' / END:' + String(st.end + 1).padStart(2),
      }], {
        leds: (out) => { for (let y = 8; y < 16; y++) out[y * 16 + st.top] = 0.82; for (let y = 0; y < 8; y++) out[y * 16 + st.end] = 0.82; return true; },
        led: (e) => { if (e.a === 'up') return true; if (e.y >= 8) { st.top = e.x; st.end = Math.max(st.end, st.top); } else st.end = Math.max(e.x, st.top); apply(); return true; },
      });
    }
    confirm(title, fn, sub) {
      let v = 'OK';
      return new ParamPage(this, title, [{ line: 2, get: () => v, set: (x) => { v = x; }, opts: ['OK', 'CANCEL'] }],
        { static: sub ? [{ line: 1, t: sub }] : [], onOk: () => { if (v === 'OK') fn(); else this.pop(); } });
    }

    layerMenu() {
      const d = this.dev, s = d.s, l = () => s.curLayer, lc = () => s.lc[s.curLayer], lay = () => ' Layer[' + p2(l() + 1) + ']';
      const st1 = [{ line: 1, x: 0, t: lay }];
      const animTypes = () => T.ANIM_TYPES.concat(d.pika ? T.ANIM_TYPES_PIKA : []);
      return new ListPage(this, '[Layer menu]', [
        { label: 'Instrument', page: this.val('Instrument', { get: () => lc().voice, set: (v) => d.setVoice(l(), v), min: 0, max: 255, fmt: () => this.instStr(l()) }, { static: st1, ledFn: 'L1' }) },
        { label: 'Volume', page: this.val('Volume', { line: 1, x: 0, label: () => lay() + ' : ', get: () => lc().vol, set: (v) => d.setVolume(l(), v), min: 0, max: 127, fmt: (v) => String(v).padStart(3) }, { ledFn: 'R4' }) },
        { label: 'Loop Speed', page: this.val('Loop Speed', { get: () => d.L(l()).speed, set: (v) => d.setSpeed(l(), v), opts: () => d.speeds(), fmt: T.loopSpeedName }, { static: st1, ledFn: 'L5' }) },
        { label: 'Sound Length', page: this.val('Sound Length', { get: () => d.L(l()).len, set: (v) => d.setLen(l(), v), min: 10, max: 9990, step: 10, fmt: (v) => v + 'msec' }, { static: st1, ledFn: 'L2' }) },
        { label: 'Panpot', page: this.val('Panpot', { get: () => lc().pan, set: (v) => d.setPan(l(), v), min: -64, max: 63, fmt: panStr }, { static: st1 }) },
        {
          label: 'Animation', page: () => new ParamPage(this, 'Animation', [
            { line: 2, label: 'Type:', get: () => lc().anim.type, set: (v) => { lc().anim.type = v; }, opts: animTypes, wrap: true },
            { line: 3, label: 'Size:', get: () => lc().anim.size, set: (v) => { lc().anim.size = v; }, min: 1, max: 22, fmt: (v) => String(v).padStart(2) },
            { line: 3, x: 54, get: () => lc().anim.dir, set: (v) => { lc().anim.dir = v; }, opts: ['Expand', 'Shrink', 'Exp/Shr', 'None'] },
          ], { static: st1 }),
        },
      ]);
    }

    editMenu() {
      const d = this.dev, s = d.s, m = this;
      const withUndo = (fn) => { const before = d.snapshotBlocks(); fn(); m.pop(); m.push(new UndoPage(m, () => d.restoreBlocks(before))); };
      const copyBlock = () => {
        let dst = (s.curBlock + 1) % 16;
        return new ParamPage(m, 'Copy this Block', [{ line: 2, label: 'Dest. Block: ', get: () => dst, set: (v) => { dst = v; }, min: 0, max: 15, fmt: (v) => p2(v + 1) }], {
          static: [{ line: 1, t: () => 'Block[' + p2(s.curBlock + 1) + ']' }],
          leds: (out) => { for (let y = 0; y < 16; y++) out[y * 16 + dst] = 0.82; return true; },
          led: (e) => { dst = e.x; return true; },
          onOk: () => withUndo(() => d.copyBlockTo(s.curBlock, dst)),
        });
      };
      const copyLayer = () => {
        let db = (s.curBlock + 1) % 16, dl = s.curLayer;
        return new ParamPage(m, 'Copy this Layer', [
          { line: 2, label: 'Dest. Block: ', get: () => db, set: (v) => { db = v; }, min: 0, max: 15, fmt: (v) => p2(v + 1) },
          { line: 3, label: 'Dest. Layer: ', get: () => dl, set: (v) => { dl = v; }, min: 0, max: 15, fmt: (v) => p2(v + 1) },
        ], {
          static: [{ line: 1, t: () => 'Block[' + p2(s.curBlock + 1) + '] Layer[' + p2(s.curLayer + 1) + ']' }],
          leds: (out) => { for (let i = 0; i < 16; i++) { out[i * 16 + db] = 0.5; out[dl * 16 + i] = 0.5; } out[dl * 16 + db] = 1; return true; },
          led: (e) => { db = e.x; dl = e.y; return true; },
          onOk: () => {
            if (T.MODE_OF_LAYER[dl] !== T.MODE_OF_LAYER[s.curLayer]) { m.pop(); m.msg(['Copy this Layer', ' Mode different.', " Can't copy!"], 2000); return; }
            withUndo(() => { d.s.blocks[db].layers[dl] = T.cloneLayer(d.L(s.curLayer)); });
          },
        });
      };
      return new ListPage(this, '[Edit menu]', [
        { label: 'Copy this Block', page: copyBlock },
        { label: 'Clear this Block', page: () => this.confirm('Clear this Block', () => withUndo(() => { d.clearBlock(s.curBlock); d.flashAll('clearAll'); }), () => 'Block[' + p2(s.curBlock + 1) + ']') },
        { label: 'Copy this Layer', page: copyLayer },
        { label: 'Clear this Layer', page: () => this.confirm('Clear this Layer', () => withUndo(() => { d.clearLayer(s.curLayer); d.flashAll('clear'); }), () => 'Block[' + p2(s.curBlock + 1) + '] Layer[' + p2(s.curLayer + 1) + ']') },
        { label: 'Clear All Blocks', page: () => this.confirm('Clear All Blocks', () => withUndo(() => { d.clearAll(); d.flashAll('clearAll'); })) },
        { label: 'Reset All Blocks', page: () => this.confirm('Reset All Blocks', () => { const bl = d.snapshotBlocks(), lc = JSON.parse(JSON.stringify(s.lc)); d.resetAllBlocks(); d.flashAll('clearAll'); m.pop(); m.push(new UndoPage(m, () => { d.restoreBlocks(bl); s.lc = lc; d.applyAll(); })); }) },
      ]);
    }

    prefMenu() {
      const d = this.dev, s = d.s, onoff = (k) => ({ get: () => (s[k] ? 'ON' : 'OFF'), set: (v) => { s[k] = v === 'ON'; }, opts: ['OFF', 'ON'] });
      return new ListPage(this, '[Preference menu]', [
        { label: 'Quantize', page: this.val('Quantize', onoff('quantize')) },
        { label: 'Push Sensitivity', page: this.val('Push Sensitivity', { get: () => s.pushSens, set: (v) => { s.pushSens = v; }, min: 50, max: 500, step: 10, fmt: (v) => v + 'msec' }) },
        { label: 'Master Tuning', page: this.val('Master Tuning', { get: () => s.tuning, set: (v) => { s.tuning = v; d.synth.setTuning(v); }, min: -100, max: 100, fmt: (v) => v + 'CENT' }) },
        { label: 'Local Control', page: this.val('Local Control', onoff('local')) },
        { label: 'Synchronize', page: this.val('Synchronize', { get: () => s.sync, set: (v) => { s.sync = v; }, opts: ['MASTER', 'SLAVE'] }) },
        { label: 'Loop Indicator', page: this.val('Loop Indicator', onoff('loopInd')) },
      ]);
    }

    fileMenu() {
      const f = this.files, m = this;
      const ops = (type) => () => {
        let op = 'Load';
        const list = type === 'SONG' ? ['Load', 'Rename', 'Delete'] : type === 'SMPL' ? ['Load', 'Save', 'Rename', 'Delete', 'Info'] : ['Load', 'Save', 'Rename', 'Delete'];
        return new ParamPage(m, TYPE_TITLE[type], [{ line: 2, label: 'Operation: ', get: () => op, set: (v) => { op = v; }, opts: list, wrap: true }], {
          onOk: () => {
            if (op === 'Info') m.push(new MsgPage(m, ['Samplings: Info'].concat([0, 1, 2].map((i) => ' ' + (i + 1) + '.' + (f.userData[i] ? f.userData[i].name : '--------').slice(0, 16))), 0));
            else if (op === 'Save' && type === 'SMPL') m.pickUserSlot(null);
            else if (op === 'Save') f.defaultName(type).then((n) => m.push(new NamePage(m, 'Input File Name', n, (name) => m.saveChecked(type, name, () => f.save(type, name)))));
            else if (op === 'Load') m.push(new FileListPage(m, type, 'Load', (name) => { m.pop(); if (type === 'SMPL') m.pickUserSlot(name); else m.run(f.load(type, name), 'Loading...'); }));
            else if (op === 'Delete') m.push(new FileListPage(m, type, 'Delete', (name) => { m.pop(); m.push(m.confirm('Delete ' + name.slice(0, 12), () => { m.pop(); m.run(f.del(type, name), 'Deleting...'); })); }));
            else if (op === 'Rename') m.push(new FileListPage(m, type, 'Rename', (name) => { m.pop(); m.push(new NamePage(m, 'Input File Name', name, (nn) => m.run(f.rename(type, name, nn), 'Renaming...'))); }));
          },
        });
      };
      return new ListPage(this, '[File menu]', ['SONG', 'ALLB', 'BLCK', 'LAYR', 'SETT', 'SMPL'].map((t) => ({ label: TYPE_TITLE[t], page: ops(t) })));
    }
    pickUserSlot(name) { // name given: load file -> user memory; null: save user memory -> file
      let slot = 0; const f = this.files, load = name !== null;
      const cur = () => (f.userData[slot] ? f.userData[slot].name : '--------');
      this.push(new ParamPage(this, load ? 'Samplings: Load' : 'Samplings: Save', [{ line: 1, label: load ? 'Dest.= ' : 'Sour.= ', get: () => slot, set: (v) => { slot = v; }, min: 0, max: 2, fmt: (v) => 'User' + (v + 1) }],
        {
          static: [{ line: 2, x: 0, t: () => ('[' + (load ? name : cur())).padEnd(19).slice(0, 19) + ']' }],
          onOk: () => {
            this.pop();
            if (load) this.run(f.loadSampling(name, slot), 'Loading...');
            else if (!f.userData[slot]) this.msg(['Samplings: Save', '', ' User' + (slot + 1) + ' is empty'], 1600);
            else f.defaultName('SMPL').then((n) => this.push(new NamePage(this, 'Input File Name', f.userData[slot].name.slice(0, 16) || n, (nm) => this.saveChecked('SMPL', nm, () => f.saveSampling(slot, nm)))));
          },
        }));
    }
    saveChecked(type, name, fn) { // overwrite confirmation (Manual p.110)
      this.files.exists(type, name).then((ex) => {
        if (!ex) { this.run(fn(), 'Saving...'); return; }
        let v = 'OK';
        this.push(new ParamPage(this, TYPE_TITLE[type].replace('Current ', '') + ':', [{ line: 3, x: 90, get: () => v, set: (x) => { v = x; }, opts: ['OK', 'CANCEL'] }], {
          static: [{ line: 1, t: '"' + name + '"' }, { line: 2, t: 'Already Exists!' }, { line: 3, t: 'Overwrite?' }],
          onOk: () => { this.pop(); if (v === 'OK') this.run(fn(), 'Saving...'); },
        }));
      });
    }
    run(promise, busy) { // async file operation with busy / result messages
      const pg = new MsgPage(this, ['', '', '   ' + busy], 0); this.push(pg);
      promise.then((msg) => { if (this.page === pg) this.pop(); if (msg !== null) this.msg(['', '', '   ' + (msg || 'Completed!')], 1000); })
        .catch((err) => { if (this.page === pg) this.pop(); this.msg(['', ' Error:', ' ' + String(err.message || err).slice(0, 19)], 2200); });
    }

    effectMenu() {
      const d = this.dev, s = d.s;
      return new ListPage(this, '[Effect menu]', [
        { label: 'Reverb Type', page: this.val('Reverb Type', { get: () => s.revType, set: (v) => { s.revType = v; d.setFx(); }, opts: T.REVERB_TYPES }) },
        { label: 'Reverb Param', page: () => new ParamPage(this, () => 'Reverb:' + s.revType, [{ line: 2, label: 'Param  ', get: () => s.revParam, set: (v) => { s.revParam = v; d.setFx(); }, min: 0, max: 127 }]) },
        { label: 'Chorus Type', page: this.val('Chorus Type', { get: () => s.choType, set: (v) => { s.choType = v; d.setFx(); }, opts: T.CHORUS_TYPES }) },
        { label: 'Chorus Param', page: () => new ParamPage(this, () => 'Chorus:' + (s.choType === 'NO EFFECT' ? '' : s.choType), [{ line: 2, label: 'Param  ', get: () => s.choParam, set: (v) => { s.choParam = v; d.setFx(); }, min: 0, max: 127 }]) },
      ]);
    }

    interiorMenu() {
      const d = this.dev, it = d.s.interior, f = this.files, onoff = (k) => ({ get: () => (it[k] ? 'ON' : 'OFF'), set: (v) => { it[k] = v === 'ON'; }, opts: ['OFF', 'ON'] });
      return new ListPage(this, '[Interior menu]', [
        { label: 'Interior START', page: () => new ParamPage(this, 'Interior START', [{ line: 2, ro: true, get: () => 'START', set() {} }], { onOk: () => { this.home(); it.saver = 'Interior'; f.startInterior(it.type); } }) },
        { label: 'Interior Type', page: this.val('Interior Type', { get: () => it.type, set: (v) => { it.type = v; }, opts: T.INTERIOR_TYPES }) },
        { label: 'Saver Type', page: this.val('Saver Type', { get: () => it.saver, set: (v) => { it.saver = v; }, opts: ['Interior', 'Power Save', 'OFF'] }) },
        { label: 'Saver Time', page: this.val('Saver Time', { get: () => it.saverTime, set: (v) => { it.saverTime = v; }, min: 1, max: 60, fmt: (v) => v + 'min' }) },
        { label: 'Time Signal ON/OFF', page: this.val('Time Signal ON/OFF', onoff('timeSig')) },
        { label: 'Alarm ON/OFF', page: this.val('Alarm ON/OFF', onoff('alarm')) },
        {
          label: 'Set Alarm', page: () => new ParamPage(this, 'Set Alarm', [
            { line: 2, x: 46, get: () => it.alarmH, set: (v) => { it.alarmH = v; }, min: 0, max: 23, fmt: p2 },
            { line: 2, x: 58, label: ':', get: () => it.alarmM, set: (v) => { it.alarmM = v; }, min: 0, max: 59, fmt: p2 },
          ]),
        },
        { label: 'SaveAs Time Signal', page: () => this.confirm('SaveAs Time Signal', () => { f.saveSignal('timeSigBlock'); this.pop(); this.msg(['', '', '   Completed!']); }, () => 'Block[' + p2(d.s.curBlock + 1) + ']') },
        { label: 'Save As Alarm', page: () => this.confirm('Save As Alarm', () => { f.saveSignal('alarmBlock'); this.pop(); this.msg(['', '', '   Completed!']); }, () => 'Block[' + p2(d.s.curBlock + 1) + ']') },
        { label: 'Clock Adjust', page: () => this.clockAdjust() },
      ]);
    }
    clockAdjust() {
      const d = this.dev, it = d.s.interior;
      const base = d.clockNow(); const st = { Y: base.getFullYear() % 100, M: base.getMonth() + 1, D: base.getDate(), h: base.getHours(), m: base.getMinutes() };
      const fld = (k, line, x, min, max, lab, f) => ({ line, x, label: lab, get: () => st[k], set: (v) => { st[k] = v; }, min, max, fmt: f || p2 });
      return new ParamPage(this, 'Clock Adjust', [fld('Y', 1, 30, 0, 99, 'Year:', (v) => '20' + p2(v)), fld('M', 2, 30, 1, 12, 'Day :'), fld('D', 2, 72, 1, 31, '/'), fld('h', 3, 30, 0, 23, 'Time:'), fld('m', 3, 72, 0, 59, ':')], {
        static: [{ line: 3, x: 90, t: ':00' }],
        onOk: () => { const t = new Date(2000 + st.Y, st.M - 1, st.D, st.h, st.m, 0); it.clockOffset = t.getTime() - Date.now(); this.pop(); },
      });
    }

    systemMenu() {
      const d = this.dev, f = this.files;
      return new ListPage(this, '[System menu]', [
        { label: 'Save As Default', page: () => this.confirm('Save As Default', () => { f.saveDefault(); this.pop(); this.msg(['', '', '   Completed!']); }) },
        { label: 'SD Format', page: () => this.confirm('SD Format', () => { this.pop(); this.run(f.format(), 'Formatting...'); }, 'Are you sure?') },
        { label: 'Owner Name', page: () => new NamePage(this, 'Owner Name', d.s.owner === 'No Name' ? '' : d.s.owner, (n) => { d.s.owner = n; f.autoBackup(); }) },
        { label: 'Version Check', page: () => new MsgPage(this, ['Version Check', ' Web Emulator ' + T.VERSION, ' Pika Blue: ' + (d.pika ? 'ON' : 'OFF'), ' 2026'], 0) },
        { label: 'Factory Reset', page: () => this.confirm('Factory Reset', () => { this.home(); f.factoryReset(); }, 'Are you sure?') },
      ]);
    }
    recMenu() {
      return new ListPage(this, '[Recording menu]', [
        { label: 'Recording', page: () => new ParamPage(this, '[Recording menu]', [{ line: 2, x: 48, ro: true, get: () => 'START', set() {} }], { onOk: () => { this.home(); this.files.startRecording(); } }) },
      ]);
    }
    askSaveSong(song) { // after recording
      this.home();
      this.push(new ParamPage(this, 'Save this Song?', [{ line: 2, x: 52, ro: true, get: () => 'OK', set() {} }], {
        onOk: () => { this.pop(); this.files.defaultName('SONG').then((n) => this.push(new NamePage(this, 'Input File Name', n, (name) => this.saveChecked('SONG', name, () => this.files.saveSong(song, name))))); },
      }));
    }
  }
  T.Menu = Menu;
})(window.TNR);
