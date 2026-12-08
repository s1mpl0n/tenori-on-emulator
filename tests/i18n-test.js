// Checks the interface texts (plain Node, no dependencies): English and German define the
// same keys, every key used in src/index.html and src/js/*.js exists, placeholders match.
'use strict';
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src');

global.window = { TNR: {} };
global.localStorage = { getItem: () => null, setItem: () => {} };
require(path.join(src, 'js', 'i18n.js'));
const STR = window.TNR.i18n._strings;
const errors = [];

const en = Object.keys(STR.en), de = Object.keys(STR.de);
en.filter((k) => !(k in STR.de)).forEach((k) => errors.push('missing in de: ' + k));
de.filter((k) => !(k in STR.en)).forEach((k) => errors.push('missing in en: ' + k));
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
en.filter((k) => k in STR.de && vars(STR.en[k]) !== vars(STR.de[k])).forEach((k) => errors.push('placeholders differ: ' + k));

const used = new Set();
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
for (const m of html.matchAll(/data-i18n(?:-html|-title|-aria)?="([^"]+)"/g)) used.add(m[1]);
for (const f of fs.readdirSync(path.join(src, 'js'))) {
  const js = fs.readFileSync(path.join(src, 'js', f), 'utf8');
  for (const m of js.matchAll(/\bt\('([\w.-]+)'/g)) used.add(m[1]);
  for (const m of js.matchAll(/code: '([\w.-]+)'/g)) used.add(m[1]);
  for (const m of js.matchAll(/'((?:power|toast)\.\w+)'/g)) used.add(m[1]);
}
[...used].filter((k) => !(k in STR.en)).forEach((k) => errors.push('unknown key: ' + k));

errors.forEach((e) => console.error('FAIL', e));
console.log(`i18n: ${en.length} keys, ${used.size} used, errors: ${errors.length}`);
process.exit(errors.length ? 1 : 0);
