/* TENORI-ON Web Emulator – 122 x 32 dot LCD (yellow-green backlight) */
'use strict';
(function (T) {
  const W = 122, H = 32;
  class LCD {
    constructor(canvas) {
      this.W = W; this.H = H; this.fb = new Uint8Array(W * H);
      this.canvas = canvas; this.ctx = canvas ? canvas.getContext('2d') : null; this.last = '';
    }
    clear() { this.fb.fill(0); }
    px(x, y, v) { if (x >= 0 && x < W && y >= 0 && y < H) this.fb[y * W + x] = v ? 1 : 0; }
    rect(x, y, w, h, v) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, v); }
    glyph(x, y, ch, inv) {
      const g = T.FONT5_EXTRA[ch] || T.FONT5[(ch.charCodeAt(0) - 32)] || T.FONT5[31];
      for (let cx = 0; cx < 6; cx++) for (let cy = 0; cy < 8; cy++) {
        const on = cx < 5 && (g[cx] >> cy) & 1;
        if (inv) this.px(x + cx, y + cy, !on); else if (on) this.px(x + cx, y + cy, 1);
      }
    }
    text(x, y, s, inv, spacing) {
      s = String(s); const sp = spacing || 6;
      if (inv && sp === 6) this.rect(x - 1, y, 1, 8, 1);
      for (let i = 0; i < s.length; i++) this.glyph(x + i * sp, y, s[i], inv);
      return x + s.length * sp;
    }
    tag(x, y, s) { // small inverted label (3x5 font) – LAYER / BLOCK / INST / TIME …
      const w = s.length * 4 + 1; this.rect(x, y, w, 7, 1);
      for (let i = 0; i < s.length; i++) {
        const g = T.FONT3[s[i]] || T.FONT3[' '];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if ((g[r] >> (2 - c)) & 1) this.px(x + 1 + i * 4 + c, y + 1 + r, 0);
      }
      return x + w;
    }
    power(x, y) { // AC adaptor icon (plug)
      const rows = ['..#.#..', '..#.#..', '.#####.', '.#####.', '..###..', '...#...', '...#...'];
      rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') this.px(x + i, y + j, 1); });
    }
    title(s) { this.text(0, 0, s); this.power(114, 0); }
    line(n, s, inv) { if (inv) { this.rect(0, n * 8, W, 8, 1); this.text(0, n * 8, s, true); } else this.text(0, n * 8, s); }
    logo(x, y) { // "TENORI-ON" in a wide, thin style
      const s = 'TENORI-ON'; for (let i = 0; i < s.length; i++) this.glyph(x + i * 7, y, s[i]);
    }

    render(on) {
      if (!this.ctx) return;
      let key = on ? '1' : '0';
      if (on) { let h = 0; for (let i = 0; i < this.fb.length; i++) h = (h * 31 + this.fb[i] * (i + 1)) | 0; key += h; }
      if (key === this.last) return; this.last = key;
      const c = this.ctx, cw = this.canvas.width, ch = this.canvas.height, s = cw / W;
      if (!on) { c.fillStyle = '#3c4229'; c.fillRect(0, 0, cw, ch); return; }
      const g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, '#b9d23a'); g.addColorStop(1, '#a5c22a');
      c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      const sy = ch / H, gap = s >= 3 ? 0.14 : 0.04; // dot matrix with a thin grid at large scales
      const dw = s >= 3 ? s * (1 - gap) : s + 0.35, dh = s >= 3 ? sy * (1 - gap) : sy + 0.35;
      c.fillStyle = 'rgba(120,150,20,0.16)';
      if (s >= 3) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!this.fb[y * W + x]) c.fillRect(x * s, y * sy, dw, dh);
      c.fillStyle = 'rgba(26,38,6,0.94)';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.fb[y * W + x]) c.fillRect(x * s, y * sy, dw, dh);
    }
  }
  T.LCD = LCD;
})(window.TNR);
