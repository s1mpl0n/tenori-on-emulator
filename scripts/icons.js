#!/usr/bin/env node
// Generates the app icons in src/icons/ (needs the Playwright dev dependency for PNG rendering):
//   npm run icons
// icon.svg / icon-32.png  simplified 8 x 8 matrix for browser tabs
// icon-192/512.png        16 x 16 matrix with side buttons (web app manifest)
// apple-touch-icon.png    same, full-bleed square without transparency (iOS rounds it itself)
'use strict';
const fs = require('fs');
const path = require('path');

const out = path.resolve(__dirname, '..', 'src', 'icons');
const f1 = (v) => v.toFixed(1);

/** One expanding ring (the circle animation) and a few notes on a faint running-light column. */
function pattern(n) {
  const lit = new Map();
  const set = (x, y, v) => lit.set(x + ',' + y, Math.max(lit.get(x + ',' + y) || 0, v));
  if (n === 16) {
    for (let y = 0; y < 16; y++) set(3, y, 0.22);
    [[3, 4], [3, 12], [1, 8], [13, 2], [14, 13]].forEach(([x, y]) => set(x, y, 1));
    for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) if (Math.abs(Math.hypot(x - 9.5, y - 8.5) - 4.3) < 0.62) set(x, y, 0.6);
    [[9, 8], [10, 9], [9, 9], [10, 8]].forEach(([x, y]) => set(x, y, 1));
  } else {
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) if (Math.abs(Math.hypot(x - 3.5, y - 3.5) - 2.7) < 0.4) set(x, y, 0.65);
    [[3, 3], [4, 3], [3, 4], [4, 4]].forEach(([x, y]) => set(x, y, 1));
  }
  return lit;
}

function svg({ n, buttons, bleed }) {
  const W = 512;
  const [bx, by, bw, bh, brx] = bleed ? [0, 0, 512, 512, 0] : [16, 16, 480, 480, 104];
  const [m0, msz] = buttons ? (bleed ? [80, 352] : [84, 344]) : [60, 392];
  const pad = n === 16 ? 10 : 14;
  const pitch = (msz - 2 * pad) / n;
  const rOff = pitch * (n === 16 ? 0.34 : 0.36);
  const lit = pattern(n);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}">`, `<defs>
<linearGradient id="metal" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#f4f5f6"/><stop offset="0.45" stop-color="#d3d6d9"/><stop offset="1" stop-color="#a7acb1"/></linearGradient>
<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#7d838a" stop-opacity="0.9"/></linearGradient>
<linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1e21"/><stop offset="1" stop-color="#34383d"/></linearGradient>
<radialGradient id="off" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#7d8288"/><stop offset="0.55" stop-color="#565a60"/><stop offset="1" stop-color="#3b3f44"/></radialGradient>
<radialGradient id="on" cx="0.45" cy="0.4" r="0.7"><stop offset="0" stop-color="#fff"/><stop offset="0.7" stop-color="#f4f8ff"/><stop offset="1" stop-color="#d9e2ee"/></radialGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.35" stop-color="#eef4ff" stop-opacity="0.45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="btn" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c4c8cc"/></radialGradient>
<filter id="shadow" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity="0.35"/></filter>
</defs>`];
  o.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="${brx}" fill="url(#metal)"${bleed ? '' : ' filter="url(#shadow)"'}/>`);
  if (!bleed) o.push(`<rect x="${bx + 3}" y="${by + 3}" width="${bw - 6}" height="${bh - 6}" rx="${brx - 3}" fill="none" stroke="url(#rim)" stroke-width="3"/>`);
  if (buttons) {
    const xs = bleed ? [42, 470] : [50, 462];
    for (let i = 0; i < 5; i++) for (const x of xs) o.push(`<circle cx="${x}" cy="${118 + i * 44}" r="11" fill="url(#btn)" stroke="#8d9399" stroke-width="1.5"/>`);
  }
  o.push(`<rect x="${m0 - 6}" y="${m0 - 6}" width="${msz + 12}" height="${msz + 12}" rx="22" fill="#8a9096"/>`);
  o.push(`<rect x="${m0}" y="${m0}" width="${msz}" height="${msz}" rx="17" fill="url(#bezel)"/>`);
  const dots = [], glows = [];
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const cx = f1(m0 + pad + (gx + 0.5) * pitch), cy = f1(m0 + pad + (n - 1 - gy + 0.5) * pitch); // y = 0 is the bottom row
      const v = lit.get(gx + ',' + gy) || 0;
      if (v >= 0.99) {
        glows.push(`<circle cx="${cx}" cy="${cy}" r="${f1(pitch * 1.35)}" fill="url(#glow)"/>`);
        dots.push(`<circle cx="${cx}" cy="${cy}" r="${f1(rOff * 1.05)}" fill="url(#on)"/>`);
      } else {
        dots.push(`<circle cx="${cx}" cy="${cy}" r="${f1(rOff)}" fill="url(#off)"/>`);
        if (v > 0) {
          glows.push(`<circle cx="${cx}" cy="${cy}" r="${f1(pitch * 0.95)}" fill="url(#glow)" opacity="${(v * 0.8).toFixed(2)}"/>`);
          dots.push(`<circle cx="${cx}" cy="${cy}" r="${f1(rOff)}" fill="url(#on)" opacity="${v.toFixed(2)}"/>`);
        }
      }
    }
  }
  o.push(...dots, `<g style="mix-blend-mode:screen">${glows.join('')}</g>`, '</svg>');
  return o.join('\n') + '\n';
}

(async () => {
  const small = svg({ n: 8, buttons: false, bleed: false });
  const large = svg({ n: 16, buttons: true, bleed: false });
  const touch = svg({ n: 16, buttons: true, bleed: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'icon.svg'), small);

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, size, src] of [['icon-32.png', 32, small], ['icon-192.png', 192, large], ['icon-512.png', 512, large], ['apple-touch-icon.png', 180, touch]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0">${src.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body>`);
    await page.locator('svg').screenshot({ path: path.join(out, file), omitBackground: true });
    console.log('src/icons/' + file);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
