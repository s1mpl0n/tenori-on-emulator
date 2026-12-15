// Browser smoke test (Playwright/Chromium): power on, all six modes, function buttons,
// menus, file save, recording, WAV/MP3 export, demo song, Interior mode. Fails on console errors.
//   npm install && npx playwright install chromium && npm run test:browser
//   node tests/browser-smoke.js dist/tenori-on-emulator.html   (single-file build)
//   node tests/browser-smoke.js http://localhost:8080/         (running Docker container)
'use strict';
const path = require('path');
const { chromium } = require('playwright');
// argument: a file relative to the repository root (default src/index.html) or an http(s) URL
const arg = process.argv[2] || 'src/index.html';
const url = /^https?:\/\//.test(arg) ? arg : 'file://' + path.resolve(__dirname, '..', arg);

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push(e.message));
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const ev = (f, arg) => p.evaluate(f, arg);

  await p.goto(url);
  await p.click('#power'); await p.waitForTimeout(2200);
  check('power on', await ev(() => tenori.dev.power && tenori.synth.ctx.state === 'running'));
  const box = await p.locator('#matrix').boundingBox();
  const cell = (x, y) => ({ x: box.x + (x + 0.5) * box.width / 16, y: box.y + (15 - y + 0.5) * box.height / 16 });
  const tap = async (x, y, ms = 60) => { const c = cell(x, y); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); };
  const key = async (k, ms = 40) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); };
  const layer = async (l) => { await p.keyboard.down('Digit6'); await tap(3, l); await p.keyboard.up('Digit6'); };

  // Score: hold > push sensitivity sets notes
  for (const [x, y] of [[0, 0], [4, 7], [8, 11]]) await tap(x, y, 220);
  check('score notes', (await ev(() => [...tenori.dev.L(0).grid].filter(Boolean).length)) === 3);
  // L1 + LED selects an instrument
  await p.keyboard.down('Digit1'); await tap(4, 2); await p.keyboard.up('Digit1');
  check('L1 instrument', (await ev(() => tenori.dev.s.lc[0].voice)) === 36);
  // Bounce
  await layer(13); await tap(2, 8); await tap(6, 12);
  check('bounce', (await ev(() => tenori.dev.L(13).balls.filter(Boolean).length)) === 2);
  // Random
  await layer(7); for (const [x, y] of [[2, 2], [12, 4], [8, 13]]) await tap(x, y, 250);
  check('random points', (await ev(() => tenori.dev.L(7).pts.length)) === 3);
  // Draw
  await layer(11);
  { const a = cell(1, 3), c = cell(12, 12); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 12 }); await p.mouse.up(); }
  check('draw events', (await ev(() => tenori.dev.L(11).ev.length)) > 3);
  // Push latch
  await layer(14); await tap(5, 8, 1200);
  check('push latch', (await ev(() => tenori.dev.L(14).latch.length)) === 1);
  // Solo
  await layer(15);
  { const a = cell(7, 12); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); }
  check('audio output', (await ev(() => tenori.synth.level())) > 0.001);
  // Menus: Main menu -> 5 File menu -> All Blocks -> Save
  await key('ArrowDown');
  check('main menu', (await ev(() => tenori.menu.page && tenori.menu.page.title)) === '[Main menu]');
  for (let i = 0; i < 4; i++) await key('ArrowDown');
  await key('Enter'); await key('ArrowDown'); await key('Enter'); await key('ArrowDown'); await key('Enter');
  await p.waitForTimeout(300); await key('Enter'); await p.waitForTimeout(800);
  check('file save', (await ev(() => tenori.files.list('ALLB').then((l) => l.length))) >= 2);
  for (let i = 0; i < 6; i++) await key('Escape');
  await p.waitForTimeout(1200); await key('Escape');
  // R5 block switch
  await p.keyboard.down('Digit0'); await tap(1, 5); await p.keyboard.up('Digit0');
  check('block switch', (await ev(() => tenori.dev.s.curBlock)) === 1);
  // Recording: a short tap, a held note, R2 + jog (tempo)
  await ev(() => tenori.files.startRecording());
  await tap(3, 9); await tap(9, 4, 230);
  await p.keyboard.down('Digit7'); await key('ArrowDown', 30); await key('ArrowDown', 30); await p.keyboard.up('Digit7');
  await p.waitForTimeout(400); await key('Enter'); await p.waitForTimeout(200);
  check('recording stop', (await ev(() => tenori.menu.page && tenori.menu.page.title)) === 'Save this Song?');
  const recState = await ev(() => JSON.stringify(tenori.T._ser.snapFull(tenori.dev.s), tenori.T._ser.jsonReplacer));
  await key('Enter'); await p.waitForTimeout(400); await key('Enter'); await p.waitForTimeout(900);
  check('song saved', (await ev(() => tenori.files.list('SONG').then((l) => l.length))) >= 2);
  // WAV export from the side panel: valid 44.1 kHz / 16-bit stereo file, as long as the song, not silent
  {
    const btn = (fmt) => '#p-files button[data-audio="' + fmt + '"]:not([data-n="DEMO-SONG"]):not([disabled])';
    await p.waitForSelector(btn('wav'));
    const name = decodeURIComponent(await p.getAttribute(btn('wav'), 'data-n'));
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click(btn('wav'))]);
    const buf = require('fs').readFileSync(await dl.path());
    const dur = await ev((n) => tenori.files.read('SONG', n).then((s) => s.dur), name);
    let peak = 0; for (let i = 44; i + 1 < buf.length; i += 2) peak = Math.max(peak, Math.abs(buf.readInt16LE(i)));
    const w = { file: dl.suggestedFilename(), riff: buf.toString('latin1', 0, 4) + buf.toString('latin1', 8, 12), fmt: buf.readUInt16LE(20), ch: buf.readUInt16LE(22), sr: buf.readUInt32LE(24), bits: buf.readUInt16LE(34),
      seconds: +(buf.readUInt32LE(40) / 4 / 44100).toFixed(2), song: dur / 1000, peak: +(peak / 32768).toFixed(3) };
    check('wav export', w.file === name + '.wav' && w.riff === 'RIFFWAVE' && w.fmt === 1 && w.ch === 2 && w.sr === 44100 && w.bits === 16
      && buf.readUInt32LE(40) === buf.length - 44 && w.seconds >= w.song && w.seconds < w.song + 5 && w.peak > 0.01, w);
    // the export replays the song on a headless device: it must end where the recording ended,
    // with and without OfflineAudioContext.suspend() (Firefox schedules everything up front)
    const replay = await ev(async (n) => {
      const T = tenori.T, song = await tenori.files.read('SONG', n), out = [];
      for (const noSuspend of [false, true]) out.push(JSON.stringify(T._ser.snapFull((await T.AudioExport.renderSong(song, tenori, { noSuspend })).device.s), T._ser.jsonReplacer));
      return out;
    }, name);
    check('wav replay state', replay[0] === recState && replay[1] === recState);
    // MP3: ID3 tag with the song name, MPEG-1 Layer III frames at 192 kbit/s / 44.1 kHz, decodes to
    // at least the song length (each export renders anew: the reverb tail can end a little earlier)
    await p.waitForSelector(btn('mp3'));
    const [dl3] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click(btn('mp3'))]);
    const m = require('fs').readFileSync(await dl3.path());
    const tagEnd = 10 + ((m[6] << 21) | (m[7] << 14) | (m[8] << 7) | m[9]);
    const tit = m.indexOf('TIT2'), title = tit > 0 ? m.toString('latin1', tit + 11, tit + 10 + m.readUInt32BE(tit + 4)) : '';
    const dec = await ev(async (b64) => {
      const ab = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
      const a = await new OfflineAudioContext(2, 128, 44100).decodeAudioData(ab);
      let pk = 0; const d = a.getChannelData(0); for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
      return { seconds: +a.duration.toFixed(2), ch: a.numberOfChannels, peak: +pk.toFixed(3) };
    }, m.toString('base64'));
    const mp = { file: dl3.suggestedFilename(), id3: m.toString('latin1', 0, 3) + m[3], title, sync: m[tagEnd] === 0xFF && (m[tagEnd + 1] & 0xFE) === 0xFA,
      kbps: m[tagEnd + 2] >> 4 === 11 ? 192 : m[tagEnd + 2] >> 4, khz: ((m[tagEnd + 2] >> 2) & 3) === 0 ? 44.1 : '?', kb: Math.round(m.length / 1024), decoded: dec, wav: w.seconds };
    check('mp3 export', mp.file === name + '.mp3' && mp.id3 === 'ID33' && title === name && mp.sync && mp.kbps === 192 && mp.khz === 44.1
      && dec.ch === 2 && dec.seconds >= w.song && dec.seconds < w.seconds + 1 && dec.peak > 0.01, mp);
  }
  // Demo song
  await p.click('#p-demo-song'); await p.waitForTimeout(11500);
  check('demo song', await ev(() => tenori.dev.songPlaying && tenori.dev.s.curBlock === 1));
  await key('Enter'); await p.waitForTimeout(200);
  check('demo stop', await ev(() => !tenori.dev.songPlaying));
  // Interior
  await ev(() => tenori.files.startInterior('Clock+Song(DEMO)')); await p.waitForTimeout(2500);
  await tap(0, 0); await p.waitForTimeout(300);
  check('interior exit', await ev(() => tenori.dev.interior === null));

  // icons load; the web app manifest is linked only over http(s) and not in the single-file build
  const icons = await ev(async () => {
    const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth > 0); i.onerror = () => res(false); i.src = src; });
    const hrefs = [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((l) => l.href);
    const r = { links: hrefs.length, linksOk: (await Promise.all(hrefs.map(load))).every(Boolean), inlined: hrefs.every((h) => h.startsWith('data:')) };
    const m = document.querySelector('link[rel="manifest"]');
    r.manifest = !!m;
    if (m) { const j = await (await fetch(m.href)).json(); r.manifestIcons = j.icons.length > 0 && (await Promise.all(j.icons.map((i) => load(new URL(i.src, m.href).href)))).every(Boolean); }
    return r;
  });
  const wantManifest = /^https?:/.test(url) && !icons.inlined;
  check('icons', icons.links === 3 && icons.linksOk && icons.manifest === wantManifest && (!wantManifest || icons.manifestIcons), icons);

  check('no console errors', errs.length === 0, errs);
  await browser.close();
  console.log(fails.length ? `${fails.length} check(s) failed` : 'all checks passed');
  process.exit(fails.length ? 1 : 0);
})();
