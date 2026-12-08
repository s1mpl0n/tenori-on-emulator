#!/usr/bin/env node
// Builds the single-file version: inlines every stylesheet and script referenced by
// src/index.html and writes dist/tenori-on-emulator.html (no dependencies, Node >= 18).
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
if (/<(link rel="stylesheet"|script src=)/.test(html)) throw new Error('unresolved external reference left in index.html');

const out = path.join(root, 'dist', 'tenori-on-emulator.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(path.relative(root, out), Buffer.byteLength(html), 'bytes');
