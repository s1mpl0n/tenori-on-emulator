#!/usr/bin/env node
// Builds the single-file version: inlines every stylesheet, script and icon referenced by
// src/index.html plus the MP3 encoder, and writes dist/tenori-on-emulator.html (no dependencies,
// Node >= 18).
// The web app manifest is left out: a single file cannot ship one.
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const read = (rel) => fs.readFileSync(path.join(src, rel), 'utf8');

let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => '<style>\n' + read(href) + '\n</style>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, file) => {
  const js = read(file);
  if (/<\/script/i.test(js)) throw new Error(file + ' contains "</script" and cannot be inlined');
  return '<script>\n' + js + '\n</script>';
});
// The MP3 encoder (lamejs, LGPL-3.0) is loaded on demand by js/audio-export.js. The single file
// carries it inline, unmodified, followed by its licence texts.
const LAME = 'vendor/lamejs/';
const lame = read(LAME + 'lame.all.js');
const licence = read(LAME + 'COPYING.LESSER') + '\n\n' + read(LAME + 'COPYING');
if (/<\/script/i.test(lame + licence)) throw new Error('lamejs contains "</script" and cannot be inlined');
html = html.replace('</body>', () => '<script>\n/* lamejs 1.2.1 – MP3 encoder, https://github.com/zhuker/lamejs – a JavaScript port of LAME,\n'
  + ' * https://lame.sourceforge.io/. GNU Lesser General Public License v3 (text in the next element);\n'
  + ' * unmodified, see src/vendor/lamejs/ in the repository. */\n' + lame + '\n</script>\n'
  + '<script type="text/plain" id="lamejs-licence">\n' + licence + '\n</script>\n</body>');
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png' };
html = html.replace(/(<link rel="(?:icon|apple-touch-icon)"[^>]*? href=")([^"]+)"/g, (_, pre, href) =>
  pre + 'data:' + MIME[path.extname(href)] + ';base64,' + fs.readFileSync(path.join(src, href)).toString('base64') + '"');
html = html.replace(/ *<!-- ui\.js links the web app manifest[^>]*-->\n/, '').replace(/ *<meta name="tnr-manifest"[^>]*>\n/, '');
if (/<(link rel="stylesheet"|script src=)|<link rel="(icon|apple-touch-icon)" href="(?!data:)|<meta name="tnr-manifest"/.test(html)) throw new Error('unresolved external reference left in index.html');

const out = path.join(root, 'dist', 'tenori-on-emulator.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(path.relative(root, out), Buffer.byteLength(html), 'bytes');
