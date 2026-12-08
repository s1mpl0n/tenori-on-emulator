/* TENORI-ON Web Emulator – Web MIDI (MIDI OUT: notes per layer channel + clock,
 * MIDI IN: play the internal tone generator, slave clock, volume / pan / program) */
'use strict';
(function (T) {
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  class MIDI {
    constructor(dev) { this.dev = dev; this.access = null; this.inPort = null; this.held = new Map(); this.bank = new Array(16).fill(0); }
    get supported() { return !!navigator.requestMIDIAccess; }
    async enable() {
      // errors carry an i18n key in .code; the UI shows the translated text
      if (!window.isSecureContext) throw Object.assign(new Error('Web MIDI requires HTTPS (or localhost)'), { code: 'midi.insecure' });
      if (!this.supported) throw Object.assign(new Error('This browser does not support Web MIDI'), { code: 'midi.unsupported' });
      if (!this.access) { this.access = await navigator.requestMIDIAccess({ sysex: false }); this.access.onstatechange = () => this.dev.emit('midi'); }
      return this.ports();
    }
    ports() {
      if (!this.access) return { ins: [], outs: [] };
      const m = (it) => [...it.values()].map((p) => ({ id: p.id, name: p.name || p.id }));
      return { ins: m(this.access.inputs), outs: m(this.access.outputs) };
    }
    setOut(id) {
      const p = id && this.access ? this.access.outputs.get(id) : null;
      this.dev.midiOut = p ? { send: (data, ts) => { try { p.send(data, ts); } catch (e) { /* port gone */ } } } : null;
    }
    setIn(id) {
      if (this.inPort) this.inPort.onmidimessage = null;
      this.inPort = id && this.access ? this.access.inputs.get(id) : null;
      if (this.inPort) this.inPort.onmidimessage = (m) => this.onMessage(m);
      this.dev.midiIn = !!this.inPort;
    }
    onMessage(m) {
      const d = this.dev, data = m.data, st = data[0];
      if (!d.power || !d.synth.ready) return;
      const now = d.synth.now();
      const slave = d.s.sync === 'SLAVE';
      if (st === 0xF8) { if (slave && d.running) d.midiClock(now + 0.03); return; }
      if (st === 0xFA) { if (slave) { d.resetTiming(); d.running = true; d.emit('run'); } return; }
      if (st === 0xFB) { if (slave) { d.running = true; d.emit('run'); } return; }
      if (st === 0xFC) { if (slave) { d.running = false; d.emit('run'); } return; }
      if (st >= 0xF0) return;
      const ty = st & 0xF0, ch = st & 15, a = data[1], b = data[2];
      if (ty === 0x90 && b > 0) this.noteOn(ch, a, b, now);
      else if (ty === 0x80 || ty === 0x90) this.noteOff(ch, a, now);
      else if (ty === 0xB0) {
        if (a === 0) this.bank[ch] = b & 1;
        else if (a === 7) { d.setVolume(ch, b); d.emit('param'); }
        else if (a === 10) { d.setPan(ch, b - 64); d.emit('param'); }
        else if (a === 120 || a === 123) { this.held.forEach((h) => d.releaseNote(h, now)); this.held.clear(); }
      } else if (ty === 0xC0) d.setVoice(ch, clamp(this.bank[ch] * 128 + a, 0, 255));
    }
    noteOn(ch, note, vel, t) {
      const d = this.dev, v = d.s.lc[ch].voice, k = ch + ':' + note;
      if (this.held.has(k)) this.noteOff(ch, note, t);
      const key = T.isKit(v) ? clamp(note - 36, 0, 15) : note;
      const h = d.synth.play(ch, v, key, t, null, clamp(vel / 127, 0.05, 1));
      if (h) this.held.set(k, h);
      const x = ((note % 16) + 16) % 16, y = clamp(Math.round((note - 36) / 4), 0, 15);
      if (ch === d.s.curLayer) d.animate(ch, x, y, t);
    }
    noteOff(ch, note, t) { const k = ch + ':' + note, h = this.held.get(k); if (h) { if (h.release) h.release(t); this.held.delete(k); } }
  }
  T.MIDI = MIDI;
})(window.TNR);
