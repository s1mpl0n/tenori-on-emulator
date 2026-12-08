/* TENORI-ON Web Emulator – static data
 * Voice list, scales, factory defaults and LCD fonts.
 * Sources: TENORI-ON Manual (voice list p.119-121, defaults p.39-41, scales p.44),
 * Pika Blue firmware docs (extra scales / animations / loop speeds).
 */
'use strict';
window.TNR = window.TNR || {};

(function (T) {
  /* Emulator version – keep in sync with package.json (checked by tests/menu-test.js) */
  T.VERSION = '0.1.1';

  /* ------------------------------------------------------------------ */
  /* Performance modes per layer (layer 1..16 -> index 0..15)            */
  T.MODE_OF_LAYER = ['Score', 'Score', 'Score', 'Score', 'Score', 'Score', 'Score',
    'Random', 'Random', 'Random', 'Random', 'Draw', 'Draw', 'Bounce', 'Push', 'Solo'];

  /* ------------------------------------------------------------------ */
  /* Voices: 16 x 16 matrix, index = (row-1)*16 + (col-1)                */
  /* [name, engine, params]  – engines are implemented in synth.js        */
  /*  offline-rendered: fm, modal, pluck, piano, chip, sweep, noise, perc, kit
   *  realtime:         synth (organ/pad/lead/strings/winds), evolve (push)
   *  user:             user sample slot                                   */
  const V = [];
  const v = (n, e, p) => V.push([n, e, p || {}]);

  // ---- 01 ----
  v('Photon', 'fm', { r: 1, i: 1.3, id: 0.07, d: 0.9 });
  v('Photopia', 'fm', { r: 2, i: 1.5, id: 0.3, d: 1.4, cd: 7 });
  v('Pearl', 'modal', { p: 'glass', d: 1.2, b: 0.6 });
  v('Pulse', 'chip', { w: 'p25', d: 0.25, lp: 6 });
  v('Cell', 'fm', { r: 3.5, i: 2, id: 0.05, d: 0.5 });
  v('Pixel', 'chip', { w: 'sq', d: 0.12, ps: 12, pt: 0.02 });
  v('Serene', 'fm', { r: 1, i: 0.6, id: 0.6, d: 2.0, a: 0.01, cd: 5, tr: [4, 0.15] });
  v('Electron', 'fm', { r: 7, i: 3, id: 0.03, d: 0.6 });
  v('Winter', 'modal', { p: 'glass', d: 2.5, b: 0.9, nz: 0.08, cd: 6 });
  v('SoftMmb', 'modal', { p: 'marimba', d: 0.6, b: 0.3 });
  v('SoftAcco', 'synth', { h: [1, 0.7, 0.5, 0.35, 0.25, 0.15], n: 2, dt: 10, fc: 6, a: 0.03, s: 0.8, r: 0.12, g: 0.8 });
  v('SoftHarm', 'synth', { h: [1, 0.6, 0.5, 0.3, 0.25, 0.15], v: 8, vr: 5, a: 0.03, s: 0.9, r: 0.1, g: 0.8 });
  v('GrandPno', 'piano', { b: 0.7, d: 3 });
  v('QuietPno', 'piano', { b: 0.35, d: 2.5, ham: 0.3 });
  v('OldPiano', 'piano', { b: 0.6, d: 2, det: 12 });
  v('User1', 'user', { slot: 0 });
  // ---- 02 ----
  v('eKalimba', 'modal', { p: 'kalimba', d: 1.0, b: 0.5 });
  v('LiteOrg', 'synth', { h: [1, 0, 0.5, 0, 0.25], a: 0.005, s: 1, r: 0.06, ck: 0.3 });
  v('GlassTap', 'modal', { p: 'glass', d: 0.4, b: 1, nz: 0.3 });
  v('Drop', 'sweep', { w: 'sine', f0: -12, f1: 7, t: 0.05, d: 0.12 });
  v('Shimmery', 'fm', { r: 3, i: 1.5, id: 0.4, d: 2, cd: 9, tr: [6, 0.3] });
  v('Mist', 'synth', { w: 'triangle', n: 2, dt: 12, fc: 3, a: 0.08, s: 0.7, r: 0.6, nz: 0.08 });
  v('Acorn', 'modal', { p: 'wood', d: 0.15 });
  v('Chime', 'modal', { p: 'tubular', d: 2.5, b: 0.8 });
  v('ThumbPno', 'modal', { p: 'kalimba', d: 0.7, b: 0.7, nz: 0.15 });
  v('ToyTrain', 'chip', { w: 'sq', d: 0.3, vib: 0.3, vr: 12 });
  v('ToyBanjo', 'pluck', { d: 0.6, b: 0.9, pp: 0.1 });
  v('LazyBass', 'fm', { r: 1, i: 2, id: 0.15, d: 0.5, ot: -2 });
  v('Crocus', 'fm', { r: 4, i: 1, id: 0.2, d: 1.2 });
  v('CandyCan', 'chip', { w: 'tri', d: 0.3, ps: 5, pt: 0.03, echo: [0.15, 0.35] });
  v('Peaceful', 'fm', { r: 1, i: 0.9, id: 0.5, d: 1.8, a: 0.008, cd: 6 });
  v('User2', 'user', { slot: 1 });
  // ---- 03 ----
  v('OrgFlute', 'synth', { h: [1, 0.3, 0.12, 0.05], a: 0.012, s: 1, r: 0.08, v: 6, vr: 5.5, nz: 0.05 });
  v('GtrHarmo', 'modal', { pr: [[1, 1, 1], [2, 0.15, 0.5], [3, 0.05, 0.3]], d: 1.5, nz: 0.05, ot: 1 });
  v('GreenFlt', 'synth', { h: [1, 0.15, 0.05], nz: 0.15, v: 5, vr: 5, a: 0.04, s: 0.9, r: 0.12 });
  v('Lonely', 'synth', { h: [1, 0.05], nz: 0.08, v: 8, vr: 4.5, vd: 0.2, a: 0.06, s: 0.9, r: 0.2 });
  v('Murmur', 'synth', { w: 'sawtooth', fc: 1.5, q: 4, a: 0.08, s: 0.8, r: 0.25, v: 4 });
  v('OrganLT', 'synth', { h: [1, 1, 0.6, 0.4, 0, 0.3, 0, 0.2], lz: 6, ld: 0.25, a: 0.006, s: 1, r: 0.08 });
  v('TinyWind', 'synth', { h: [1, 0.3, 0.1], nz: 0.25, v: 6, vr: 6, a: 0.03, s: 0.9, r: 0.08, ot: 1 });
  v('Bassoon', 'synth', { h: [1, 0.7, 0.9, 0.5, 0.4, 0.3, 0.2], fc: 4, a: 0.04, s: 0.9, r: 0.1, v: 4, ot: -1 });
  v('Hopper', 'chip', { w: 'sq', ps: -12, pt: 0.06, d: 0.15 });
  v('PopEcho', 'chip', { w: 'sine', d: 0.1, echo: [0.18, 0.45] });
  v('PopStr', 'synth', { w: 'sawtooth', n: 2, dt: 8, fc: 6, a: 0.005, d: 0.25, s: 0, r: 0.15 });
  v('Maple', 'modal', { p: 'wood', d: 0.4, b: 0.5 });
  v('ToyRobot', 'chip', { w: 'sq', arp: [0, 12], ar: 30, d: 0.25 });
  v('Tropical', 'modal', { p: 'steel', d: 0.8 });
  v('Floating', 'fm', { r: 0.5, i: 1, id: 1, d: 2.5, a: 0.05, cd: 8 });
  v('User3', 'user', { slot: 2 });
  // ---- 04 ----
  v('NMCanon', 'synth', { w: 'square', fc: 5, a: 0.004, d: 0.3, s: 0.4, r: 0.1, v: 8, vr: 6 });
  v('LeedPlus', 'synth', { w: 'sawtooth', n: 2, dt: 6, fc: 5, fe: 4, fd: 0.2, a: 0.003, s: 0.7, r: 0.1 });
  v('DotGame', 'chip', { w: 'sq', d: 0.08 });
  v('HardBeep', 'synth', { w: 'square', a: 0.002, s: 1, r: 0.01, g: 0.7 });
  v('PopFlang', 'fm', { r: 1.01, i: 1.5, id: 0.2, d: 0.3 });
  v('PeekTone', 'chip', { w: 'sine', ps: 12, pt: 0.01, d: 0.15 });
  v('RetroPop', 'chip', { w: 'p12', d: 0.15, ps: 7, pt: 0.03 });
  v('SonarPad', 'fm', { r: 1, i: 0.6, id: 0.05, d: 1.5, a: 0.004, echo: [0.25, 0.4] });
  v('CaveDrop', 'sweep', { w: 'sine', f0: -12, f1: 0, t: 0.04, d: 0.4, echo: [0.3, 0.5] });
  v('DullBeep', 'synth', { w: 'triangle', fc: 2, a: 0.003, s: 1, r: 0.02 });
  v('SnapStr', 'pluck', { d: 0.4, b: 0.95 });
  v('MellowB', 'fm', { r: 1, i: 0.8, id: 0.3, d: 0.8, ot: -2 });
  v('BasicB', 'synth', { w: 'sawtooth', fc: 3, fe: 3, fd: 0.15, a: 0.003, d: 0.4, s: 0.5, r: 0.08, ot: -2 });
  v('PowerB', 'synth', { w: 'sawtooth', n: 2, dt: 10, fc: 5, fe: 2, fd: 0.1, dist: 2, a: 0.003, s: 0.8, r: 0.06, ot: -2 });
  v('MetalB', 'fm', { r: 3.5, i: 4, id: 0.08, d: 0.6, ot: -2 });
  v('SlowB', 'synth', { w: 'sawtooth', fc: 2, a: 0.08, s: 0.8, r: 0.1, ot: -2 });
  // ---- 05 ----
  v('EchoBass', 'fm', { r: 1, i: 1.5, id: 0.1, d: 0.4, ot: -2, echo: [0.25, 0.4] });
  v('PizzStr', 'pluck', { d: 0.3, b: 0.5, bd: 1 });
  v('SinePop', 'chip', { w: 'sine', d: 0.18, ps: 5, pt: 0.008 });
  v('PowerPop', 'chip', { w: 'sq', d: 0.2, ps: 12, pt: 0.015, lp: 8 });
  v('Blip', 'chip', { w: 'sq', d: 0.05 });
  v('WindPass', 'noise', { f: 4, q: 3, a: 0.12, d: 0.5, sw: 1 });
  v('DonPiyo', 'sweep', { w: 'sine', f0: 12, f1: 0, t: 0.08, d: 0.2 });
  v('MetalHit', 'modal', { p: 'metal', d: 0.5, nz: 0.3 });
  v('BuzzPop', 'chip', { w: 'saw', lp: 12, d: 0.12 });
  v('FlowOut', 'sweep', { w: 'sine', f0: 0, f1: -24, t: 0.6, d: 0.8 });
  v('Spring', 'sweep', { w: 'tri', f0: -12, f1: 0, t: 0.3, d: 0.5, vib: 1.5, vr: 18 });
  v('BublEcho', 'sweep', { w: 'sine', f0: -7, f1: 12, t: 0.06, d: 0.1, echo: [0.2, 0.5] });
  v('Pico', 'chip', { w: 'sq', d: 0.06, ps: 12, pt: 0.01, ot: 1 });
  v('LightPop', 'chip', { w: 'tri', d: 0.1, ps: 7, pt: 0.01 });
  v('RainDrop', 'sweep', { w: 'sine', f0: 12, f1: 0, t: 0.02, d: 0.15, ot: 1 });
  v('Creak', 'noise', { cr: 1, d: 0.6 });
  // ---- 06 ----
  v('TreeFrog', 'chip', { w: 'sq', rep: 3, ri: 0.035, ps: 5, pt: 0.01, d: 0.025, lp: 4 });
  v('Squeeze', 'sweep', { w: 'saw', f0: -3, f1: 3, t: 0.3, lp: 5, d: 0.4 });
  v('FootStep', 'perc', { k: 'stomp', d: 0.09 });
  v('Carib', 'modal', { p: 'steel', d: 0.6, b: 0.8 });
  v('Point', 'fm', { r: 5, i: 1, id: 0.01, d: 0.15 });
  v('EchoTom', 'perc', { k: 'tom', d: 0.4, echo: [0.2, 0.45] });
  v('PureTom', 'perc', { k: 'tom', d: 0.35, pure: 1 });
  v('TinBox', 'modal', { p: 'metal', d: 0.2, nz: 0.4, ot: 1 });
  v('Boom', 'perc', { k: 'boom', d: 0.5 });
  v('LowBoom', 'perc', { k: 'boom', d: 0.7, ot: -1 });
  v('EchoBoom', 'perc', { k: 'boom', d: 0.5, echo: [0.22, 0.45] });
  v('SoftBoom', 'perc', { k: 'boom', d: 0.4, soft: 1 });
  v('LargeBox', 'perc', { k: 'box', d: 0.25, ot: -1 });
  v('Barrel', 'perc', { k: 'box', d: 0.3, wood: 1 });
  v('AirSynth', 'synth', { w: 'sawtooth', n: 2, dt: 10, fc: 3, a: 0.05, s: 0.7, r: 0.3, nz: 0.1 });
  v('SteelDrm', 'modal', { p: 'steel', d: 1.0 });
  // ---- 07 (drum kits) ----
  v('HighKit', 'kit', { kit: 'high' });
  v('BumpKit', 'kit', { kit: 'bump' });
  v('StompKit', 'kit', { kit: 'stomp' });
  v('BangKit', 'kit', { kit: 'bang' });
  v('ScrubKit', 'kit', { kit: 'scrub' });
  v('HandKit', 'kit', { kit: 'hand' });
  v('MouthKit', 'kit', { kit: 'mouth' });
  v('EastKit', 'kit', { kit: 'east' });
  v('EastKit2', 'kit', { kit: 'east2' });
  v('EchoKit', 'kit', { kit: 'echo' });
  v('PowerKit', 'kit', { kit: 'power' });
  v('SnapKit', 'kit', { kit: 'snap' });
  v('LowKit', 'kit', { kit: 'low' });
  v('MidKit', 'kit', { kit: 'mid' });
  v('Knocks', 'perc', { k: 'knock', d: 0.12 });
  v('Stomp', 'perc', { k: 'stomp', d: 0.2 });
  // ---- 08 ----
  v('Square', 'chip', { w: 'sq', d: 0.4, lp: 10 });
  v('Aroma', 'fm', { r: 2, i: 0.7, id: 0.4, d: 1.2, cd: 5, a: 0.01 });
  v('Sprout', 'chip', { w: 'tri', ps: -5, pt: 0.04, d: 0.2 });
  v('Spot', 'fm', { r: 1, i: 3, id: 0.02, d: 0.2 });
  v('Quasar', 'fm', { r: 2, i: 2, id: 0.2, d: 1.0, tr: [8, 0.4] });
  v('BeanBag', 'modal', { pr: [[1, 1, 1], [2.4, 0.3, 0.5]], d: 0.15, nz: 0.6 });
  v('TipToe', 'modal', { p: 'marimba', d: 0.15, ot: 1 });
  v('Gemini', 'fm', { r: 1, i: 1, id: 0.1, d: 0.6, cd: 15 });
  v('Apollo', 'fm', { r: 3, i: 2, id: 0.3, d: 1.5, echo: [0.3, 0.35] });
  v('Hexagon', 'chip', { w: 'p12', arp: [0, 7], ar: 20, d: 0.3 });
  v('Green', 'fm', { r: 2.01, i: 1.2, id: 0.15, d: 0.8 });
  v('DoLoop', 'chip', { w: 'sq', arp: [0, 4, 7, 12], ar: 24, d: 0.5, lp: 8 });
  v('Milli', 'chip', { w: 'sine', d: 0.03, ot: 2 });
  v('Centi', 'chip', { w: 'tri', d: 0.06, ot: 1 });
  v('Deca', 'chip', { w: 'sq', d: 0.12, lp: 8 });
  v('Hect', 'chip', { w: 'saw', d: 0.25, lp: 4, ot: -1 });
  // ---- 09 ----
  v('Peanuts', 'modal', { pr: [[1, 1, 1], [2.7, 0.4, 0.5], [4.9, 0.2, 0.3]], d: 0.12, nz: 0.2 });
  v('Walnut', 'modal', { p: 'wood', d: 0.2, ot: -1 });
  v('Ping', 'fm', { r: 1, i: 0.3, id: 0.02, d: 0.8 });
  v('Pong', 'fm', { r: 1, i: 0.5, id: 0.02, d: 0.3, ot: -1 });
  v('Mallet', 'modal', { p: 'marimba', d: 0.5, b: 0.6 });
  v('HumOrgan', 'synth', { h: [1, 0.5], v: 3, vr: 5, a: 0.01, s: 1, r: 0.06 });
  v('BuzOrgan', 'synth', { h: [1, 0.5, 0.33, 0.25, 0.2, 0.17, 0.14, 0.12], a: 0.005, s: 1, r: 0.05, g: 0.7 });
  v('PopOrgan', 'synth', { h: [1, 0, 1, 0, 0.5], ck: 0.6, a: 0.003, d: 0.4, s: 0.6, r: 0.06 });
  v('JazOrgan', 'synth', { h: [1, 1, 1, 0, 0, 0, 0, 0.5], lz: 5.5, ld: 0.2, ck: 0.8, a: 0.003, s: 1, r: 0.05 });
  v('ResOrgan', 'synth', { w: 'sawtooth', fc: 3, q: 8, a: 0.005, s: 0.9, r: 0.06 });
  v('FuzOrgan', 'synth', { h: [1, 0.8, 0.6], dist: 3, a: 0.004, s: 1, r: 0.05, g: 0.6 });
  v('PufOrgan', 'synth', { h: [1, 0.2], a: 0.06, s: 1, r: 0.1, nz: 0.1 });
  v('PicOrgan', 'synth', { h: [1, 0, 0.3], a: 0.004, s: 1, r: 0.05, ot: 1 });
  v('DropEcho', 'sweep', { w: 'sine', f0: -12, f1: 7, t: 0.05, d: 0.1, echo: [0.22, 0.5] });
  v('Sesame', 'modal', { pr: [[1, 1, 1], [3.1, 0.5, 0.4], [5.3, 0.3, 0.2]], d: 0.1, ot: 1 });
  v('Delta', 'fm', { r: 3, i: 2.5, id: 0.15, d: 0.7 });
  // ---- 10 ----
  v('Marble', 'modal', { p: 'glass', d: 0.3, nz: 0.2, ot: 1 });
  v('PinBall', 'chip', { w: 'sq', ps: -12, pt: 0.02, d: 0.1, echo: [0.08, 0.3] });
  v('TinToy', 'modal', { p: 'metal', d: 0.3, ot: 1 });
  v('Chick', 'sweep', { w: 'sine', f0: 5, f1: -3, t: 0.05, d: 0.08, ot: 2 });
  v('Vibes', 'modal', { p: 'vibes', d: 2, tr: [5, 0.3] });
  v('SineMmb', 'modal', { pr: [[1, 1, 1], [4, 0.1, 0.3]], d: 0.5 });
  v('Harp', 'pluck', { d: 1.5, b: 0.6, pp: 0.3 });
  v('Opinion', 'fm', { r: 0.5, i: 3, id: 0.3, d: 0.5 });
  v('Stuffy', 'synth', { w: 'square', fc: 1.2, a: 0.01, d: 0.3, s: 0.3, r: 0.08 });
  v('Sulky', 'synth', { w: 'sawtooth', fc: 1, q: 3, a: 0.05, s: 0.8, r: 0.2 });
  v('Log', 'modal', { p: 'wood', d: 0.3, ot: -1 });
  v('Oscillat', 'synth', { w: 'sine', v: 100, vr: 8, a: 0.003, s: 1, r: 0.03 });
  v('Grief', 'fm', { r: 1, i: 0.8, id: 0.6, d: 1.5, a: 0.015, cd: 4, tr: [3, 0.1] });
  v('Bubble', 'sweep', { w: 'sine', f0: -5, f1: 10, t: 0.05, d: 0.06, rep: 2, ri: 0.06 });
  v('Plankton', 'chip', { w: 'tri', arp: [0, 12, 24], ar: 40, d: 0.2, ot: 1 });
  v('Popcorn', 'chip', { w: 'sq', ps: 12, pt: 0.005, d: 0.04, lp: 8 });
  // ---- 11 ----
  v('Acordion', 'synth', { h: [1, 0.8, 0.7, 0.5, 0.4, 0.3, 0.2], n: 2, dt: 14, fc: 8, a: 0.03, s: 0.9, r: 0.1, g: 0.8 });
  v('Viola', 'synth', { w: 'sawtooth', n: 3, dt: 8, fc: 4, a: 0.06, s: 0.9, r: 0.25, v: 12, vr: 5.5, vd: 0.15 });
  v('Cello', 'synth', { w: 'sawtooth', n: 3, dt: 8, fc: 3, a: 0.07, s: 0.9, r: 0.3, v: 12, vr: 5, vd: 0.15, ot: -1 });
  v('Violin', 'synth', { w: 'sawtooth', n: 3, dt: 8, fc: 5, a: 0.05, s: 0.9, r: 0.25, v: 14, vr: 6, vd: 0.12, ot: 1 });
  v('Contrabs', 'synth', { w: 'sawtooth', n: 2, dt: 6, fc: 2.5, a: 0.06, s: 0.9, r: 0.25, v: 8, vr: 5, ot: -2 });
  v('SfotStr', 'synth', { w: 'sawtooth', n: 3, dt: 12, fc: 2, a: 0.12, s: 0.9, r: 0.4, v: 8, vr: 5 });
  v('Strings', 'synth', { w: 'sawtooth', n: 3, dt: 12, fc: 3.5, a: 0.08, s: 0.9, r: 0.35, v: 8, vr: 5.5 });
  v('Piccolo', 'synth', { h: [1, 0.1], nz: 0.1, v: 6, vr: 6, a: 0.03, s: 0.9, r: 0.06, ot: 1 });
  v('Flute', 'synth', { h: [1, 0.2, 0.08], nz: 0.15, v: 8, vr: 5, vd: 0.15, a: 0.04, s: 0.9, r: 0.1 });
  v('Recorder', 'synth', { h: [1, 0.3, 0.15, 0.05], nz: 0.08, v: 2, vr: 5, a: 0.025, s: 0.9, r: 0.06 });
  v('PanFlute', 'synth', { h: [1, 0.05], nz: 0.35, v: 5, vr: 5, a: 0.05, s: 0.85, r: 0.15, ck: 0.4 });
  v('Bagpipe', 'synth', { h: [1, 0.9, 0.85, 0.7, 0.65, 0.5, 0.45, 0.3, 0.25, 0.2], fc: 10, a: 0.012, s: 1, r: 0.05, g: 0.6 });
  v('Clarinet', 'synth', { h: [1, 0, 0.6, 0, 0.4, 0, 0.25, 0, 0.15], a: 0.03, s: 0.9, r: 0.08, v: 3, vr: 5 });
  v('Oboe', 'synth', { h: [0.6, 1, 0.8, 0.6, 0.4, 0.3, 0.2, 0.1], a: 0.02, s: 0.9, r: 0.06, v: 5, vr: 5.5 });
  v('Harmnica', 'synth', { h: [1, 0.8, 0.6, 0.5, 0.3, 0.2], v: 6, vr: 6, a: 0.02, s: 0.9, r: 0.06 });
  v('El.Grand', 'piano', { b: 0.8, d: 2, det: 6, el: 1 });
  // ---- 12 ----
  v('LadyBird', 'fm', { r: 4, i: 0.8, id: 0.03, d: 0.25, ot: 1 });
  v('Tsugumi', 'sweep', { w: 'sine', f0: 7, f1: 0, t: 0.06, d: 0.12, vib: 0.5, vr: 25 });
  v('WhiteEye', 'sweep', { w: 'sine', f0: 12, f1: 5, t: 0.04, d: 0.05, rep: 2, ri: 0.07, ot: 1 });
  v('NewHope', 'fm', { r: 2, i: 1, id: 0.5, d: 1.5, cd: 6, a: 0.02 });
  v('Trickle', 'sweep', { w: 'sine', f0: 0, f1: 5, t: 0.03, d: 0.05, rep: 3, ri: 0.05 });
  v('MayFly', 'chip', { w: 'tri', vib: 0.5, vr: 20, d: 0.3 });
  v('Moth', 'chip', { w: 'p12', tr: [25, 0.8], d: 0.3, lp: 4 });
  v('GlasPerc', 'modal', { p: 'glass', d: 0.6, nz: 0.15 });
  v('SineLead', 'synth', { w: 'sine', v: 10, vr: 5.5, vd: 0.2, a: 0.01, s: 1, r: 0.1 });
  v('Flick', 'chip', { w: 'sq', d: 0.02, ot: 1 });
  v('Doze', 'synth', { w: 'triangle', fc: 1.5, a: 0.15, s: 0.9, r: 1 });
  v('Sleep', 'synth', { w: 'sine', n: 2, dt: 5, a: 0.25, s: 0.9, r: 1.5 });
  v('ElecToy', 'chip', { w: 'sq', arp: [0, 7, 12], ar: 15, d: 0.4, lp: 8 });
  v('Frog', 'sweep', { w: 'sq', f0: -5, f1: 0, t: 0.05, rep: 2, ri: 0.08, lp: 3, d: 0.06 });
  v('RadioPno', 'piano', { b: 0.5, d: 1.8, radio: 1 });
  v('Droid', 'sweep', { w: 'sq', f0: 12, f1: -12, t: 0.15, vib: 3, vr: 30, d: 0.2, lp: 6 });
  // ---- 13 ----
  v('Children', 'modal', { pr: [[1, 1, 1], [2, 0.3, 0.6], [3, 0.2, 0.4], [4.2, 0.15, 0.3]], d: 0.8, nz: 0.05 });
  v('Aqua', 'sweep', { w: 'sine', f0: 3, f1: 0, t: 0.03, d: 0.5, tr: [6, 0.3], echo: [0.2, 0.35] });
  v('Pierrot', 'chip', { w: 'p25', vib: 0.4, vr: 7, d: 0.5, lp: 6 });
  v('Musicbox', 'modal', { p: 'musicbox', d: 1.8, ot: 1 });
  v('Fairy', 'fm', { r: 4, i: 1.5, id: 0.3, d: 1.8, cd: 8, ot: 1 });
  v('Ukulet', 'pluck', { d: 0.8, b: 0.75, pp: 0.2 });
  v('Molecule', 'chip', { w: 'sine', arp: [0, 12], ar: 25, d: 0.3, ot: 1 });
  v('Sparkler', 'fm', { r: 7.1, i: 2, id: 0.05, d: 0.6, ot: 1 });
  v('AirTweet', 'sweep', { w: 'sine', f0: 12, f1: 2, t: 0.05, d: 0.06, rep: 2, ri: 0.07 });
  v('Neutrino', 'fm', { r: 1, i: 0.4, id: 0.05, d: 0.3, ot: 2 });
  v('CosmoRay', 'sweep', { w: 'sine', f0: 24, f1: 0, t: 0.15, d: 0.4 });
  v('Elf', 'modal', { p: 'glass', d: 0.5, ot: 1 });
  v('Elfin', 'fm', { r: 3, i: 0.8, id: 0.2, d: 0.8, ot: 1 });
  v('ChitChat', 'chip', { w: 'sq', rep: 4, ri: 0.04, d: 0.02, ps: 5, pt: 0.01, lp: 6 });
  v('RayDrop', 'sweep', { w: 'sine', f0: 12, f1: -12, t: 0.08, d: 0.15 });
  v('Ozone', 'synth', { w: 'sawtooth', n: 2, dt: 20, fc: 4, a: 0.02, d: 0.4, s: 0.5, r: 0.3, nz: 0.12 });
  // ---- 14 ----
  v('Chrome', 'modal', { p: 'metal', d: 1.2, b: 0.8 });
  v('Oak', 'modal', { p: 'wood', d: 0.25 });
  v('Awake', 'fm', { r: 2, i: 1.5, id: 0.08, d: 0.8 });
  v('Ebony', 'modal', { p: 'marimba', d: 0.5, b: 0.7 });
  v('Epoxy', 'modal', { pr: [[1, 1, 1], [2.2, 0.5, 0.4], [3.9, 0.3, 0.2]], d: 0.3 });
  v('Pendulum', 'fm', { r: 1, i: 0.5, id: 0.05, d: 1.2 });
  v('Xylophon', 'modal', { p: 'xylo', d: 0.5 });
  v('Marimba', 'modal', { p: 'marimba', d: 0.8 });
  v('MetalXY', 'modal', { pr: [[1, 1, 1], [3.0, 0.6, 0.6], [6.4, 0.4, 0.3]], d: 0.8 });
  v('SoftFoot', 'perc', { k: 'box', d: 0.15, soft: 1 });
  v('PopUP', 'sweep', { w: 'sine', f0: -12, f1: 3, t: 0.05, d: 0.15 });
  v('Helium', 'sweep', { w: 'sine', f0: 12, f1: 24, t: 0.2, vib: 0.5, vr: 9, d: 0.3 });
  v('Locust', 'chip', { w: 'saw', tr: [30, 0.9], d: 0.3, lp: 6 });
  v('TinyBell', 'modal', { p: 'tubular', d: 1, ot: 1 });
  v('PopVibes', 'modal', { p: 'vibes', d: 0.6 });
  v('Balimba', 'modal', { pr: [[1, 1, 1], [4, 0.25, 0.4], [5.4, 0.2, 0.5], [10, 0.08, 0.2]], d: 0.7 });
  // ---- 15 (Push voices – evolve while held) ----
  v('Candera', 'evolve', { w: 'sawtooth', n: 2, dt0: 4, dt1: 18, fc0: 1.2, fc1: 10, T: 5, q: 2, lr0: 0.5, lr1: 6, ld0: 0, ld1: 15 });
  v('Orbit', 'evolve', { w: 'sine', fm: 2, fi0: 0.1, fi1: 3, T: 6, lr0: 0.5, lr1: 9, ld0: 0.0, ld1: 0.5, lt: 'amp' });
  v('Helix', 'evolve', { w: 'sawtooth', n: 3, dt0: 6, dt1: 25, fc0: 2, fc1: 6, T: 4, q: 6, lr0: 0.3, lr1: 4, ld0: 0.3, ld1: 0.9, lt: 'filter' });
  v('Fade', 'evolve', { w: 'sawtooth', n: 2, dt0: 10, dt1: 3, fc0: 12, fc1: 1, T: 5, q: 1 });
  v('Appear', 'evolve', { w: 'triangle', n: 2, dt0: 2, dt1: 12, fc0: 0.6, fc1: 8, T: 5, a: 1.5 });
  v('SlowRay', 'evolve', { w: 'sawtooth', n: 2, dt0: 8, dt1: 8, fc0: 0.8, fc1: 14, T: 8, q: 4 });
  v('PhaseOrg', 'evolve', { h: [1, 1, 0.6, 0.4, 0.3, 0.2], n: 2, dt0: 0, dt1: 30, T: 5, lr0: 0.2, lr1: 6, ld0: 0, ld1: 0.4, lt: 'amp' });
  v('Sunspot', 'evolve', { w: 'sawtooth', n: 2, dt0: 5, dt1: 15, fc0: 1.5, fc1: 12, T: 4, q: 3, nz0: 0, nz1: 0.4 });
  v('Whistle', 'evolve', { w: 'sine', nz0: 0.05, nz1: 0.15, T: 4, lr0: 3, lr1: 7, ld0: 0, ld1: 40, lt: 'pitch', ot: 1 });
  v('Corona', 'evolve', { h: [1, 0, 0.2, 0, 0.1], n: 3, dt0: 0, dt1: 20, fm: 4, fi0: 0, fi1: 2, T: 6, lr0: 1, lr1: 7, ld0: 0, ld1: 0.3, lt: 'amp' });
  v('Diode', 'evolve', { w: 'square', n: 2, dt0: 0, dt1: 40, fc0: 2, fc1: 8, T: 4 });
  v('Zone', 'evolve', { w: 'sawtooth', n: 3, dt0: 15, dt1: 5, fc0: 0.8, fc1: 3, T: 6, q: 6, lr0: 0.1, lr1: 2, ld0: 0.2, ld1: 0.6, lt: 'filter', ot: -1 });
  v('Venus', 'evolve', { w: 'triangle', n: 3, dt0: 5, dt1: 15, fc0: 1.5, fc1: 6, T: 6, lr0: 4, lr1: 6, ld0: 0, ld1: 12, lt: 'pitch' });
  v('Mercury', 'evolve', { w: 'sine', fm: 3.5, fi0: 0.2, fi1: 6, T: 5 });
  v('Polar', 'evolve', { w: 'sine', n: 3, dt0: 2, dt1: 35, T: 6, lr0: 0.5, lr1: 3, ld0: 0, ld1: 0.3, lt: 'amp' });
  v('Pai', 'evolve', { w: 'square', fc0: 1, fc1: 5, T: 3, q: 8, lr0: 2, lr1: 12, ld0: 0.2, ld1: 0.8, lt: 'filter' });
  // ---- 16 (Solo voices) ----
  v('SlowFlux', 'synth', { w: 'sawtooth', n: 2, dt: 10, fc: 2, fe: 2, fd: 0.6, a: 0.05, s: 0.8, r: 0.3, lfoF: [0.5, 0.5] });
  v('AirFlow', 'synth', { w: 'triangle', n: 2, dt: 8, fc: 4, a: 0.01, d: 0.3, s: 0.6, r: 0.25, nz: 0.15, v: 6, vr: 5 });
  v('Dynamo', 'synth', { w: 'sawtooth', fc: 3, fe: 5, fd: 0.12, q: 6, a: 0.002, d: 0.2, s: 0.4, r: 0.1 });
  v('Field', 'synth', { w: 'triangle', n: 3, dt: 12, a: 0.02, s: 0.8, r: 0.4 });
  v('Closed', 'synth', { w: 'square', fc: 1.5, q: 2, a: 0.004, d: 0.15, s: 0.3, r: 0.08 });
  v('Parallel', 'synth', { w: 'sawtooth', n: 2, dt: 6, iv: 7, fc: 4, a: 0.005, s: 0.7, r: 0.15, g: 0.7 });
  v('Proton', 'synth', { w: 'square', fc: 6, fe: 3, fd: 0.08, a: 0.002, d: 0.1, s: 0.5, r: 0.08, ps: 12, pt: 0.02 });
  v('Radiator', 'synth', { w: 'sawtooth', n: 2, dt: 15, fc: 2.5, q: 5, a: 0.02, s: 0.8, r: 0.2, lfoF: [6, 0.5] });
  v('Neutron', 'synth', { w: 'sine', a: 0.003, d: 0.2, s: 0.6, r: 0.12, v: 15, vr: 7 });
  v('Particle', 'synth', { w: 'square', a: 0.001, d: 0.06, s: 0.2, r: 0.05, fc: 8, ot: 1 });
  v('Aerial', 'synth', { w: 'sine', iv: 12, a: 0.02, s: 0.8, r: 0.3, nz: 0.06 });
  v('Ion', 'synth', { w: 'triangle', a: 0.002, d: 0.12, s: 0.4, r: 0.1, ps: -12, pt: 0.03 });
  v('Glow', 'synth', { w: 'sine', n: 3, dt: 7, a: 0.04, s: 0.9, r: 0.5, lz: 4, ld: 0.2 });
  v('Spiral', 'synth', { w: 'sawtooth', n: 2, dt: 7, fc: 2, q: 7, a: 0.01, s: 0.8, r: 0.2, lfoF: [3, 0.8] });
  v('Oxygen', 'synth', { w: 'triangle', a: 0.01, s: 0.8, r: 0.2, nz: 0.3, v: 4, vr: 5 });
  v('Velocity', 'synth', { w: 'sawtooth', n: 2, dt: 9, fc: 4, fe: 6, fd: 0.25, q: 3, a: 0.002, s: 0.7, r: 0.12 });

  T.VOICES = V;
  T.voiceName = (i) => V[i][0];
  T.voiceNum = (i) => String(Math.floor(i / 16) + 1).padStart(2, '0') + '/' + String((i % 16) + 1).padStart(2, '0');
  T.isKit = (i) => V[i][1] === 'kit';
  T.isUser = (i) => V[i][1] === 'user';
  T.isSustained = (i) => V[i][1] === 'synth' || V[i][1] === 'evolve';
  const vi = (row, col) => (row - 1) * 16 + (col - 1);

  /* ------------------------------------------------------------------ */
  /* Factory defaults (Manual p.40/41)                                    */
  T.DEFAULT_VOICES = [vi(1, 1), vi(2, 15), vi(3, 1), vi(4, 8), vi(5, 3), vi(6, 10), vi(7, 10), vi(8, 5),
    vi(9, 1), vi(10, 13), vi(11, 12), vi(12, 1), vi(13, 1), vi(14, 4), vi(15, 2), vi(16, 2)];
  // [type, size, dir] dir: 'Expand' | 'Shrink' | 'None' | 'Exp/Shr'
  T.DEFAULT_ANIM = [
    ['Circle', 3, 'Expand'], ['Square', 3, 'Expand'], ['Diamond', 4, 'Shrink'], ['Cross', 3, 'Expand'],
    ['Plus', 3, 'Expand'], ['Circle', 4, 'Shrink'], ['Diamond', 5, 'Expand'], ['Circle', 4, 'Expand'],
    ['Square', 3, 'Shrink'], ['Diamond', 4, 'Expand'], ['Plus', 6, 'Shrink'], ['Circle', 5, 'Expand'],
    ['Square', 4, 'Expand'], ['Simple', 1, 'None'], ['Circle', 5, 'Exp/Shr'], ['V-Line', 1, 'None']];
  T.ANIM_TYPES = ['Simple', 'Circle', 'Square', 'Diamond', 'Cross', 'Plus'];
  // Pika Blue firmware A030+: unlocked / additional animations
  T.ANIM_TYPES_PIKA = ['V-Bar', 'H-Bar', 'Block', 'ThinCross', 'SpiralL', 'SpiralR', 'Heart', 'Firework', 'Drop'];

  /* ------------------------------------------------------------------ */
  /* Scales (Manual p.44) – 16 rows, MIDI note numbers, C3 = 60           */
  const fromSteps = (steps) => { // build 16 notes from an interval set starting at C3
    const out = []; let oct = 0, k = 0;
    while (out.length < 16) { out.push(60 + oct * 12 + steps[k]); k++; if (k >= steps.length) { k = 0; oct++; } }
    return out;
  };
  T.SCALES = {
    Ionian: fromSteps([0, 2, 4, 5, 7, 9, 11]),
    Dorian: fromSteps([0, 2, 3, 5, 7, 9, 10]),
    Phrygian: fromSteps([0, 1, 3, 5, 7, 8, 10]),
    Lydian: fromSteps([0, 2, 4, 6, 7, 9, 11]),
    Mixolydian: fromSteps([0, 2, 4, 5, 7, 9, 10]),
    Aeolian: fromSteps([0, 2, 3, 5, 7, 8, 10]),
    Locrian: fromSteps([0, 1, 3, 5, 6, 8, 10]),
    Chromatic: fromSteps([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    OKINAWA: fromSteps([0, 4, 5, 7, 11]),
    // Pika Blue firmware (A006+) additional scales
    HarmMinor: fromSteps([0, 2, 3, 5, 7, 8, 11]),
    MelMinor: fromSteps([0, 2, 3, 5, 7, 9, 11]),
    Bebop: fromSteps([0, 2, 4, 5, 7, 9, 10, 11]),
    Blues6: fromSteps([0, 3, 5, 6, 7, 10]),
    Blues9: fromSteps([0, 2, 3, 4, 5, 7, 9, 10, 11]),
    WholeTone: fromSteps([0, 2, 4, 6, 8, 10]),
  };
  T.SCALE_NAMES = ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian', 'Chromatic', 'OKINAWA'];
  T.SCALE_NAMES_PIKA = ['HarmMinor', 'MelMinor', 'Bebop', 'Blues6', 'Blues9', 'WholeTone'];

  /* LED value tables (Manual p.25, 31, 50) – value set by pressing column */
  T.LEN_COLS = [50, 100, 200, 300, 400, 500, 600, 800, 1000, 2000, 3000, 4000, 5000, 6000, 8000, 9990];
  T.TEMPO_COLS = [50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200];
  T.VOL_COLS = [0, 10, 20, 30, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120, 127];
  T.lenToCol = (ms) => { for (let c = 0; c < 16; c++) if (ms <= T.LEN_COLS[c]) return c; return 15; };
  T.tempoToCol = (b) => { if (b <= 50) return 0; if (b > 190) return 15; return Math.min(15, Math.ceil((b - 50) / 10)); };
  T.volToCol = (v) => { for (let c = 0; c < 16; c++) if (v <= T.VOL_COLS[c]) return c; return 15; };
  T.LOOP_SPEEDS = [1, 2, 4, 8];
  // Pika Blue A041 extended loop speeds (15 values, slowest -> fastest)
  T.LOOP_SPEEDS_PIKA = [0.25, 0.5, 1, 4 / 3, 2, 8 / 3, 3, 4, 5, 16 / 3, 6, 20 / 3, 7, 8, 16];
  T.loopSpeedName = (s) => {
    const m = { 0.25: '1/4', 0.5: '1/2' }; if (m[s]) return m[s];
    if (Math.abs(s - Math.round(s)) < 1e-6) return String(Math.round(s));
    return Math.round(s * 3) + '/3';
  };
  T.REVERB_TYPES = ['NO EFFECT', 'HALL1', 'HALL2', 'ROOM1', 'ROOM2', 'ROOM3', 'STAGE1', 'STAGE2', 'PLATE1', 'PLATE2'];
  T.CHORUS_TYPES = ['NO EFFECT', 'CHORUS1', 'CHORUS2', 'FLANGR1', 'FLANGR2'];
  T.INTERIOR_TYPES = ['Song(DEMO)', 'Song(SD)', 'Clock', 'Clock+Song(DEMO)', 'Clock+Song(SD)'];

  /* ------------------------------------------------------------------ */
  /* LCD font 5x7 (column-major, LSB = top). Classic GLCD ASCII table.   */
  T.FONT5 = [
    [0, 0, 0, 0, 0], [0, 0, 0x5F, 0, 0], [0, 7, 0, 7, 0], [0x14, 0x7F, 0x14, 0x7F, 0x14], [0x24, 0x2A, 0x7F, 0x2A, 0x12],
    [0x23, 0x13, 0x08, 0x64, 0x62], [0x36, 0x49, 0x56, 0x20, 0x50], [0, 0x08, 0x07, 0x03, 0], [0, 0x1C, 0x22, 0x41, 0], [0, 0x41, 0x22, 0x1C, 0],
    [0x2A, 0x1C, 0x7F, 0x1C, 0x2A], [0x08, 0x08, 0x3E, 0x08, 0x08], [0, 0x80, 0x70, 0x30, 0], [0x08, 0x08, 0x08, 0x08, 0x08], [0, 0, 0x60, 0x60, 0],
    [0x20, 0x10, 0x08, 0x04, 0x02], [0x3E, 0x51, 0x49, 0x45, 0x3E], [0, 0x42, 0x7F, 0x40, 0], [0x72, 0x49, 0x49, 0x49, 0x46], [0x21, 0x41, 0x49, 0x4D, 0x33],
    [0x18, 0x14, 0x12, 0x7F, 0x10], [0x27, 0x45, 0x45, 0x45, 0x39], [0x3C, 0x4A, 0x49, 0x49, 0x31], [0x41, 0x21, 0x11, 0x09, 0x07], [0x36, 0x49, 0x49, 0x49, 0x36],
    [0x46, 0x49, 0x49, 0x29, 0x1E], [0, 0, 0x14, 0, 0], [0, 0x40, 0x34, 0, 0], [0, 0x08, 0x14, 0x22, 0x41], [0x14, 0x14, 0x14, 0x14, 0x14],
    [0, 0x41, 0x22, 0x14, 0x08], [0x02, 0x01, 0x59, 0x09, 0x06], [0x3E, 0x41, 0x5D, 0x59, 0x4E], [0x7C, 0x12, 0x11, 0x12, 0x7C], [0x7F, 0x49, 0x49, 0x49, 0x36],
    [0x3E, 0x41, 0x41, 0x41, 0x22], [0x7F, 0x41, 0x41, 0x41, 0x3E], [0x7F, 0x49, 0x49, 0x49, 0x41], [0x7F, 0x09, 0x09, 0x09, 0x01], [0x3E, 0x41, 0x41, 0x51, 0x73],
    [0x7F, 0x08, 0x08, 0x08, 0x7F], [0, 0x41, 0x7F, 0x41, 0], [0x20, 0x40, 0x41, 0x3F, 0x01], [0x7F, 0x08, 0x14, 0x22, 0x41], [0x7F, 0x40, 0x40, 0x40, 0x40],
    [0x7F, 0x02, 0x1C, 0x02, 0x7F], [0x7F, 0x04, 0x08, 0x10, 0x7F], [0x3E, 0x41, 0x41, 0x41, 0x3E], [0x7F, 0x09, 0x09, 0x09, 0x06], [0x3E, 0x41, 0x51, 0x21, 0x5E],
    [0x7F, 0x09, 0x19, 0x29, 0x46], [0x26, 0x49, 0x49, 0x49, 0x32], [0x03, 0x01, 0x7F, 0x01, 0x03], [0x3F, 0x40, 0x40, 0x40, 0x3F], [0x1F, 0x20, 0x40, 0x20, 0x1F],
    [0x3F, 0x40, 0x38, 0x40, 0x3F], [0x63, 0x14, 0x08, 0x14, 0x63], [0x03, 0x04, 0x78, 0x04, 0x03], [0x61, 0x59, 0x49, 0x4D, 0x43], [0, 0x7F, 0x41, 0x41, 0x41],
    [0x02, 0x04, 0x08, 0x10, 0x20], [0, 0x41, 0x41, 0x41, 0x7F], [0x04, 0x02, 0x01, 0x02, 0x04], [0x40, 0x40, 0x40, 0x40, 0x40], [0, 0x03, 0x07, 0x08, 0],
    [0x20, 0x54, 0x54, 0x78, 0x40], [0x7F, 0x28, 0x44, 0x44, 0x38], [0x38, 0x44, 0x44, 0x44, 0x28], [0x38, 0x44, 0x44, 0x28, 0x7F], [0x38, 0x54, 0x54, 0x54, 0x18],
    [0, 0x08, 0x7E, 0x09, 0x02], [0x18, 0xA4, 0xA4, 0x9C, 0x78], [0x7F, 0x08, 0x04, 0x04, 0x78], [0, 0x44, 0x7D, 0x40, 0], [0x20, 0x40, 0x40, 0x3D, 0],
    [0x7F, 0x10, 0x28, 0x44, 0], [0, 0x41, 0x7F, 0x40, 0], [0x7C, 0x04, 0x78, 0x04, 0x78], [0x7C, 0x08, 0x04, 0x04, 0x78], [0x38, 0x44, 0x44, 0x44, 0x38],
    [0xFC, 0x18, 0x24, 0x24, 0x18], [0x18, 0x24, 0x24, 0x18, 0xFC], [0x7C, 0x08, 0x04, 0x04, 0x08], [0x48, 0x54, 0x54, 0x54, 0x24], [0x04, 0x04, 0x3F, 0x44, 0x24],
    [0x3C, 0x40, 0x40, 0x20, 0x7C], [0x1C, 0x20, 0x40, 0x20, 0x1C], [0x3C, 0x40, 0x30, 0x40, 0x3C], [0x44, 0x28, 0x10, 0x28, 0x44], [0x4C, 0x90, 0x90, 0x90, 0x7C],
    [0x44, 0x64, 0x54, 0x4C, 0x44], [0, 0x08, 0x36, 0x41, 0], [0, 0, 0x77, 0, 0], [0, 0x41, 0x36, 0x08, 0], [0x02, 0x01, 0x02, 0x04, 0x02],
  ];
  // extra glyphs addressed by code
  T.FONT5_EXTRA = {
    '←': [0x08, 0x1C, 0x2A, 0x08, 0x08],      // backspace arrow
    '↵': [0x10, 0x38, 0x54, 0x10, 0x1F],      // enter
    '■': [0x00, 0x3C, 0x3C, 0x3C, 0x3C],      // stop square
    '▶': [0x00, 0x7F, 0x3E, 0x1C, 0x08],      // play triangle
  };
  // 3x5 mini font (rows top->bottom, 3 bits, MSB = left) for the inverted LCD tags
  T.FONT3 = {
    A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4],
    G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
    M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5],
    S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
    Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7], ' ': [0, 0, 0, 0, 0],
    0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1],
    5: [7, 4, 6, 1, 6], 6: [3, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 6],
  };
})(window.TNR);
