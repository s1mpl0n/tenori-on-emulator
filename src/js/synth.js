/* TENORI-ON Web Emulator – audio engine
 * Hybrid engine: percussive / plucked / bell voices are rendered offline in JS
 * (cached multisamples, every 4 semitones), sustained voices run as live
 * Web Audio graphs. 32-note polyphony, reverb + chorus/flanger, user voices
 * (WAV or TNW files – TNW format decoding after Pika Blue's documentation).
 */
'use strict';
(function (T) {
  const SR = 32000;            // offline render rate
  const TAU = Math.PI * 2;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  T.mtof = mtof;
  const rnd = () => Math.random() * 2 - 1;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  /* ================================================================== */
  /* Offline DSP helpers                                                 */
  class BQ { // RBJ biquad, time-variable
    constructor(type, f, q, sr) { this.t = type; this.q = q || 0.707; this.sr = sr; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f); }
    set(f) {
      const w0 = TAU * clamp(f, 10, this.sr * 0.45) / this.sr, cs = Math.cos(w0), sn = Math.sin(w0), al = sn / (2 * this.q);
      let b0, b1, b2; const a0 = 1 + al;
      if (this.t === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
      else if (this.t === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
      else { b0 = al; b1 = 0; b2 = -al; }
      this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cs / a0; this.a2 = (1 - al) / a0;
    }
    run(x) {
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
    }
  }
  const blep = (t, dt) => {
    if (t < dt) { t /= dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
  };
  function osc(w, ph, dt) { // ph in [0,1)
    switch (w) {
      case 'sine': return Math.sin(TAU * ph);
      case 'tri': return 1 - 4 * Math.abs(ph - 0.5);
      case 'saw': return 2 * ph - 1 - blep(ph, dt);
      default: {
        const duty = w === 'p25' ? 0.25 : w === 'p12' ? 0.125 : 0.5;
        let v = ph < duty ? 1 : -1;
        v += blep(ph, dt); v -= blep((ph + 1 - duty) % 1, dt);
        return v;
      }
    }
  }
  const WAVE_GAIN = { sine: 1, tri: 0.95, saw: 0.55, sq: 0.45, p25: 0.5, p12: 0.55 };
  const buf = (sec, sr) => new Float32Array(Math.max(1, Math.ceil(sec * sr)));

  function addEcho(chs, sr, e) {
    const D = Math.round(e[0] * sr), fb = e[1];
    let n = 0, g = 1; while (g * fb > 0.03 && n < 10) { g *= fb; n++; }
    const len = chs[0].length;
    const outs = [new Float32Array(len + D * n), new Float32Array(len + D * n)];
    for (let c = 0; c < 2; c++) outs[c].set(chs[Math.min(c, chs.length - 1)]);
    for (let k = 1; k <= n; k++) {
      const gk = Math.pow(fb, k), off = D * k, dst = outs[k % 2]; const src = chs[0];
      for (let i = 0; i < len; i++) dst[i + off] += src[i] * gk;
    }
    return outs;
  }
  function normalize(chs, level) {
    let pk = 1e-9; for (const ch of chs) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > pk) pk = a; }
    const g = level / pk; for (const ch of chs) for (let i = 0; i < ch.length; i++) ch[i] *= g;
    // tiny fade-out at the end to avoid clicks
    for (const ch of chs) { const n = Math.min(64, ch.length); for (let i = 0; i < n; i++) ch[ch.length - 1 - i] *= i / n; }
    return chs;
  }

  /* ---------- modal partial presets [ratio, amp, decayScale] ---------- */
  const PARTIALS = {
    glass: [[1, 1, 1], [2.32, 0.5, 0.6], [4.25, 0.35, 0.45], [6.63, 0.25, 0.3], [9.38, 0.15, 0.2]],
    tubular: [[1, 1, 1], [2.76, 0.55, 0.8], [5.40, 0.4, 0.6], [8.93, 0.25, 0.4], [13.34, 0.12, 0.25]],
    marimba: [[1, 1, 1], [3.93, 0.35, 0.35], [9.7, 0.1, 0.15]],
    xylo: [[1, 1, 1], [3.0, 0.5, 0.5], [6.0, 0.2, 0.3], [9.1, 0.1, 0.2]],
    vibes: [[1, 1, 1], [4.0, 0.3, 0.4], [10.0, 0.1, 0.2]],
    kalimba: [[1, 1, 1], [5.4, 0.3, 0.25], [11.4, 0.12, 0.12]],
    musicbox: [[1, 1, 1], [2.0, 0.25, 0.7], [3.0, 0.12, 0.5], [5.2, 0.15, 0.3], [8.0, 0.05, 0.2]],
    steel: [[1, 1, 1], [2, 0.6, 0.7], [3, 0.35, 0.5], [3.95, 0.2, 0.4], [5.1, 0.15, 0.3]],
    wood: [[1, 1, 1], [2.57, 0.5, 0.4], [4.2, 0.3, 0.25], [6.3, 0.1, 0.15]],
    metal: [[1, 1, 1], [1.41, 0.7, 0.9], [2.23, 0.6, 0.7], [2.92, 0.5, 0.6], [3.81, 0.4, 0.5], [5.0, 0.3, 0.4]],
  };

  /* ================================================================== */
  /* Offline melodic engines: (p, f, sr) -> [channels]                   */
  const ENG = {};

  ENG.fm = (p, f, sr) => {
    const a = p.a || 0.002, d = p.d || 1, len = Math.min(4, a + d * 5.5);
    const L = buf(len, sr), stereo = !!p.cd, R = stereo ? buf(len, sr) : null;
    const fm = f * (p.r || 1), I = p.i || 1, id = p.id || 0.2, is = p.is || 0.04;
    const f2 = f * Math.pow(2, (p.cd || 0) / 1200);
    let pc = 0, pm = 0, pc2 = 0, pm2 = 0;
    for (let n = 0; n < L.length; n++) {
      const t = n / sr;
      const env = t < a ? t / a : Math.exp(-(t - a) / d);
      const idx = I * (is + (1 - is) * Math.exp(-t / id));
      const trem = p.tr ? 1 - p.tr[1] * 0.5 * (1 + Math.sin(TAU * p.tr[0] * t)) : 1;
      pm += fm / sr; pc += f / sr;
      const v = Math.sin(TAU * pc + idx * Math.sin(TAU * pm)) * env * trem;
      if (stereo) {
        pm2 += fm * (f2 / f) / sr; pc2 += f2 / sr;
        const v2 = Math.sin(TAU * pc2 + idx * Math.sin(TAU * pm2)) * env * trem;
        L[n] = v + 0.45 * v2; R[n] = v2 + 0.45 * v;
      } else L[n] = v;
    }
    return stereo ? [L, R] : [L];
  };

  ENG.modal = (p, f, sr) => {
    const parts = p.pr || PARTIALS[p.p || 'glass'];
    const d = p.d || 1, a = p.a || 0.0015, len = Math.min(4, a + d * 5.5);
    const L = buf(len, sr), stereo = !!p.cd, R = stereo ? buf(len, sr) : null;
    const b = p.b === undefined ? 0.7 : p.b;
    const det = Math.pow(2, (p.cd || 0) / 1200);
    for (let k = 0; k < parts.length; k++) {
      const [ratio, amp0, ds] = parts[k];
      const fk = f * ratio; if (fk > sr * 0.45) continue;
      const amp = k === 0 ? amp0 : amp0 * (0.3 + b);
      const dk = d * ds * (k === 0 ? 1 : clamp(Math.pow(600 / fk, 0.25), 0.4, 1.2));
      const w = TAU * fk / sr, w2 = w * det;
      for (let n = 0; n < L.length; n++) {
        const t = n / sr; const env = (t < a ? t / a : 1) * Math.exp(-t / dk);
        if (env < 1e-4 && t > a) break;
        L[n] += Math.sin(w * n) * amp * env;
        if (stereo) R[n] += Math.sin(w2 * n + 0.7) * amp * env;
      }
    }
    if (p.nz) { // strike noise
      const bp = new BQ('bp', Math.min(f * 2.5, 9000), 1.5, sr), bp2 = new BQ('bp', Math.min(f * 2.5, 9000), 1.5, sr);
      const N = Math.min(L.length, Math.floor(0.03 * sr));
      for (let n = 0; n < N; n++) { const e = Math.exp(-n / (0.006 * sr)) * p.nz * 3; const x = rnd() * e; L[n] += bp.run(x); if (stereo) R[n] += bp2.run(x); }
    }
    if (p.tr) for (let n = 0; n < L.length; n++) { const m = 1 - p.tr[1] * 0.5 * (1 + Math.sin(TAU * p.tr[0] * n / sr)); L[n] *= m; if (stereo) R[n] *= m; }
    return stereo ? [L, R] : [L];
  };

  ENG.pluck = (p, f, sr) => { // Karplus-Strong with fractional delay
    const d = p.d || 0.8, len = Math.min(4, d * 5 + 0.05), out = buf(len, sr);
    const b = p.b === undefined ? 0.6 : p.b, c = 0.25 + 0.7 * b; // loop lowpass coefficient
    const g = Math.exp(-1 / (d * f));
    const N = sr / f - (1 - c) / c; // compensate filter delay
    const P = Math.max(2, Math.ceil(N) + 1);
    const ex = new BQ('lp', Math.min(f * (2 + b * 14), sr * 0.45), 0.7, sr);
    const pp = p.pp || 0; const comb = Math.floor(P * pp);
    const tmp = new Float32Array(P);
    for (let i = 0; i < P; i++) tmp[i] = ex.run(rnd());
    for (let i = 0; i < P; i++) out[i] = tmp[i] - (comb > 0 && i >= comb ? tmp[i - comb] : 0) * 0.9;
    let z = 0;
    for (let i = P; i < out.length; i++) {
      const pos = i - N, i0 = Math.floor(pos), fr = pos - i0;
      const x = out[i0] * (1 - fr) + out[i0 + 1] * fr;
      z += c * (x - z);
      out[i] = g * z;
    }
    if (p.bd) { const bp = new BQ('bp', 280, 1.5, sr); for (let i = 0; i < out.length; i++) out[i] += bp.run(out[i]) * 0.6; }
    // gentle attack smoothing
    for (let i = 0; i < 24 && i < out.length; i++) out[i] *= i / 24;
    return [out];
  };

  ENG.piano = (p, f, sr) => {
    const d = (p.d || 2.5) * clamp(Math.pow(261 / f, 0.45), 0.35, 1.6), len = Math.min(4, d * 4 + 0.1);
    const L = buf(len, sr), R = buf(len, sr);
    const B = 0.00035, bri = p.b === undefined ? 0.6 : p.b;
    const det = Math.pow(2, (p.det || 1.8) / 1200);
    const K = Math.min(14, Math.floor(sr * 0.45 / f));
    for (let k = 1; k <= K; k++) {
      const fk = f * k * Math.sqrt(1 + B * k * k);
      const amp = Math.pow(k, -(1.6 - bri)) * (k === 1 ? 1 : 0.8);
      const dk = d / (1 + 0.35 * (k - 1));
      const w1 = TAU * fk / sr, w2 = w1 * det;
      for (let n = 0; n < L.length; n++) {
        const t = n / sr; const env = Math.exp(-t / dk) * (0.75 + 0.25 * Math.exp(-t / 0.15));
        if (env < 1e-4) break;
        const s1 = Math.sin(w1 * n), s2 = Math.sin(w2 * n + k);
        L[n] += (s1 * 0.6 + s2 * 0.4) * amp * env; R[n] += (s1 * 0.4 + s2 * 0.6) * amp * env;
      }
    }
    const ham = new BQ('bp', Math.min(f * 4, 6000), 0.8, sr), hm = (p.ham || 0.5) * 0.6;
    for (let n = 0; n < Math.min(L.length, sr * 0.02); n++) { const x = ham.run(rnd()) * hm * Math.exp(-n / (sr * 0.004)); L[n] += x; R[n] += x; }
    for (let n = 0; n < 40 && n < L.length; n++) { L[n] *= n / 40; R[n] *= n / 40; }
    if (p.el) { for (let n = 0; n < L.length; n++) { L[n] = Math.tanh(L[n] * 1.6); R[n] = Math.tanh(R[n] * 1.6); } }
    if (p.radio) {
      const h1 = new BQ('hp', 500, 0.7, sr), l1 = new BQ('lp', 2800, 0.9, sr), h2 = new BQ('hp', 500, 0.7, sr), l2 = new BQ('lp', 2800, 0.9, sr);
      for (let n = 0; n < L.length; n++) { L[n] = Math.tanh(l1.run(h1.run(L[n])) * 3) + rnd() * 0.004; R[n] = Math.tanh(l2.run(h2.run(R[n])) * 3) + rnd() * 0.004; }
    }
    return [L, R];
  };

  ENG.chip = (p, f, sr) => {
    const rep = p.rep || 1, ri = p.ri || 0.05, d = p.d || 0.2;
    const len = Math.min(4, (rep - 1) * ri + d * 5 + 0.01), out = buf(len, sr);
    const w = p.w || 'sq';
    const lp = p.lp ? new BQ('lp', Math.min(f * p.lp, sr * 0.45), 0.707, sr) : null;
    let ph = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr;
      const r = Math.min(rep - 1, Math.floor(t / ri)), tl = t - r * ri;
      let semi = 0;
      if (p.ps) semi += p.ps * Math.max(0, 1 - tl / (p.pt || 0.02));
      if (p.arp) semi += p.arp[Math.floor(t * (p.ar || 20)) % p.arp.length];
      if (p.vib) semi += p.vib * Math.sin(TAU * (p.vr || 6) * t);
      const fi = f * Math.pow(2, semi / 12);
      const dt = fi / sr; ph += dt; if (ph >= 1) ph -= Math.floor(ph);
      let env = Math.exp(-tl / d) * (tl < 0.001 ? tl / 0.001 : 1);
      if (p.tr) env *= 1 - p.tr[1] * 0.5 * (1 + Math.sin(TAU * p.tr[0] * t));
      let v = osc(w, ph, dt) * env * WAVE_GAIN[w];
      if (lp) v = lp.run(v);
      out[n] = v;
    }
    return [out];
  };

  ENG.sweep = (p, f, sr) => {
    const rep = p.rep || 1, ri = p.ri || 0.05, d = p.d || 0.2, st = p.t || 0.05;
    const len = Math.min(4, (rep - 1) * ri + st + d * 5 + 0.01), out = buf(len, sr);
    const w = p.w || 'sine';
    const lp = p.lp ? new BQ('lp', Math.min(f * p.lp, sr * 0.45), 0.707, sr) : null;
    let ph = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; const r = Math.min(rep - 1, Math.floor(t / ri)), tl = t - r * ri;
      const k = Math.min(1, tl / st);
      let semi = (p.f0 || 0) + ((p.f1 || 0) - (p.f0 || 0)) * k;
      if (p.vib) semi += p.vib * Math.sin(TAU * (p.vr || 8) * t);
      const fi = f * Math.pow(2, semi / 12), dt = fi / sr;
      ph += dt; if (ph >= 1) ph -= Math.floor(ph);
      let env = (tl < 0.002 ? tl / 0.002 : 1) * (tl < st ? 1 : Math.exp(-(tl - st) / d));
      if (p.tr) env *= 1 - p.tr[1] * 0.5 * (1 + Math.sin(TAU * p.tr[0] * t));
      let v = osc(w, ph, dt) * env * WAVE_GAIN[w];
      if (lp) v = lp.run(v);
      out[n] = v;
    }
    return [out];
  };

  ENG.noise = (p, f, sr) => {
    const d = p.d || 0.3, a = p.a || 0.005, len = Math.min(4, a + d * 5), out = buf(len, sr);
    if (p.cr) { // creak: a train of resonant clicks whose rate follows the pitch
      const bp = new BQ('bp', 900 + f, 6, sr); const rate = f / 6; let next = 0;
      for (let n = 0; n < out.length; n++) {
        const t = n / sr; let x = 0;
        if (t >= next) { x = 1; next = t + (1 / rate) * (1 + 0.5 * Math.sin(t * 9) + 0.2 * rnd()); }
        out[n] = bp.run(x * 8) * Math.exp(-t / d);
      }
      return [out];
    }
    const bp = new BQ('bp', f * (p.f || 2), p.q || 2, sr);
    for (let n = 0; n < out.length; n++) {
      const t = n / sr;
      if (p.sw) bp.set(f * (p.f || 2) * (0.5 + 1.5 * Math.min(1, t / (a + d))));
      const env = t < a ? t / a : Math.exp(-(t - a) / d);
      out[n] = bp.run(rnd()) * env;
    }
    return [out];
  };

  /* ---------------- drum primitives (mono, absolute pitch) -------------- */
  const D = {};
  D.kick = (o, sr) => {
    const f0 = o.f0 || 150, f1 = o.f1 || 48, pd = o.pd || 0.04, d = o.d || 0.35, out = buf(d * 5 + 0.03, sr);
    let ph = 0; const dr = o.drive || 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; const fr = f1 + (f0 - f1) * Math.exp(-t / pd); ph += fr / sr;
      let v = Math.sin(TAU * ph) * Math.exp(-t / d) * (t < 0.0015 ? t / 0.0015 : 1);
      v += (o.click === undefined ? 0.3 : o.click) * rnd() * Math.exp(-t / 0.003);
      if (dr) v = Math.tanh(v * (1 + dr)) / Math.tanh(1 + dr);
      out[n] = v;
    }
    return out;
  };
  D.snare = (o, sr) => {
    const f = o.f || 190, td = o.td || 0.07, nd = o.nd || 0.14, out = buf(Math.max(td, nd) * 5 + 0.02, sr);
    const bp = new BQ(o.hp ? 'hp' : 'bp', o.bp || 3000, o.hp ? 0.7 : 0.8, sr), mix = o.mix === undefined ? 0.65 : o.mix;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr;
      const tone = (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.62 * t)) * Math.exp(-t / td);
      const nz = bp.run(rnd()) * Math.exp(-t / nd) * 2.2;
      let v = tone * (1 - mix) + nz * mix;
      if (o.drive) v = Math.tanh(v * (1 + o.drive));
      out[n] = v;
    }
    return out;
  };
  D.clap = (o, sr) => {
    const n0 = o.n || 3, gap = o.gap || 0.011, d = o.d || 0.14, out = buf(n0 * gap + d * 5, sr);
    const bp = new BQ('bp', o.bp || 1300, 1.2, sr);
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; const k = Math.floor(t / gap);
      const env = k < n0 ? Math.exp(-(t - k * gap) / 0.004) : Math.exp(-(t - n0 * gap) / d);
      out[n] = bp.run(rnd()) * env * 2.5;
    }
    return out;
  };
  const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
  D.hat = (o, sr) => {
    const d = o.d || 0.05, out = buf(d * 5 + 0.01, sr);
    const hp = new BQ('hp', o.hp || 7000, 0.7, sr), bp = new BQ('bp', (o.hp || 7000) * 1.4, 0.6, sr);
    const ph = new Float32Array(6); const k = o.m || 1;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; let m = 0;
      for (let i = 0; i < 6; i++) { ph[i] += METAL[i] * k / sr; m += (ph[i] % 1) < 0.5 ? 1 : -1; }
      const x = m / 6 * 0.7 + rnd() * 0.5;
      out[n] = bp.run(hp.run(x)) * Math.exp(-t / d) * (t < 0.001 ? t / 0.001 : 1) * 2.5;
    }
    return out;
  };
  D.tom = (o, sr) => {
    const f0 = o.f0 || 200, f1 = o.f1 || 140, d = o.d || 0.3, out = buf(d * 5 + 0.02, sr);
    let ph = 0; const lp = new BQ('lp', 3000, 0.7, sr);
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; const fr = f1 + (f0 - f1) * Math.exp(-t / 0.06); ph += fr / sr;
      out[n] = Math.sin(TAU * ph) * Math.exp(-t / d) + (o.pure ? 0 : lp.run(rnd()) * 0.3 * Math.exp(-t / 0.02));
    }
    return out;
  };
  D.rim = (o, sr) => {
    const f = o.f || 1700, d = o.d || 0.025, out = buf(d * 6 + 0.01, sr); const bp = new BQ('bp', f, 6, sr);
    for (let n = 0; n < out.length; n++) { const t = n / sr; out[n] = (bp.run(rnd()) * 3 + Math.sin(TAU * f * 0.47 * t) * 0.6) * Math.exp(-t / d); }
    return out;
  };
  D.cow = (o, sr) => {
    const f1 = o.f1 || 560, f2 = o.f2 || 835, d = o.d || 0.2, out = buf(d * 5 + 0.01, sr); const bp = new BQ('bp', (f1 + f2) * 0.9, 1.5, sr);
    let p1 = 0, p2 = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; p1 += f1 / sr; p2 += f2 / sr;
      const x = ((p1 % 1) < 0.5 ? 1 : -1) + ((p2 % 1) < 0.5 ? 1 : -1);
      out[n] = bp.run(x) * (0.6 * Math.exp(-t / 0.02) + 0.4 * Math.exp(-t / d)) * 1.5;
    }
    return out;
  };
  D.clave = (o, sr) => {
    const f = o.f || 2500, d = o.d || 0.05, out = buf(d * 6, sr);
    for (let n = 0; n < out.length; n++) { const t = n / sr; out[n] = Math.sin(TAU * f * t) * Math.exp(-t / d); }
    return out;
  };
  D.shaker = (o, sr) => {
    const d = o.d || 0.08, a = o.a || 0.015, out = buf(a + d * 5, sr); const hp = new BQ('hp', o.hp || 6000, 0.7, sr);
    for (let n = 0; n < out.length; n++) { const t = n / sr; out[n] = hp.run(rnd()) * (t < a ? t / a : Math.exp(-(t - a) / d)) * 1.8; }
    return out;
  };
  D.tamb = (o, sr) => {
    const d = o.d || 0.2, out = buf(d * 5, sr); const bp = new BQ('bp', 8500, 4, sr), hp = new BQ('hp', 5000, 0.7, sr);
    for (let n = 0; n < out.length; n++) { const t = n / sr; const x = rnd(); out[n] = (bp.run(x) * 3 + hp.run(x) * 0.6) * Math.exp(-t / d) * (1 + 0.5 * Math.sin(TAU * 18 * t)); }
    return out;
  };
  D.cym = (o, sr) => {
    const d = o.d || 1.2, out = buf(d * 4.5, sr); const hp = new BQ('hp', o.hp || 4500, 0.7, sr);
    const ph = new Float32Array(6);
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; let m = 0;
      for (let i = 0; i < 6; i++) { ph[i] += METAL[i] * 2.3 / sr; m += (ph[i] % 1) < 0.5 ? 1 : -1; }
      out[n] = hp.run(m / 6 * 0.5 + rnd() * 0.8) * (0.4 * Math.exp(-t / 0.05) + 0.6 * Math.exp(-t / d)) * (t < 0.002 ? t / 0.002 : 1) * 1.6;
    }
    return out;
  };
  D.conga = (o, sr) => {
    const f = o.f || 300, d = o.d || 0.25, out = buf(d * 5 + 0.02, sr); const bp = new BQ('bp', o.slap ? 2500 : 1200, 1, sr);
    let ph = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; ph += f * (1 + 0.15 * Math.exp(-t / 0.02)) / sr;
      out[n] = Math.sin(TAU * ph) * Math.exp(-t / d) + bp.run(rnd()) * Math.exp(-t / 0.008) * (o.slap ? 2.5 : 0.8);
    }
    return out;
  };
  D.wood = (o, sr) => {
    const f = o.f || 800, d = o.d || 0.06, out = buf(d * 6 + 0.01, sr);
    for (let n = 0; n < out.length; n++) { const t = n / sr; out[n] = (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2.55 * t) * Math.exp(-t / 0.01)) * Math.exp(-t / d) + rnd() * Math.exp(-t / 0.0015) * 0.4; }
    return out;
  };
  D.snap = (o, sr) => {
    const d = o.d || 0.03, out = buf(d * 6 + 0.005, sr); const bp = new BQ('bp', o.bp || 2600, 2.5, sr);
    for (let n = 0; n < out.length; n++) { const t = n / sr; out[n] = bp.run(rnd()) * Math.exp(-t / d) * (t < 0.0008 ? t / 0.0008 : 1) * 4; }
    return out;
  };
  D.stomp = (o, sr) => {
    const f = o.f || 75, d = o.d || 0.2, out = buf(d * 5 + 0.02, sr); const lp = new BQ('lp', 400, 0.8, sr);
    let ph = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; ph += f * (1 + 0.6 * Math.exp(-t / 0.015)) / sr;
      out[n] = Math.sin(TAU * ph) * Math.exp(-t / d) + lp.run(rnd()) * (o.noise === undefined ? 1.2 : o.noise) * Math.exp(-t / (d * 0.4));
    }
    return out;
  };
  D.mouth = (o, sr) => { // beatbox elements
    const kind = o.k, out = buf(0.4, sr);
    const f1 = new BQ('bp', o.f || 1000, o.q || 2, sr), lp = new BQ('lp', o.f || 800, 1, sr), hp = new BQ('hp', o.f || 6000, 0.7, sr);
    let ph = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; let v = 0;
      if (kind === 'k') { ph += (45 + 60 * Math.exp(-t / 0.02)) / sr; v = Math.sin(TAU * ph) * Math.exp(-t / 0.09) + lp.run(rnd()) * Math.exp(-t / 0.01) * 1.5; }
      else if (kind === 's') { v = lp.run(rnd()) * (t < 0.004 ? t / 0.004 : Math.exp(-(t - 0.004) / (o.d || 0.1))) * 2; }
      else if (kind === 'h') { v = hp.run(rnd()) * (t < 0.003 ? t / 0.003 : Math.exp(-(t - 0.003) / (o.d || 0.04))) * 1.5; }
      else if (kind === 'hum') { ph += (o.f || 150) * (1 - 0.1 * t) / sr; v = (Math.sin(TAU * ph) + 0.4 * Math.sin(2 * TAU * ph)) * Math.exp(-t / (o.d || 0.2)) * (t < 0.01 ? t / 0.01 : 1); }
      else if (kind === 'click') { v = f1.run(rnd()) * Math.exp(-t / 0.002) * 5; }
      else if (kind === 'pop') { ph += (o.f || 400) * (1 + 2 * Math.exp(-t / 0.005)) / sr; v = Math.sin(TAU * ph) * Math.exp(-t / 0.02); }
      out[n] = v;
    }
    return out;
  };
  D.tabla = (o, sr) => {
    const f = o.f || 350, d = o.d || 0.5, out = buf(d * 5 + 0.02, sr); let p1 = 0;
    const bend = o.bend || 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / sr; const fr = f * Math.pow(2, bend * Math.min(1, t / 0.12) / 12); p1 += fr / sr;
      let v = Math.sin(TAU * p1) + (o.ring ? 0.5 * Math.sin(TAU * p1 * 2) + 0.3 * Math.sin(TAU * p1 * 3) + 0.2 * Math.sin(TAU * p1 * 4.1) : 0);
      out[n] = v * Math.exp(-t / d) + rnd() * Math.exp(-t / 0.003) * 0.5;
    }
    return out;
  };
  const modalHit = (f, ratios, d, sr, noise) => {
    const out = buf(Math.min(4, d * 5), sr);
    ratios.forEach((r, k) => {
      const w = TAU * f * r / sr; if (f * r > sr * 0.45) return; const a = 1 / (1 + k * 0.5), dk = d / (1 + k * 0.3);
      for (let n = 0; n < out.length; n++) { const e = Math.exp(-n / sr / dk); if (e < 1e-4) break; out[n] += Math.sin(w * n + k) * a * e; }
    });
    if (noise) for (let n = 0; n < sr * 0.02; n++) out[n] += rnd() * noise * Math.exp(-n / (sr * 0.004));
    return out;
  };
  D.gong = (o, sr) => modalHit(o.f || 110, [1, 1.48, 1.97, 2.53, 3.1, 4.2, 5.4], o.d || 2.5, sr, 0.3);
  D.metal = (o, sr) => modalHit(o.f || 400, [1, 1.6, 2.3, 3.1, 4.4, 5.9], o.d || 0.5, sr, 0.8);
  D.bell = (o, sr) => modalHit(o.f || 900, [1, 2.76, 5.4, 8.93], o.d || 1.5, sr, 0.1);
  D.scrub = (o, sr) => {
    const d = o.d || 0.15, out = buf(d + 0.02, sr); const bp = new BQ('bp', o.f0 || 500, 3, sr);
    for (let n = 0; n < out.length; n++) {
      const t = n / sr, k = Math.min(1, t / d);
      const f = (o.f0 || 500) * Math.pow((o.f1 || 3000) / (o.f0 || 500), o.back ? Math.sin(Math.PI * k) : k);
      if ((n & 15) === 0) bp.set(f);
      let v = bp.run(rnd()) * Math.sin(Math.PI * k) * 3;
      if (o.rat) v *= (Math.floor(t * o.rat) % 2) ? 1 : 0.2;
      out[n] = v;
    }
    return out;
  };
  D.zap = (o, sr) => {
    const d = o.d || 0.12, out = buf(d + 0.01, sr); let ph = 0;
    for (let n = 0; n < out.length; n++) { const t = n / sr; ph += ((o.f0 || 2000) * Math.pow((o.f1 || 80) / (o.f0 || 2000), t / d)) / sr; out[n] = Math.sin(TAU * ph) * (1 - t / d); }
    return out;
  };

  /* ------------------------------- kits ------------------------------- */
  const S = (fn, o, echo) => [fn, o || {}, echo];
  const std = (k = 1, dk = 1) => [
    S('kick', { f0: 150 * k, f1: 48 * k, d: 0.32 * dk }), S('kick', { f0: 120 * k, f1: 42 * k, pd: 0.05, d: 0.45 * dk, click: 0.15 }),
    S('rim', { f: 1700 * k }), S('snare', { f: 190 * k, td: 0.07, nd: 0.14 * dk }), S('clap', { bp: 1300 * k }),
    S('snare', { f: 230 * k, td: 0.05, nd: 0.09, bp: 4500, mix: 0.75 }), S('tom', { f0: 130 * k, f1: 95 * k, d: 0.28 * dk }),
    S('hat', { d: 0.045, hp: 7500 }), S('tom', { f0: 175 * k, f1: 130 * k, d: 0.24 * dk }), S('hat', { d: 0.1, hp: 6500 }),
    S('tom', { f0: 240 * k, f1: 180 * k, d: 0.2 * dk }), S('hat', { d: 0.35, hp: 6000 }), S('tamb'), S('cow', { f1: 560 * k, f2: 835 * k }),
    S('cym', { d: 1.3 * dk }), S('clave', { f: 2500 * k })];
  const KITS = {
    high: std(1.4, 0.8),
    mid: std(1, 1),
    low: std(0.7, 1.4),
    echo: std(1, 1).map((s, i) => ([2, 4, 6, 8, 10, 13, 15].includes(i) ? [s[0], s[1], [0.18, 0.45]] : s)),
    bump: [S('kick', { f0: 110, f1: 45, pd: 0.08, d: 0.6, click: 0.08 }), S('kick', { f0: 90, f1: 38, pd: 0.1, d: 0.9, click: 0.05 }),
      S('rim', { f: 1900 }), S('snare', { f: 180, nd: 0.2, mix: 0.5 }), S('clap', { n: 4, d: 0.18 }), S('snare', { f: 250, nd: 0.1, mix: 0.8, hp: 1 }),
      S('tom', { f0: 110, f1: 80, d: 0.5, pure: 1 }), S('hat', { d: 0.04, hp: 8000 }), S('tom', { f0: 160, f1: 120, d: 0.4, pure: 1 }),
      S('shaker', { d: 0.06 }), S('tom', { f0: 230, f1: 170, d: 0.35, pure: 1 }), S('hat', { d: 0.45, hp: 7000 }), S('conga', { f: 370 }),
      S('cow', { f1: 540, f2: 800, d: 0.3 }), S('cym', { d: 1.6 }), S('conga', { f: 520, slap: 1 })],
    stomp: [S('stomp', { f: 65, d: 0.22 }), S('stomp', { f: 50, d: 0.3 }), S('snap'), S('clap', { n: 2, gap: 0.006, d: 0.1 }),
      S('conga', { f: 160, d: 0.12, slap: 1 }), S('clap', { n: 5, gap: 0.009, d: 0.2 }), S('stomp', { f: 90, d: 0.15 }), S('shaker', { d: 0.07 }),
      S('wood', { f: 450, d: 0.04 }), S('shaker', { d: 0.15, a: 0.04 }), S('conga', { f: 220, d: 0.2 }), S('tamb', { d: 0.25 }), S('tamb', { d: 0.1 }),
      S('wood', { f: 900 }), S('cym', { d: 0.6, hp: 6000 }), S('clave', { f: 2200 })],
    bang: [S('kick', { f0: 140, f1: 45, d: 0.35, drive: 4 }), S('metal', { f: 90, d: 0.8 }), S('metal', { f: 1300, d: 0.15 }),
      S('snare', { f: 180, nd: 0.2, drive: 3, mix: 0.75 }), S('metal', { f: 520, d: 0.4 }), S('stomp', { f: 120, d: 0.12, noise: 2 }),
      S('metal', { f: 200, d: 0.5 }), S('hat', { d: 0.06, hp: 5000, m: 1.7 }), S('metal', { f: 300, d: 0.45 }), S('metal', { f: 2100, d: 0.1 }),
      S('metal', { f: 450, d: 0.4 }), S('cym', { d: 0.9, hp: 3000 }), S('shaker', { d: 0.12, hp: 3000 }), S('metal', { f: 900, d: 0.6 }),
      S('gong', { f: 80, d: 2.5 }), S('zap', { f0: 4000, f1: 300, d: 0.06 })],
    scrub: [S('kick', { f0: 140, f1: 46, d: 0.3 }), S('scrub', { f0: 400, f1: 2500, d: 0.12 }), S('scrub', { f0: 2500, f1: 400, d: 0.12 }),
      S('snare', { f: 200, nd: 0.12 }), S('scrub', { f0: 300, f1: 1800, d: 0.2, back: 1 }), S('scrub', { f0: 800, f1: 5000, d: 0.07 }),
      S('scrub', { f0: 200, f1: 900, d: 0.25 }), S('hat', { d: 0.04 }), S('scrub', { f0: 1500, f1: 300, d: 0.3 }), S('scrub', { f0: 600, f1: 3000, d: 0.15, rat: 40 }),
      S('scrub', { f0: 3000, f1: 1000, d: 0.08 }), S('hat', { d: 0.3 }), S('scrub', { f0: 500, f1: 4000, d: 0.4, back: 1 }), S('scrub', { f0: 1000, f1: 2000, d: 0.05 }),
      S('scrub', { f0: 4000, f1: 200, d: 0.5, rat: 25 }), S('scrub', { f0: 2000, f1: 6000, d: 0.04 })],
    hand: [S('conga', { f: 160, d: 0.35 }), S('conga', { f: 220, d: 0.3 }), S('conga', { f: 230, d: 0.1, slap: 1 }), S('conga', { f: 330, d: 0.2 }),
      S('conga', { f: 450, d: 0.15 }), S('clap', { n: 3 }), S('snap'), S('shaker', { d: 0.06 }), S('stomp', { f: 70, d: 0.18, noise: 0.6 }),
      S('snare', { f: 220, nd: 0.08, mix: 0.6, bp: 2000 }), S('tamb'), S('scrub', { f0: 1500, f1: 2500, d: 0.2, rat: 35 }), S('clave'),
      S('cow', { f1: 700, f2: 1000, d: 0.12 }), S('wood', { f: 600 }), S('wood', { f: 1100 })],
    mouth: [S('mouth', { k: 'k' }), S('mouth', { k: 'k', f: 500 }), S('mouth', { k: 'click', f: 2000, q: 5 }), S('mouth', { k: 's', f: 3000, d: 0.12 }),
      S('mouth', { k: 's', f: 1500, d: 0.06 }), S('mouth', { k: 'h', f: 4500, d: 0.18 }), S('mouth', { k: 'hum', f: 110 }), S('mouth', { k: 'h', f: 7000, d: 0.03 }),
      S('mouth', { k: 'hum', f: 160 }), S('mouth', { k: 'click', f: 3500, q: 4 }), S('mouth', { k: 'hum', f: 230 }), S('mouth', { k: 'h', f: 6000, d: 0.25 }),
      S('mouth', { k: 'pop', f: 500 }), S('mouth', { k: 'hum', f: 600, d: 0.12 }), S('mouth', { k: 's', f: 8000, d: 0.3 }), S('mouth', { k: 'click', f: 1200, q: 8 })],
    east: [S('kick', { f0: 90, f1: 55, pd: 0.08, d: 0.9, click: 0.4 }), S('tabla', { f: 90, bend: 4, d: 0.5 }), S('tabla', { f: 520, d: 0.8, ring: 1 }),
      S('tabla', { f: 640, d: 0.25, ring: 1 }), S('tabla', { f: 110, bend: 6, d: 0.7 }), S('tabla', { f: 300, d: 0.05 }), S('conga', { f: 180, d: 0.3 }),
      S('bell', { f: 2400, d: 2.0 }), S('tabla', { f: 720, d: 0.12, ring: 1 }), S('tamb', { d: 0.35 }), S('gong', { f: 260, d: 1.6 }),
      S('gong', { f: 95, d: 3.5 }), S('wood', { f: 520, d: 0.08 }), S('bell', { f: 1250, d: 2.5 }), S('shaker', { d: 0.1 }), S('wood', { f: 1800, d: 0.03 })],
    east2: [S('gong', { f: 70, d: 3.5 }), S('gong', { f: 140, d: 2.5 }), S('metal', { f: 520, d: 1.0 }), S('conga', { f: 200, d: 0.2 }),
      S('metal', { f: 620, d: 0.9 }), S('conga', { f: 340, d: 0.08, slap: 1 }), S('metal', { f: 700, d: 0.8 }), S('cym', { d: 0.25, hp: 6000 }),
      S('metal', { f: 780, d: 0.8 }), S('cym', { d: 0.5, hp: 5000 }), S('metal', { f: 930, d: 0.7 }), S('bell', { f: 1040, d: 1.2 }),
      S('bell', { f: 1170, d: 1.2 }), S('bell', { f: 1400, d: 1.2 }), S('wood', { f: 700 }), S('bell', { f: 1560, d: 1.0 })],
    power: [S('kick', { f0: 160, f1: 50, d: 0.4, drive: 2.5, click: 0.5 }), S('kick', { f0: 130, f1: 44, d: 0.5, drive: 2 }), S('rim', { f: 1600 }),
      S('snare', { f: 200, td: 0.1, nd: 0.25, drive: 2, mix: 0.6 }), S('clap', { n: 4, d: 0.2 }), S('snare', { f: 240, nd: 0.18, drive: 3, mix: 0.75 }),
      S('tom', { f0: 120, f1: 85, d: 0.45 }), S('hat', { d: 0.05, hp: 6500 }), S('tom', { f0: 165, f1: 120, d: 0.4 }), S('hat', { d: 0.12 }),
      S('tom', { f0: 220, f1: 165, d: 0.35 }), S('hat', { d: 0.5, hp: 5500 }), S('tamb'), S('cow'), S('cym', { d: 2.2, hp: 3500 }), S('cym', { d: 1.2, hp: 7000 })],
    snap: [S('kick', { f0: 200, f1: 60, pd: 0.01, d: 0.1, click: 0.6 }), S('snap', { bp: 2000 }), S('snap', { bp: 3200, d: 0.02 }), S('rim', { f: 2100 }),
      S('mouth', { k: 'click', f: 2500, q: 6 }), S('snare', { f: 260, nd: 0.05, mix: 0.8, hp: 1 }), S('wood', { f: 300, d: 0.03 }), S('hat', { d: 0.02, hp: 9000 }),
      S('wood', { f: 600, d: 0.025 }), S('snap', { bp: 1500, d: 0.05 }), S('wood', { f: 1200, d: 0.02 }), S('hat', { d: 0.12, hp: 8000 }),
      S('wood', { f: 380, d: 0.05 }), S('clave', { f: 2800, d: 0.03 }), S('zap', { f0: 3000, f1: 200, d: 0.08 }), S('clave', { f: 4000, d: 0.02 })],
  };

  /* pitched percussion (voice engine 'perc') */
  ENG.perc = (p, f, sr) => {
    let o;
    switch (p.k) {
      case 'tom': o = D.tom({ f0: f * 1.4, f1: f, d: p.d, pure: p.pure }, sr); break;
      case 'boom': {
        o = D.kick({ f0: f * 1.5, f1: f * 0.5, pd: 0.04, d: p.d, click: p.soft ? 0.05 : 0.25 }, sr);
        if (p.soft) { const lp = new BQ('lp', 600, 0.7, sr); for (let i = 0; i < o.length; i++) o[i] = lp.run(o[i]); }
        break;
      }
      case 'box': {
        o = buf(p.d * 5 + 0.02, sr); const bp = new BQ('bp', f * (p.wood ? 2 : 1.2), p.wood ? 5 : 1.2, sr); let ph = 0;
        for (let n = 0; n < o.length; n++) { const t = n / sr; ph += f * 0.5 / sr; o[n] = (bp.run(rnd()) * 2 + Math.sin(TAU * ph) * (p.soft ? 0.5 : 1)) * Math.exp(-t / p.d) * (t < 0.002 ? t / 0.002 : 1); }
        break;
      }
      case 'knock': o = D.wood({ f: f * 2, d: p.d }, sr); break;
      default: o = D.stomp({ f: f * 0.5, d: p.d }, sr);
    }
    return [o];
  };

  /* ================================================================== */
  /* TNW user sample format (decoding after Pika Blue's Voice Manager)    */
  /* The correction table below is the one used by the Pika Blue Voice Manager
   * (https://www.pika.blue, voicemanager.js); it is required to read .tnw files.
   * Samples are 16-bit words whose top nibble is scrambled; the table is indexed
   * by bits of the other three nibbles. Offsets: slot table 0x3AE (left) /
   * 0x61E (right), 30 bytes per slot, sample data from 0x860 in 32-byte units. */
  const CORRECTION = "048C048C048C048C0C840C840C840C84048CE26A048CE26A0C84EA620C84EA62048C048CC048C0480C840C84C840C840048CE26AC048AE260C84EA62C840A62E0C840C840C840C848C048C048C048C040C84EA620C84EA628C046AE28C046AE20C840C84C840C8408C048C0448C048C00C84EA62C840A62E8C046AE248C026AE159DF37B159DF37B1D95FB731D95FB73F37BF37BF37BF37BFB73FB73FB73FB73159DF37BD159BF371D95FB73D951B73FF37BF37BBF37BF37FB73FB73B73FB73F1D95FB731D95FB739D157BF39D157BF3FB73FB73FB73FB737BF37BF37BF37BF31D95FB73D951B73F9D157BF359D137BFFB73FB73B73FB73F7BF37BF337BF37BF26AE26AEE26AE26A2EA62EA6EA62EA6226AE048CE26AC0482EA60C84EA62C840E26AE26AE26AE26AEA62EA62EA62EA62E26AC048E26AC048EA62C840EA62C8402EA62EA6EA62EA62AE26AE266AE26AE22EA60C84EA62C840AE268C046AE248C0EA62EA62EA62EA626AE26AE26AE26AE2EA62C840EA62C8406AE248C06AE248C037BF159DF37BD1593FB71D95FB73D951159D159DD159D1591D951D95D951D951F37BD159F37BD159FB73D951FB73D951D159D159D159D159D951D951D951D9513FB71D95FB73D951BF379D157BF359D11D951D95D951D9519D159D1559D159D1FB73D951FB73D9517BF359D17BF359D1D951D951D951D95159D159D159D159D1";
  function tnwDecode(w) {
    const in1 = (w & 0xF000) >> 12, in2 = (w & 0x0F00) >> 8, in3 = (w & 0x00F0) >> 4, in4 = w & 0x000F;
    const ci = 64 * (in3 & 12) + 32 * (in4 & 7) + 4 * (in1 & 7) + (in2 & 3);
    const c1 = parseInt(CORRECTION[ci], 16);
    const out1 = (in4 + in1 + c1) & 0xF;
    const u = (out1 << 12) + (in2 << 8) + (in3 << 4) + in4;
    return u >= 0x8000 ? u - 0x10000 : u;
  }
  T.parseTNW = function (ab) {
    const v = new DataView(ab), slots = [];
    if (ab.byteLength < 0x860) throw new Error('TNW too short');
    for (let i = 0; i < 16; i++) {
      const lp = 0x3AE + i * 30, rp = 0x61E + i * 30;
      const ls = v.getUint16(lp, true) * 0x20 + 0x860, len = v.getUint16(lp + 4, true) * 0x20;
      const rs = v.getUint16(rp, true) * 0x20 + 0x860;
      if (!len || ls + len > ab.byteLength) { slots.push(null); continue; }
      const stereo = rs !== ls && rs + len <= ab.byteLength;
      const n = len / 2, L = new Float32Array(n), R = stereo ? new Float32Array(n) : null;
      for (let j = 0; j < n; j++) {
        L[j] = tnwDecode(v.getUint16(ls + j * 2, true)) / 32768;
        if (stereo) R[j] = tnwDecode(v.getUint16(rs + j * 2, true)) / 32768;
      }
      slots.push({ sr: 44100, ch: stereo ? [L, R] : [L] });
    }
    // root note per slot (0x3A8, big endian) and the 128-key -> slot allocation (0x326)
    const notes = [], alloc = [];
    for (let i = 0; i < 16; i++) { const n = v.getUint16(0x3A8 + i * 30, false); notes.push(n > 0 && n < 128 ? n : 60 + i); }
    for (let i = 0; i < 64; i++) { const w = v.getUint16(0x326 + i * 2, false); alloc.push(w & 0xF, (w >> 8) & 0xF); }
    return { slots, notes, alloc };
  };

  /* ================================================================== */
  /* The live synth                                                      */
  class Synth {
    // opts.context: an OfflineAudioContext to render into (audio export);
    // opts.now: its time source in seconds, used instead of ctx.currentTime.
    constructor(opts) {
      this.opts = opts || {};
      this.ctx = null; this.cache = new Map(); this.cacheMax = 320;
      this.active = []; this.maxPoly = 32; this.tuneCents = 0;
      this.user = [null, null, null]; // {bufs[16], notes[16], alloc[128]}
      this.userNames = ['User1', 'User2', 'User3'];
      this.warmQ = []; this.warmBusy = false;
    }
    get ready() { return !!this.ctx; }
    now() { return this.ctx ? (this.opts.now ? this.opts.now() : this.ctx.currentTime) : 0; }

    init() {
      if (this.ctx) { if (!this.opts.context && this.ctx.state !== 'running') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      const c = this.ctx = this.opts.context || new AC({ latencyHint: 'interactive' });
      this.bus = c.createGain();
      this.master = c.createGain(); this.master.gain.value = 0.6;
      this.limiter = c.createDynamicsCompressor();
      Object.assign(this.limiter, {});
      this.limiter.threshold.value = -8; this.limiter.knee.value = 6; this.limiter.ratio.value = 6;
      this.limiter.attack.value = 0.003; this.limiter.release.value = 0.15;
      this.analyser = c.createAnalyser(); this.analyser.fftSize = 1024;
      this.bus.connect(this.master);
      // reverb
      this.revSend = c.createGain(); this.revSend.gain.value = 0;
      this.conv = c.createConvolver(); this.bus.connect(this.revSend); this.revSend.connect(this.conv); this.conv.connect(this.master);
      // chorus / flanger
      this.choSend = c.createGain(); this.choSend.gain.value = 0; this.bus.connect(this.choSend);
      this._buildChorus();
      this.master.connect(this.limiter); this.limiter.connect(this.analyser); this.analyser.connect(c.destination);
      // layers
      this.layers = [];
      for (let i = 0; i < 16; i++) {
        const g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
        if (p) { g.connect(p); p.connect(this.bus); } else g.connect(this.bus);
        this.layers.push({ g, p });
      }
      // noise buffer
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd();
      this.waves = new Map();
      this.setReverb('HALL1', 40); this.setChorus('NO EFFECT', 0);
    }

    /* ---------------- mixer / fx ---------------- */
    setLayerVolume(l, v) { if (this.ctx) this.layers[l].g.gain.setTargetAtTime(Math.pow(v / 127, 1.6), this.now(), 0.02); }
    setLayerPan(l, p) { if (this.ctx && this.layers[l].p) this.layers[l].p.pan.setTargetAtTime(clamp(p / 64, -1, 1), this.now(), 0.02); }
    setMaster(hw, mv, mute) { if (this.ctx) this.master.gain.setTargetAtTime(mute ? 0 : 0.9 * Math.pow(hw / 127, 1.5) * Math.pow(mv / 127, 1.2) / (Math.pow(96 / 127, 1.5) * Math.pow(96 / 127, 1.2)) * 0.6, this.now(), 0.03); }
    setTuning(c) { this.tuneCents = c; }
    setReverb(type, param) {
      if (!this.ctx) return;
      if (type !== this.revType) { this.revType = type; if (type !== 'NO EFFECT') this.conv.buffer = this._makeIR(type); }
      this.revSend.gain.setTargetAtTime(type === 'NO EFFECT' ? 0 : (param / 127) * 0.9, this.now(), 0.05);
    }
    _makeIR(type) {
      const P = { HALL1: [2.2, 0.025, 0.5], HALL2: [3.0, 0.035, 0.45], ROOM1: [0.45, 0.004, 0.55], ROOM2: [0.8, 0.008, 0.5], ROOM3: [1.2, 0.012, 0.45],
        STAGE1: [1.5, 0.015, 0.7], STAGE2: [2.0, 0.02, 0.65], PLATE1: [1.3, 0.0, 0.85], PLATE2: [2.1, 0.0, 0.8] }[type] || [2, 0.02, 0.5];
      const [rt, pre, bri] = P, sr = this.ctx.sampleRate, len = Math.floor((rt * 1.1 + pre) * sr);
      const b = this.ctx.createBuffer(2, len, sr);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c); let y = 0; const p0 = Math.floor(pre * sr);
        for (let i = p0; i < len; i++) {
          const t = (i - p0) / sr; const k = bri * Math.exp(-t * 2.2 / rt) + 0.05;
          y += k * (rnd() - y);
          d[i] = y * Math.exp(-6.9 * t / rt) * (t < 0.003 ? t / 0.003 : 1);
        }
        if (type.startsWith('ROOM')) for (let r = 0; r < 6; r++) { const i = p0 + Math.floor((0.004 + r * 0.007 + c * 0.002) * sr); if (i < len) d[i] += 0.5 / (r + 1); }
      }
      return b;
    }
    _buildChorus() {
      const c = this.ctx; this.choOut = c.createGain(); this.choOut.gain.value = 1;
      const merger = c.createChannelMerger(2); this.cho = [];
      for (let s = 0; s < 2; s++) {
        const dl = c.createDelay(0.1), lfo = c.createOscillator(), lg = c.createGain(), fb = c.createGain();
        fb.gain.value = 0; lfo.connect(lg); lg.connect(dl.delayTime); this.choSend.connect(dl); dl.connect(fb); fb.connect(dl);
        dl.connect(merger, 0, s); lfo.start(); this.cho.push({ dl, lfo, lg, fb });
      }
      merger.connect(this.choOut); this.choOut.connect(this.master);
    }
    setChorus(type, param) {
      if (!this.ctx) return;
      const P = { CHORUS1: [0.012, 0.002, 0.6, 0], CHORUS2: [0.018, 0.004, 1.1, 0], FLANGR1: [0.003, 0.0022, 0.25, 0.55], FLANGR2: [0.002, 0.0015, 0.6, 0.7] }[type];
      const now = this.now();
      if (!P) { this.choSend.gain.setTargetAtTime(0, now, 0.05); return; }
      this.cho.forEach((s, i) => {
        s.dl.delayTime.setValueAtTime(P[0], now); s.lg.gain.setValueAtTime(P[1], now);
        s.lfo.frequency.setValueAtTime(P[2] * (i ? 1.13 : 1), now); s.fb.gain.setValueAtTime(P[3], now);
      });
      this.choSend.gain.setTargetAtTime((param / 127) * 1.0, now, 0.05);
    }

    /* ---------------- offline buffers ---------------- */
    _key(voice, root) { return voice + ':' + root; }
    _render(voice, key) { // key: midi root (melodic) or 'k'+row (kits)
      const [, eng, p] = T.VOICES[voice];
      let chs;
      if (eng === 'kit') {
        const s = KITS[p.kit][key]; chs = [D[s[0]](s[1], SR)]; if (s[2]) chs = addEcho(chs, SR, s[2]);
        normalize(chs, 0.85);
      } else {
        chs = ENG[eng](p, mtof(key), SR);
        if (p.echo) chs = addEcho(chs, SR, p.echo);
        normalize(chs, eng === 'chip' || eng === 'sweep' ? 0.6 : 0.8);
      }
      const b = this.ctx.createBuffer(chs.length, chs[0].length, SR);
      chs.forEach((ch, i) => b.copyToChannel ? b.copyToChannel(ch, i) : b.getChannelData(i).set(ch));
      return b;
    }
    _getBuf(voice, key) {
      const k = this._key(voice, key); let b = this.cache.get(k);
      if (b) { this.cache.delete(k); this.cache.set(k, b); return b; }
      b = this._render(voice, key); this.cache.set(k, b);
      if (this.cache.size > this.cacheMax) this.cache.delete(this.cache.keys().next().value);
      return b;
    }
    prewarm(voice, notes) {
      if (!this.ctx || this.opts.context) return; // offline: buffers are rendered on first use
      const [, eng, p] = T.VOICES[voice];
      if (eng === 'synth' || eng === 'evolve' || eng === 'user') return;
      const keys = new Set();
      if (eng === 'kit') for (let r = 0; r < 16; r++) keys.add(r);
      else for (const m of notes) keys.add(Math.round((m + 12 * (p.ot || 0)) / 4) * 4);
      for (const k of keys) if (!this.cache.has(this._key(voice, k))) this.warmQ.push([voice, k]);
      if (!this.warmBusy) this._warm();
    }
    _warm() {
      this.warmBusy = true;
      const step = () => {
        const t0 = performance.now();
        while (this.warmQ.length && performance.now() - t0 < 8) {
          const [v, k] = this.warmQ.shift(); if (!this.cache.has(this._key(v, k))) this._getBuf(v, k);
        }
        if (this.warmQ.length) setTimeout(step, 4); else this.warmBusy = false;
      };
      setTimeout(step, 0);
    }

    /* ---------------- polyphony ---------------- */
    _track(h) {
      const now = this.now();
      this.active = this.active.filter((a) => a.end > now);
      while (this.active.length >= this.maxPoly) { const o = this.active.shift(); o.kill(now); }
      this.active.push(h); return h;
    }
    allOff() { const now = this.now(); this.active.forEach((a) => a.kill(now)); this.active = []; }

    /* ---------------- public: play a note ---------------- */
    // key: MIDI note for melodic voices, row index (0..15) for kits/user voices
    play(layer, voice, key, when, gate, vel) {
      if (!this.ctx) return null;
      when = Math.max(when, this.now());
      const [, eng, p] = T.VOICES[voice];
      const out = this.layers[layer].g;
      vel = vel === undefined ? 0.8 : vel;
      const tune = Math.pow(2, this.tuneCents / 1200);
      if (eng === 'user') { // TNW: key -> slot allocation, pitched relative to the slot's root note
        const u = this.user[p.slot]; if (!u) return null;
        const k = clamp(Math.round(key), 0, 127); let si = u.alloc[k];
        if (!u.bufs[si]) { si = u.bufs.findIndex((b) => b); if (si < 0) return null; }
        const rate = clamp(Math.pow(2, (key - u.notes[si]) / 12), 0.0625, 16);
        return this._playBuf(out, u.bufs[si], rate, when, gate === null ? null : gate, 0.05, vel);
      }
      if (eng === 'kit') return this._playBuf(out, this._getBuf(voice, key), tune, when, null, 0, vel);
      const midi = key + 12 * (p.ot || 0);
      if (eng === 'synth') return this._rtSynth(out, p, mtof(midi) * tune, when, gate, vel);
      if (eng === 'evolve') return this._rtEvolve(out, p, mtof(midi) * tune, when, gate, vel);
      const root = Math.round(midi / 4) * 4;
      const b = this._getBuf(voice, root);
      const rate = Math.pow(2, (midi - root) / 12) * tune;
      let rel;
      if (eng === 'perc') rel = null;
      else if (eng === 'chip' || eng === 'sweep' || eng === 'noise') rel = 0.06;
      else if (eng === 'pluck' || eng === 'piano') rel = 0.3;
      else rel = clamp((p.d || 1) * 0.35, 0.08, 0.8);
      return this._playBuf(out, b, rate, when, rel === null ? null : gate, rel, vel);
    }
    _playBuf(out, b, rate, when, gate, rel, vel) {
      const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
      src.buffer = b; src.playbackRate.value = rate; g.gain.value = vel;
      src.connect(g); g.connect(out); src.start(when);
      const natural = when + b.duration / rate;
      let end = natural;
      if (gate !== null && gate !== undefined && isFinite(gate)) {
        const tr = when + gate;
        if (tr < natural) { g.gain.setValueAtTime(vel, tr); g.gain.setTargetAtTime(0, tr, Math.max(0.01, rel / 3)); end = Math.min(natural, tr + rel * 1.6 + 0.02); src.stop(end + 0.05); }
      }
      const h = {
        end,
        kill: (t) => { try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.008); src.stop(t + 0.05); } catch (e) { /* already stopped */ } h.end = t; },
        release: (t) => {
          if (h.end <= t) return;
          g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(vel, t); g.gain.setTargetAtTime(0, t, Math.max(0.01, (rel || 0.1) / 3));
          const e = t + (rel || 0.1) * 1.6 + 0.03; try { src.stop(e + 0.05); } catch (er) { /* ignore */ } h.end = Math.min(h.end, e);
        },
      };
      if (gate === null) { /* one-shot or held: release() ends it */ }
      return this._track(h);
    }

    _wave(o, p) {
      if (p.h) {
        const key = p.h.join(','); let w = this.waves.get(key);
        if (!w) {
          const n = p.h.length + 1, re = new Float32Array(n), im = new Float32Array(n);
          p.h.forEach((a, i) => { im[i + 1] = a; });
          w = this.ctx.createPeriodicWave(re, im); this.waves.set(key, w);
        }
        o.setPeriodicWave(w);
      } else o.type = p.w || 'sine';
    }
    _oscGain(p) {
      const g = p.h ? 0.42 : ({ sine: 0.5, triangle: 0.5, square: 0.26, sawtooth: 0.32 }[p.w || 'sine']);
      return g / Math.sqrt(p.n || 1) * (p.g || 1);
    }
    _distCurve(k) {
      const n = 1024, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * (1 + k)) / Math.tanh(1 + k); }
      return c;
    }
    _noiseSrc(when) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.loopStart = Math.random(); s.start(when); return s; }

    // realtime subtractive / additive voice
    _rtSynth(out, p, f, when, gate, vel) {
      const c = this.ctx, srcs = [];
      const mix = c.createGain(); mix.gain.value = this._oscGain(p);
      const n = p.n || 1, dt = p.dt || 0;
      const dets = n === 1 ? [0] : n === 2 ? [-dt / 2, dt / 2] : [-dt, 0, dt];
      const oscs = [];
      const mk = (freq, det, gain) => {
        const o = c.createOscillator(); this._wave(o, p); o.frequency.value = freq; o.detune.value = det;
        if (p.ps) { o.frequency.setValueAtTime(freq * Math.pow(2, p.ps / 12), when); o.frequency.exponentialRampToValueAtTime(freq, when + (p.pt || 0.02)); }
        if (gain !== 1) { const g = c.createGain(); g.gain.value = gain; o.connect(g); g.connect(mix); } else o.connect(mix);
        oscs.push(o); srcs.push(o);
      };
      dets.forEach((d) => mk(f, d, 1));
      if (p.iv) mk(f * Math.pow(2, p.iv / 12), 0, 0.7);
      if (p.v) {
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = p.vr || 5;
        lg.gain.setValueAtTime(0, when); lg.gain.linearRampToValueAtTime(p.v, when + (p.vd || 0.002));
        lfo.connect(lg); oscs.forEach((o) => lg.connect(o.detune)); srcs.push(lfo);
      }
      if (p.nz) {
        const ns = this._noiseSrc(when), bp = c.createBiquadFilter(), ng = c.createGain();
        bp.type = 'bandpass'; bp.frequency.value = Math.min(f * 2, 12000); bp.Q.value = 1.2; ng.gain.value = p.nz * 1.5;
        ns.connect(bp); bp.connect(ng); ng.connect(mix); srcs.push(ns);
      }
      let x = mix;
      if (p.dist) { const ws = c.createWaveShaper(); ws.curve = this._distCurve(p.dist); x.connect(ws); x = ws; }
      if (p.fc) {
        const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = p.q || 0.7;
        const fc = Math.min(f * p.fc, 15000);
        if (p.fe) { fl.frequency.setValueAtTime(Math.min(fc * (1 + p.fe), 18000), when); fl.frequency.setTargetAtTime(fc, when, (p.fd || 0.2) / 3); }
        else fl.frequency.value = fc;
        if (p.lfoF) { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = p.lfoF[0]; lg.gain.value = fc * p.lfoF[1]; lfo.connect(lg); lg.connect(fl.frequency); srcs.push(lfo); }
        x.connect(fl); x = fl;
      }
      const env = c.createGain(), rel = c.createGain(); env.gain.value = 0;
      const a = p.a || 0.004, s = p.s === undefined ? 1 : p.s;
      env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(vel, when + a);
      if (p.d) env.gain.setTargetAtTime(vel * s, when + a, p.d / 3);
      x.connect(env); env.connect(rel);
      let y = rel;
      if (p.lz) {
        const tg = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); const dpt = p.ld || 0.2;
        tg.gain.value = 1 - dpt / 2; lfo.frequency.value = p.lz; lg.gain.value = dpt / 2; lfo.connect(lg); lg.connect(tg.gain);
        rel.connect(tg); y = tg; srcs.push(lfo);
      }
      y.connect(out);
      if (p.ck) {
        const ns = this._noiseSrc(when), hp = c.createBiquadFilter(), cg = c.createGain();
        hp.type = 'highpass'; hp.frequency.value = 2500; cg.gain.setValueAtTime(p.ck * 0.4 * vel, when); cg.gain.setTargetAtTime(0, when, 0.004);
        ns.connect(hp); hp.connect(cg); cg.connect(out); ns.stop(when + 0.05);
      }
      srcs.forEach((o) => { try { o.start(when); } catch (e) { /* noise already started */ } });
      return this._rtHandle(srcs, rel, p.r || 0.1, when, gate);
    }
    _rtHandle(srcs, rel, r, when, gate) {
      const stopAll = (t) => srcs.forEach((o) => { try { o.stop(t); } catch (e) { /* ignore */ } });
      const h = {
        end: Infinity,
        release: (t) => {
          if (h.released) return; h.released = true;
          t = Math.max(t, when + 0.005);
          rel.gain.setValueAtTime(1, t); rel.gain.setTargetAtTime(0, t, r / 3);
          h.end = t + r * 2.2 + 0.05; stopAll(h.end + 0.05);
        },
        kill: (t) => { rel.gain.cancelScheduledValues(t); rel.gain.setTargetAtTime(0, t, 0.008); stopAll(t + 0.06); h.end = t; h.released = true; },
      };
      if (gate !== null && gate !== undefined && isFinite(gate)) h.release(when + gate);
      return this._track(h);
    }

    // realtime evolving voice (Push mode): timbre changes while the note is held
    _rtEvolve(out, p, f, when, gate, vel) {
      const c = this.ctx, srcs = [], T0 = p.T || 4;
      const mix = c.createGain(); mix.gain.value = this._oscGain(p);
      const n = p.n || 1, oscs = [];
      for (let i = 0; i < n; i++) {
        const o = c.createOscillator(); this._wave(o, p); o.frequency.value = f;
        const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
        o.detune.setValueAtTime(k * (p.dt0 || 0), when); o.detune.linearRampToValueAtTime(k * (p.dt1 || 0), when + T0);
        o.connect(mix); oscs.push(o); srcs.push(o);
      }
      if (p.fm) {
        const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f * p.fm;
        mg.gain.setValueAtTime(f * (p.fi0 || 0), when); mg.gain.linearRampToValueAtTime(f * (p.fi1 || 1), when + T0);
        m.connect(mg); oscs.forEach((o) => mg.connect(o.frequency)); srcs.push(m);
      }
      if (p.nz0 !== undefined) {
        const ns = this._noiseSrc(when), bp = c.createBiquadFilter(), ng = c.createGain();
        bp.type = 'bandpass'; bp.frequency.value = Math.min(f * 2, 12000); bp.Q.value = 2;
        ng.gain.setValueAtTime(p.nz0 * 1.5, when); ng.gain.linearRampToValueAtTime(p.nz1 * 1.5, when + T0);
        ns.connect(bp); bp.connect(ng); ng.connect(mix); srcs.push(ns);
      }
      let x = mix, fl = null;
      if (p.fc0) {
        fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = p.q || 1;
        fl.frequency.setValueAtTime(Math.min(f * p.fc0, 16000), when); fl.frequency.exponentialRampToValueAtTime(Math.min(f * p.fc1, 16000), when + T0);
        x.connect(fl); x = fl;
      }
      const env = c.createGain(), rel = c.createGain(), trem = c.createGain();
      env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(vel, when + (p.a || 0.03));
      x.connect(env); env.connect(trem); trem.connect(rel); rel.connect(out);
      if (p.lr0 !== undefined) {
        const lfo = c.createOscillator(), lg = c.createGain();
        lfo.frequency.setValueAtTime(p.lr0, when); lfo.frequency.linearRampToValueAtTime(p.lr1, when + T0);
        lfo.connect(lg); srcs.push(lfo);
        const lt = p.lt || 'filter';
        if (lt === 'amp') {
          trem.gain.value = 1; lg.gain.setValueAtTime(p.ld0 / 2, when); lg.gain.linearRampToValueAtTime(p.ld1 / 2, when + T0); lg.connect(trem.gain);
        } else if (lt === 'pitch') {
          lg.gain.setValueAtTime(p.ld0, when); lg.gain.linearRampToValueAtTime(p.ld1, when + T0); oscs.forEach((o) => lg.connect(o.detune));
        } else if (fl) {
          const base = f * ((p.fc0 + p.fc1) / 2);
          lg.gain.setValueAtTime(base * p.ld0, when); lg.gain.linearRampToValueAtTime(base * p.ld1, when + T0); lg.connect(fl.frequency);
        }
      }
      srcs.forEach((o) => { try { o.start(when); } catch (e) { /* ignore */ } });
      return this._rtHandle(srcs, rel, p.r || 0.35, when, gate);
    }

    /* ---------------- user voices ---------------- */
    setUserSlot(slot, tnw, name) { // tnw: {slots: 16 x {sr, ch:[Float32Array..]} | null, notes[16], alloc[128]} | null
      if (name) this.userNames[slot] = name;
      if (!tnw) { this.user[slot] = null; return; }
      if (!this.ctx) return;
      const bufs = tnw.slots.map((s) => {
        if (!s) return null;
        const len = Math.max(1, Math.min(s.ch[0].length, Math.floor(s.sr * 0.97)));
        const b = this.ctx.createBuffer(s.ch.length, len, s.sr);
        s.ch.forEach((d, i) => b.getChannelData(i).set(d.subarray(0, len)));
        return b;
      });
      const notes = tnw.notes || bufs.map((_, i) => 60 + i);
      const alloc = tnw.alloc || Array.from({ length: 128 }, (_, k) => (k + 4) % 16);
      this.user[slot] = { bufs, notes, alloc };
    }
    async decodeFile(ab) { // WAV/AIFF/MP3… -> {sr, ch}
      const b = await this.ctx.decodeAudioData(ab.slice(0));
      const ch = []; for (let i = 0; i < Math.min(2, b.numberOfChannels); i++) ch.push(b.getChannelData(i).slice(0));
      return { sr: b.sampleRate, ch };
    }

    /* ---------------- metering ---------------- */
    level() {
      if (!this.ctx) return 0;
      const a = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(a);
      let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length);
    }
  }
  T.Synth = Synth;
  T._render = { ENG, D, KITS, SR }; // exposed for tests
})(window.TNR);
