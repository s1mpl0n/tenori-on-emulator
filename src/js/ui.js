/* TENORI-ON Web Emulator – front panel rendering and input (pointer / touch / keyboard) */
'use strict';
(function (T) {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  const synth = new T.Synth();
  const dev = new T.Device(synth);
  const files = new T.Files(dev);
  const menu = new T.Menu(dev, files);
  const midi = new T.MIDI(dev);
  const lcd = new T.LCD($('#lcd'));
  window.tenori = { T, synth, dev, files, menu, midi, lcd };

  /* web app manifest (name and home-screen icon on Android): only over http(s) */
  const manifest = document.querySelector('meta[name="tnr-manifest"]');
  if (manifest && /^https?:$/.test(location.protocol)) {
    const link = document.createElement('link'); link.rel = 'manifest'; link.href = manifest.content; document.head.appendChild(link);
  }

  const store = { get: (k, d) => { try { const v = localStorage.getItem('tnr.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('tnr.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };
  const toastEl = document.createElement('div'); toastEl.id = 'toast'; document.body.appendChild(toastEl);
  let toastT = 0;
  const toast = (msg) => { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600); };
  const t = T.i18n.t;
  const toastErr = (e) => toast(t('toast.error', { msg: e.code ? t(e.code, e.vars) : (e.message || e) }));

  /* ------------------------------------------------------------------ */
  /* boot & power                                                         */
  const booted = files.boot().catch((e) => console.warn('boot', e));
  dev.pika = store.get('pika', false);
  let powering = null;
  function powerOn() {
    if (dev.power) return Promise.resolve();
    if (!powering) powering = booted.then(() => { if (!dev.power) dev.powerOn(); powering = null; });
    return powering;
  }
  function powerOff() { if (!dev.power) return; files.stopSong(true); if (files.rec) files.cancelRecording(); if (dev.interior) dev.exitInterior(); menu.home(); dev.fnStack = []; dev.powerOff(); }
  function togglePower() { if (dev.power) powerOff(); else powerOn(); }
  dev.on((w) => {
    if (w !== 'power') return;
    document.body.classList.toggle('on', dev.power);
    $('#power').setAttribute('aria-pressed', String(dev.power));
    $('#p-power').textContent = t(dev.power ? 'power.off' : 'power.on');
    $('#p-power').classList.toggle('on', dev.power);
  });
  $('#power').addEventListener('click', (e) => { e.stopPropagation(); togglePower(); });
  $('#p-power').addEventListener('click', togglePower);
  const wake = () => { if (synth.ctx && synth.ctx.state !== 'running') synth.ctx.resume(); };

  /* scheduler – a worker timer keeps running in background tabs */
  (function startClock() {
    let ok = false;
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},20);'], { type: 'text/javascript' })));
      w.onmessage = () => dev.schedule(); ok = true;
    } catch (e) { ok = false; }
    if (!ok) setInterval(() => dev.schedule(), 20);
  })();

  /* ------------------------------------------------------------------ */
  /* LED matrix rendering                                                 */
  const mc = $('#matrix'), mx = mc.getContext('2d');
  let geo = null;
  function sprites() {
    const r = mc.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(64, Math.round(r.width * dpr)); mc.width = W; mc.height = W;
    const p = W / 16, br = p * 0.405, white = document.body.dataset.body === 'w';
    const cs = getComputedStyle(document.body);
    const off = document.createElement('canvas'); off.width = off.height = W; const o = off.getContext('2d');
    o.fillStyle = cs.getPropertyValue('--panel').trim() || '#55595e'; o.fillRect(0, 0, W, W);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const cx = (x + 0.5) * p, cy = (y + 0.5) * p;
      // drop shadow / socket
      o.beginPath(); o.arc(cx, cy + p * 0.03, br * 1.06, 0, Math.PI * 2); o.fillStyle = white ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.34)'; o.fill();
      // translucent dome
      const g = o.createRadialGradient(cx - br * 0.28, cy - br * 0.34, br * 0.08, cx, cy, br);
      if (white) { g.addColorStop(0, '#e6e8e9'); g.addColorStop(0.55, '#c9cdd0'); g.addColorStop(1, '#a3a8ac'); }
      else { g.addColorStop(0, '#d3d7da'); g.addColorStop(0.5, '#a9aeb2'); g.addColorStop(1, '#7c8186'); }
      o.beginPath(); o.arc(cx, cy, br, 0, Math.PI * 2); o.fillStyle = g; o.fill();
      o.lineWidth = Math.max(1, p * 0.018); o.strokeStyle = white ? 'rgba(0,0,0,0.10)' : 'rgba(0,0,0,0.22)'; o.stroke();
    }
    // halo sprite (additive) and lit cap sprite
    const hs = Math.ceil(p * 2.6), h = document.createElement('canvas'); h.width = h.height = hs; const hc = h.getContext('2d');
    const hg = hc.createRadialGradient(hs / 2, hs / 2, 0, hs / 2, hs / 2, hs / 2);
    hg.addColorStop(0, 'rgba(255,255,255,0.95)'); hg.addColorStop(0.28, 'rgba(250,252,255,0.55)'); hg.addColorStop(0.5, 'rgba(225,238,255,0.16)'); hg.addColorStop(1, 'rgba(210,230,255,0)');
    hc.fillStyle = hg; hc.fillRect(0, 0, hs, hs);
    const cps = Math.ceil(br * 2 + 4), c = document.createElement('canvas'); c.width = c.height = cps; const cc = c.getContext('2d');
    const cg = cc.createRadialGradient(cps / 2, cps / 2, 0, cps / 2, cps / 2, br);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.75, '#fbfdff'); cg.addColorStop(1, white ? '#dfe9f4' : '#e8f0f8');
    cc.beginPath(); cc.arc(cps / 2, cps / 2, br, 0, Math.PI * 2); cc.fillStyle = cg; cc.fill();
    geo = { W, p, off, h, hs, c, cps, white };
  }
  function drawMatrix(lv, on) {
    if (!geo) sprites();
    const { p, off, h, hs, c, cps, white } = geo;
    mx.globalCompositeOperation = 'source-over'; mx.globalAlpha = 1; mx.drawImage(off, 0, 0);
    if (!on) return;
    mx.globalCompositeOperation = white ? 'source-over' : 'lighter';
    for (let i = 0; i < 256; i++) {
      const v = lv[i]; if (v < 0.02) continue;
      const x = i & 15, y = i >> 4, cx = (x + 0.5) * p, cy = (15 - y + 0.5) * p;
      mx.globalAlpha = Math.min(1, Math.pow(v, 1.3) * (white ? 0.55 : 0.8)); mx.drawImage(h, cx - hs / 2, cy - hs / 2);
    }
    mx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 256; i++) {
      const v = lv[i]; if (v < 0.02) continue;
      const x = i & 15, y = i >> 4, cx = (x + 0.5) * p, cy = (15 - y + 0.5) * p;
      mx.globalAlpha = Math.min(1, Math.pow(v, 1.3) * 1.08); mx.drawImage(c, cx - cps / 2, cy - cps / 2);
    }
    mx.globalAlpha = 1;
  }
  const lcdCanvas = $('#lcd');
  function sizeLCD() {
    const dpr = Math.min(3, window.devicePixelRatio || 1), w = lcdCanvas.getBoundingClientRect().width;
    const cw = Math.max(122, Math.round(w * dpr)); if (lcdCanvas.width !== cw) { lcdCanvas.width = cw; lcdCanvas.height = Math.round(cw * 32 / 122); lcd.last = ''; }
  }
  window.addEventListener('resize', () => { geo = null; sizeLCD(); });
  sizeLCD();

  /* ------------------------------------------------------------------ */
  /* frame loop                                                           */
  let lastFnKey = '';
  function frame(now) {
    const lv = dev.frame(now);
    const sleeping = dev.interior && dev.interior.type === 'PowerSave';
    drawMatrix(lv, dev.power && !sleeping);
    menu.draw(lcd); lcd.render(dev.power && !sleeping);
    const fk = dev.fnStack.join(',') + '|' + [...sticky].join(',');
    if (fk !== lastFnKey) { lastFnKey = fk; $$('.rb.fn').forEach((b) => { b.classList.toggle('down', dev.fnStack.includes(b.dataset.fn)); b.classList.toggle('latched', sticky.has(b.dataset.fn)); }); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ------------------------------------------------------------------ */
  /* input: LED matrix                                                    */
  const ptrs = new Map();
  function cellAt(ev) {
    const r = mc.getBoundingClientRect();
    const u = (ev.clientX - r.left) / r.width * 16, v = (ev.clientY - r.top) / r.height * 16;
    return { x: clamp(Math.floor(u), 0, 15), y: clamp(15 - Math.floor(v), 0, 15), fx: u - 0.5, fy: 15.5 - v };
  }
  const send = (e) => { wake(); dev.input(e); };
  mc.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    if (!dev.power) { powerOn(); return; }
    try { mc.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic */ }
    const c = cellAt(ev), id = 'p' + ev.pointerId; ptrs.set(ev.pointerId, c);
    send(Object.assign({ t: 'led', a: 'down', id }, c));
  });
  mc.addEventListener('pointermove', (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    const c = cellAt(ev); ptrs.set(ev.pointerId, c);
    dev.input(Object.assign({ t: 'led', a: 'move', id: 'p' + ev.pointerId }, c));
  });
  const ptrEnd = (ev) => {
    const c = ptrs.get(ev.pointerId); if (!c) return; ptrs.delete(ev.pointerId);
    dev.input(Object.assign({ t: 'led', a: 'up', id: 'p' + ev.pointerId }, c));
  };
  mc.addEventListener('pointerup', ptrEnd); mc.addEventListener('pointercancel', ptrEnd); mc.addEventListener('lostpointercapture', ptrEnd);
  mc.addEventListener('contextmenu', (e) => e.preventDefault());

  /* function buttons, CLEAR, OK, CANCEL */
  const sticky = new Set();
  let stickyMode = store.get('sticky', false);
  function fnPress(k) { if (!dev.fnStack.includes(k)) send({ t: 'fn', a: 'down', k }); }
  function fnRelease(k) { if (dev.fnStack.includes(k) || dev.swallowFn === k) dev.input({ t: 'fn', a: 'up', k }); }
  $$('.rb.fn').forEach((b) => {
    const k = b.dataset.fn;
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (!dev.power) { powerOn(); return; }
      if (stickyMode || ev.shiftKey || ev.button === 2) {
        if (sticky.has(k)) { sticky.delete(k); fnRelease(k); } else { sticky.add(k); fnPress(k); }
        return;
      }
      try { b.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      fnPress(k);
    });
    const up = () => { if (!sticky.has(k)) fnRelease(k); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  dev.on((w) => { if (w === 'power' && !dev.power) sticky.clear(); });
  const pressBtn = (el, down, up) => {
    el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (!dev.power) { powerOn(); return; } el.classList.add('down'); try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } down(); });
    const u = () => { if (!el.classList.contains('down')) return; el.classList.remove('down'); if (up) up(); };
    el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  pressBtn($('#b-clear'), () => send({ t: 'clear', a: 'down' }), () => dev.input({ t: 'clear', a: 'up' }));
  pressBtn($('#b-ok'), () => send({ t: 'ok' }));
  pressBtn($('#b-cancel'), () => send({ t: 'cancel' }));

  /* jog dial: wheel, drag, keys */
  const jogEl = $('#jog'); let jogPos = 0;
  function jog(d) {
    if (!dev.power) return;
    jogPos += d * 3; jogEl.style.setProperty('--jog', jogPos + 'px');
    send({ t: 'jog', d });
  }
  let wheelAcc = 0;
  const onWheel = (ev) => {
    ev.preventDefault();
    const dy = ev.deltaMode === 1 ? ev.deltaY * 40 : ev.deltaMode === 2 ? ev.deltaY * 400 : ev.deltaY;
    wheelAcc += dy;
    while (Math.abs(wheelAcc) >= 40) { const d = Math.sign(wheelAcc); wheelAcc -= d * 40; jog(d); }
  };
  jogEl.addEventListener('wheel', onWheel, { passive: false });
  $('#lcdb').addEventListener('wheel', onWheel, { passive: false });
  let drag = null;
  jogEl.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (!dev.power) { powerOn(); return; } drag = { y: ev.clientY, id: ev.pointerId }; try { jogEl.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } });
  jogEl.addEventListener('pointermove', (ev) => {
    if (!drag || drag.id !== ev.pointerId) return;
    const step = Math.max(6, jogEl.getBoundingClientRect().height / 10);
    while (Math.abs(ev.clientY - drag.y) >= step) { const d = Math.sign(ev.clientY - drag.y); drag.y += d * step; jog(d); }
  });
  const dragEnd = () => { drag = null; };
  jogEl.addEventListener('pointerup', dragEnd); jogEl.addEventListener('pointercancel', dragEnd);

  /* clicking the device while it is off switches it on */
  $('#device').addEventListener('pointerdown', () => { if (!dev.power) powerOn(); });

  /* keyboard */
  const KEYFN = { Digit1: 'L1', Digit2: 'L2', Digit3: 'L3', Digit4: 'L4', Digit5: 'L5', Digit6: 'R1', Digit7: 'R2', Digit8: 'R3', Digit9: 'R4', Digit0: 'R5',
    Numpad1: 'L1', Numpad2: 'L2', Numpad3: 'L3', Numpad4: 'L4', Numpad5: 'L5', Numpad6: 'R1', Numpad7: 'R2', Numpad8: 'R3', Numpad9: 'R4', Numpad0: 'R5' };
  let clearHeld = false;
  const typing = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA');
  window.addEventListener('keydown', (ev) => {
    if (typing(ev.target) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!dev.power) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); powerOn(); } return; }
    const pg = menu.page;
    if (pg && pg.type && !dev.fn && !ev.repeat) { // name entry
      if (ev.key === 'Escape') { send({ t: 'cancel' }); ev.preventDefault(); return; }
      if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') { jog(-1); ev.preventDefault(); return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') { jog(1); ev.preventDefault(); return; }
      if (ev.key.length === 1 || ev.key === 'Backspace' || ev.key === 'Enter') { send({ t: 'char', ch: ev.key }); ev.preventDefault(); return; }
    }
    if (KEYFN[ev.code]) { ev.preventDefault(); if (!ev.repeat) fnPress(KEYFN[ev.code]); return; }
    switch (ev.key) {
      case 'Backspace': case 'Delete': ev.preventDefault(); if (!ev.repeat && !clearHeld) { clearHeld = true; $('#b-clear').classList.add('down'); send({ t: 'clear', a: 'down' }); } return;
      case 'Enter': case ' ': ev.preventDefault(); if (!ev.repeat) send({ t: 'ok' }); return;
      case 'Escape': ev.preventDefault(); send({ t: 'cancel' }); return;
      case 'ArrowUp': case 'ArrowLeft': ev.preventDefault(); jog(-1); return;
      case 'ArrowDown': case 'ArrowRight': ev.preventDefault(); jog(1); return;
      default: break;
    }
  });
  window.addEventListener('keyup', (ev) => {
    if (KEYFN[ev.code] && !sticky.has(KEYFN[ev.code])) fnRelease(KEYFN[ev.code]);
    if ((ev.key === 'Backspace' || ev.key === 'Delete') && clearHeld) { clearHeld = false; $('#b-clear').classList.remove('down'); dev.input({ t: 'clear', a: 'up' }); }
  });
  window.addEventListener('blur', () => { // release everything when the window loses focus
    dev.fnStack.slice().forEach((k) => { if (!sticky.has(k)) fnRelease(k); });
    if (clearHeld) { clearHeld = false; $('#b-clear').classList.remove('down'); dev.input({ t: 'clear', a: 'up' }); }
  });

  /* ------------------------------------------------------------------ */
  /* side panel                                                           */
  const bodySel = store.get('body', 'o');
  document.body.dataset.body = bodySel;
  $$('input[name="body"]').forEach((r) => {
    r.checked = r.value === bodySel;
    r.addEventListener('change', () => { document.body.dataset.body = r.value; store.set('body', r.value); geo = null; });
  });
  const pk = $('#p-pika'); pk.checked = dev.pika;
  pk.addEventListener('change', () => { dev.pika = pk.checked; store.set('pika', dev.pika); toast(t(dev.pika ? 'toast.pikaOn' : 'toast.pikaOff')); dev.emit('lcd'); });
  const st = $('#p-sticky'); st.checked = stickyMode;
  st.addEventListener('change', () => { stickyMode = st.checked; store.set('sticky', stickyMode); if (!stickyMode) { [...sticky].forEach((k) => { sticky.delete(k); fnRelease(k); }); } });
  const vol = $('#p-vol');
  vol.addEventListener('input', () => { dev.setHwVol(+vol.value); });
  dev.on((w) => { if (w === 'param' || w === 'tick' || w === 'load') { if (document.activeElement !== vol) vol.value = dev.s.hwVol; } });

  const needPower = async () => { if (!dev.power) { await powerOn(); await new Promise((r) => setTimeout(r, 1900)); } };
  $('#p-demo-blocks').addEventListener('click', async () => { await needPower(); if (dev.interior) dev.exitInterior(); files.loadDemoBlocks(); dev.running = true; toast(t('toast.demoBlocks')); });
  $('#p-demo-song').addEventListener('click', async () => { await needPower(); if (dev.interior) dev.exitInterior(); menu.home(); files.playSong(T.demoSong(), 'DEMO-SONG', {}); toast(t('toast.demoSong')); });
  $('#p-interior').addEventListener('click', async () => { await needPower(); files.startInterior(dev.s.interior.type); toast(t('toast.interior')); });

  /* user voices */
  $('#p-sample').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    const slot = +$('#p-slot').value;
    try {
      await needPower();
      const ab = await f.arrayBuffer();
      const base = f.name.replace(/\.[^.]+$/, '').toUpperCase().replace(/[^A-Z0-9-]/g, '-').slice(0, 16) || 'SAMPLE';
      let tnw;
      if (/\.tnw$/i.test(f.name)) {
        tnw = T.parseTNW(ab);
        if (!tnw.slots.some((s) => s)) throw Object.assign(new Error('No samples found in the TNW file'), { code: 'err.noSamples' });
      } else { // one audio file: chromatic, root note C3 = 60
        const s = await synth.decodeFile(ab);
        tnw = { slots: [s].concat(new Array(15).fill(null)), notes: new Array(16).fill(60), alloc: new Array(128).fill(0) };
      }
      await files.setUserVoice(slot, tnw, base);
      await files.storeSampling(base, tnw);
      toast(t('toast.voiceLoaded', { name: base, n: slot + 1, n2: String(slot + 1).padStart(2, '0') }));
      refreshFiles();
    } catch (e) { console.error(e); toastErr(e); }
  });

  /* virtual SD card */
  const TYPES = [['SONG', 'Songs'], ['ALLB', 'All Blocks'], ['BLCK', 'Current Block'], ['LAYR', 'Current Layer'], ['SETT', 'All Settings'], ['SMPL', 'Samplings']];
  let audioBusy = null; // { name, fmt, label } while a song is rendered to an audio file
  async function refreshFiles() {
    const box = $('#p-files'); const parts = [];
    for (const [type, label] of TYPES) {
      const l = await files.list(type);
      if (!l.length) continue;
      parts.push('<div class="ty">' + label + '</div>' + l.map((f) => {
        const n = encodeURIComponent(f.name), tip = { wav: t('sd.wav.tip'), mp3: t('sd.mp3.tip') };
        const audio = type !== 'SONG' ? '' : ['wav', 'mp3'].map((fmt) => (audioBusy && audioBusy.name === f.name && audioBusy.fmt === fmt
          ? '<button data-audio="' + fmt + '" data-n="' + n + '" disabled>' + audioBusy.label + '</button>'
          : '<button data-audio="' + fmt + '" data-n="' + n + '" title="' + tip[fmt] + '">' + fmt.toUpperCase() + '</button>')).join('');
        return '<div class="f"><span>' + f.name.replace(/[<&>]/g, '') + '</span><span class="b">' + audio
          + '<button data-t="' + type + '" data-n="' + n + '" title="' + t('sd.export.tip') + '">' + t('sd.export') + '</button></span></div>';
      }).join(''));
    }
    box.innerHTML = parts.join('') || '<i>' + t('sd.empty') + '</i>';
  }
  const download = (blob, name) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  // songs as audio: rendered offline by a second, headless device (js/audio-export.js)
  async function exportAudio(name, fmt) {
    if (audioBusy) { toast(t('toast.audioBusy')); return; }
    const show = (label) => {
      audioBusy.label = label;
      const b = $('#p-files button[data-audio="' + fmt + '"][data-n="' + encodeURIComponent(name) + '"]');
      if (b) { b.disabled = true; b.textContent = label; }
    };
    audioBusy = { name, fmt, label: '…' }; show('…');
    toast(t('toast.audioStart', { name, fmt: fmt.toUpperCase() }));
    try {
      const song = await files.read('SONG', name);
      const r = await T.AudioExport.exportSong(song, { synth, dev, files }, {
        format: fmt, title: name, artist: song.owner && song.owner !== 'No Name' ? song.owner : '',
        onProgress: (f) => show(Math.floor(f * 100) + ' %'),
      });
      download(r.blob, name + '.' + r.ext);
      const sec = Math.round(r.seconds);
      toast(t('toast.audioDone', { name: name + '.' + r.ext, len: Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') }));
    } catch (e) { console.error(e); toastErr(e); }
    audioBusy = null; refreshFiles();
  }
  $('#p-files').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.audio) { exportAudio(decodeURIComponent(b.dataset.n), b.dataset.audio); return; }
    try {
      const name = decodeURIComponent(b.dataset.n), json = await files.exportFile(b.dataset.t, name);
      download(new Blob([json], { type: 'application/json' }), name + '.' + b.dataset.t.toLowerCase() + '.json');
    } catch (e) { toastErr(e); }
  });
  $('#p-files-refresh').addEventListener('click', refreshFiles);
  $('#p-import').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try { const r = await files.importJSON(await f.text()); toast(t('toast.imported', { name: r.name })); refreshFiles(); } catch (e) { toastErr(e); }
  });
  booted.then(refreshFiles);

  /* interface language (side panel, tooltips, messages; the device itself stays English) */
  const langBtns = $$('#panel .lang button');
  function showLang() {
    T.i18n.apply();
    langBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === T.i18n.lang)));
    $('#p-power').textContent = t(dev.power ? 'power.off' : 'power.on');
  }
  langBtns.forEach((b) => b.addEventListener('click', () => T.i18n.set(b.dataset.lang)));
  T.i18n.onChange(() => { showLang(); booted.then(refreshFiles); });
  showLang();
  let fileRefreshT = 0;
  dev.on((w) => { if (w === 'lcd' || w === 'rec' || w === 'song') { clearTimeout(fileRefreshT); fileRefreshT = setTimeout(refreshFiles, 600); } });

  /* MIDI */
  const mo = $('#p-midi-out'), mi = $('#p-midi-in');
  function fillPorts() {
    const p = midi.ports();
    const fill = (sel, list) => { const cur = sel.value; sel.innerHTML = '<option value="">—</option>' + list.map((x) => '<option value="' + x.id.replace(/"/g, '') + '">' + x.name.replace(/[<&>]/g, '') + '</option>').join(''); sel.value = list.some((x) => x.id === cur) ? cur : ''; sel.disabled = false; };
    fill(mo, p.outs); fill(mi, p.ins);
  }
  $('#p-midi').addEventListener('click', async () => {
    try { await midi.enable(); fillPorts(); toast(t('toast.midiOn')); } catch (e) { toastErr(e); }
  });
  dev.on((w) => { if (w === 'midi') fillPorts(); });
  mo.addEventListener('change', () => midi.setOut(mo.value));
  mi.addEventListener('change', () => midi.setIn(mi.value));
})(window.TNR);
