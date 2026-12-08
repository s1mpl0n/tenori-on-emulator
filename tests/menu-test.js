// Headless check (plain Node, no dependencies): loads the emulator core, walks every
// LCD menu page and every function-button display, and renders a few demo ticks.
'use strict';
const path = require('path');
global.window = { TNR: {} };
global.performance = global.performance || require('perf_hooks').performance;
['data', 'synth', 'core', 'lcd', 'menu', 'files', 'midi'].forEach((f) => require(path.join(__dirname, '..', 'src', 'js', f + '.js')));
const T = window.TNR;

const synth = new T.Synth(), dev = new T.Device(synth), files = new T.Files(dev), menu = new T.Menu(dev, files), lcd = new T.LCD(null);
clearInterval(files.timer);
dev.power = true;
let errors = 0, pages = 0;
const out = new Array(256).fill(0);
const SKIP = /Factory|SD Format|Interior START|Recording|Reset All/;

function visit(pg, trail, depth) {
  try {
    menu.push(pg); lcd.clear(); menu.draw(lcd); pages++;
    if (pg.leds) pg.leds(out);
    if (pg.led) pg.led({ t: 'led', a: 'down', x: 3, y: 9, id: 't' });
    if (pg.jog) { pg.jog(1); pg.jog(-1); }
    lcd.clear(); menu.draw(lcd);
    if (pg.items && depth < 3) pg.items.forEach((it) => { if (it.page && !SKIP.test(it.label)) { const p = it.page(); if (p) visit(p, trail + ' > ' + it.label, depth + 1); } });
    while (menu.page && menu.page !== pg) menu.pop();
    menu.pop();
  } catch (e) { errors++; console.error('FAIL', trail, e.stack); while (menu.stack.length) menu.stack.pop(); }
}
visit(menu.mainMenu(), 'Main menu', 0);

for (const k of ['L1', 'L2', 'L3', 'L4', 'L5', 'R1', 'R2', 'R3', 'R4', 'R5']) {
  for (const layer of [0, 8, 11, 13, 14, 15]) {
    try {
      dev.setLayer(layer); dev.fnDown(k); lcd.clear(); menu.draw(lcd); menu.key({ t: 'jog', d: 1 });
      dev.fnLed(k, { a: 'down', x: 4, y: 9 }); dev.renderFn(k, out); dev.fnUp(k); pages++;
    } catch (e) { errors++; console.error('FAIL fn', k, 'layer', layer + 1, e.stack); }
  }
}

// sequencer ticks over the demo blocks (no audio context: notes are skipped silently)
try {
  const demo = T.demoBlocks();
  files.applyFull(demo, false);
  dev.running = true;
  for (let b = 0; b < 4; b++) { dev.switchBlock(b); for (let i = 0; i < 96 * 8; i++) dev.tick(i * 0.001); }
  for (let l = 0; l < 16; l++) { dev.setLayer(l); dev.renderLayer(out, 0); }
} catch (e) { errors++; console.error('FAIL sequencer', e.stack); }

// the version shown on the LCD must match package.json
const pkg = require(path.join(__dirname, '..', 'package.json'));
if (T.VERSION !== pkg.version) { errors++; console.error('FAIL version: data.js ' + T.VERSION + ' vs package.json ' + pkg.version); }

console.log(`menu/fn pages: ${pages}, errors: ${errors}, version ${T.VERSION}`);
process.exit(errors ? 1 : 0);
