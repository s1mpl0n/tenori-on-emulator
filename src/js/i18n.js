/* TENORI-ON Web Emulator – interface language (English / German).
 * Covers the side panel, tooltips and messages. The device itself (LCD, menus) stays in
 * English, as on the original. Markup carries the English text and these attributes:
 *   data-i18n="key"        -> textContent      data-i18n-html="key"  -> innerHTML
 *   data-i18n-title="key"  -> title            data-i18n-aria="key"  -> aria-label
 * The language is taken from localStorage ('tnr.lang'), otherwise from the browser. */
'use strict';
(function (T) {
  const STR = {
    en: {
      'doc.title': 'TENORI-ON Web Emulator',
      'doc.desc': 'Unofficial browser emulator of the TENORI-ON: 16×16 LED matrix, 16 layers, six performance modes, 16 blocks, LCD menus, song recording, Interior clock.',
      'lang.label': 'Language',

      'tip.clear': 'CLEAR – tap: clear the layer, hold 1 s: clear everything (Delete / Backspace)',
      'tip.L1': 'L1 – Instrument (key 1)',
      'tip.L2': 'L2 – Sound Length (key 2)',
      'tip.L3': 'L3 – Octave (key 3)',
      'tip.L4': 'L4 – Loop Point / Rotation (key 4)',
      'tip.L5': 'L5 – Loop Speed (key 5)',
      'tip.R1': 'R1 – Layer (key 6)',
      'tip.R2': 'R2 – Tempo (key 7)',
      'tip.R3': 'R3 – Transpose (key 8)',
      'tip.R4': 'R4 – Volume (key 9)',
      'tip.R5': 'R5 – Block, copy (key 0)',
      'tip.jog': 'Jog dial – mouse wheel, drag or arrow keys',
      'tip.ok': 'OK (Enter / Space)',
      'tip.cancel': 'CANCEL (Esc)',
      'aria.matrix': 'LED matrix 16×16',
      'hint': 'Tap to power on',

      'panel.name': 'Web Emulator',
      'panel.sub': '16 × 16 LED matrix · 16 layers · 6 modes · 16 blocks',
      'sec.device': 'Device',
      'power.on': 'Power on',
      'power.off': 'Power off',
      'vol': 'Volume',
      'body': 'Body:',
      'body.o': 'TNR-O (magnesium)',
      'body.w': 'TNR-W (white)',
      'pika': '<b>Pika Blue firmware extensions</b><br><small>extra scales (HarmMinor, MelMinor, Bebop, Blues6/9, WholeTone), loop speeds ¼ … 16 and new animation shapes</small>',
      'sticky': '<b>Latch function buttons</b><br><small>for mouse use: a click holds an L/R button down until the next click (or use Shift-click / right-click)</small>',
      'sec.demo': 'Demo',
      'demo.blocks': 'Load demo blocks',
      'demo.song': 'Play demo song',
      'demo.interior': 'Interior / clock',
      'sec.voices': 'User voices (01/16 – 03/16)',
      'voices.load': 'Load sample …',
      'voices.note': '<b>.TNW</b> files (User Voice Manager / Pika Blue format) are decoded into 16 individual samples. A single audio file is played chromatically (root note C3, max. 0.97 s as on the original). Then pick voice 01/16–03/16 with <b>L1</b>; the <i>Chromatic</i> scale works best for sample sets.',
      'sec.sd': 'Virtual SD card',
      'sd.refresh': 'Refresh',
      'sd.import': 'Import file …',
      'sd.export': 'JSON',
      'sd.export.tip': 'Download as a JSON file (can be imported again)',
      'sd.wav.tip': 'Render as an audio file (WAV, 44.1 kHz, 16 bit, stereo – lossless)',
      'sd.mp3.tip': 'Render as an MP3 file (192 kbit/s, stereo – small, for sharing)',
      'sd.empty': 'empty',
      'sd.note': 'Save, load, rename and delete work as on the original via <i>Main menu → 5 File menu</i>. Here the files can be exported and imported as <b>JSON</b>; songs can also be saved as <b>WAV</b> or <b>MP3</b> audio files.',
      'midi.enable': 'Enable Web MIDI',
      'midi.note': 'Layers 1–16 = MIDI channels 1–16. MIDI clock slave via <i>Preference menu → Synchronize → SLAVE</i>.',
      'sec.help': 'Controls',
      'help.matrix': 'LED matrix',
      'help.matrix.v': 'Click / tap, hold, drag (multi-touch supported)',
      'help.fn.v': 'Hold keys <kbd>1</kbd>–<kbd>5</kbd> / <kbd>6</kbd>–<kbd>0</kbd> while pressing LEDs',
      'help.clear.v': '<kbd>Del</kbd> / <kbd>⌫</kbd> (hold 1 s = all blocks)',
      'help.okc.v': '<kbd>Enter</kbd> or <kbd>Space</kbd> / <kbd>Esc</kbd>',
      'help.jog': 'Jog dial',
      'help.jog.v': 'Mouse wheel over dial/LCD, drag, <kbd>↑</kbd><kbd>↓</kbd>',
      'help.menu': 'Main menu',
      'help.menu.v': 'Turn the jog dial, then OK',
      'help.fnbuttons': 'Function buttons',
      'help.L1': 'Instrument (256 voices: row = group, column = voice)',
      'help.L2': 'Sound Length (50 ms … 9.99 s)',
      'help.L3': 'Octave (−5 … +5)',
      'help.L4': 'Score: loop start (upper half) / end (lower half) · Random: rotation by a circular gesture',
      'help.L5': 'Loop Speed',
      'help.R1': 'Select layer (bottom row = layer 1)',
      'help.R2': 'Tempo · R3 Transpose · R4 volume per layer',
      'help.R5': 'Select block; press the current column again: bright = copy layer, brighter = copy block',
      'help.modes': 'The six modes',
      'help.l1-7': 'Layers 1–7',
      'help.l8-11': 'Layers 8–11',
      'help.l12-13': 'Layers 12–13',
      'help.l14': 'Layer 14',
      'help.l15': 'Layer 15',
      'help.l16': 'Layer 16',
      'help.score': '<b>Score</b> – running-light sequencer, holding sets/removes notes',
      'help.random': '<b>Random</b> – the light jumps between the points you set',
      'help.draw': '<b>Draw</b> – finger movements are recorded as a loop',
      'help.bounce': '<b>Bounce</b> – lights fall and sound when they hit the bottom',
      'help.push': '<b>Push</b> – holding (&gt; 1 s) keeps notes sounding',
      'help.solo': '<b>Solo</b> – height of the key = repeat rate',
      'footer': '<b>Unofficial fan project</b> for learning and archival purposes, not affiliated with Yamaha. TENORI-ON is a trademark of Yamaha Corporation. All sounds are synthesised in the browser; no original samples are included. Pika Blue extensions follow the public descriptions on pika.blue. MP3 export: <a href="https://github.com/zhuker/lamejs">lamejs</a>, a JavaScript port of <a href="https://lame.sourceforge.io/">LAME</a> (LGPL-3.0).',

      'toast.pikaOn': 'Pika Blue extensions enabled',
      'toast.pikaOff': 'Original firmware feature set',
      'toast.demoBlocks': 'Demo blocks 1–4 loaded – switch blocks with R5',
      'toast.demoSong': 'Demo song playing – OK stops playback',
      'toast.interior': 'Interior mode: any button ends it',
      'toast.voiceLoaded': '“{name}” loaded into User{n} ({n2}/16)',
      'toast.imported': 'Imported: {name}',
      'toast.midiOn': 'Web MIDI enabled',
      'toast.audioStart': 'Rendering “{name}” as {fmt} …',
      'toast.audioDone': 'Saved: {name} ({len})',
      'toast.audioBusy': 'An audio export is already running',
      'toast.error': 'Error: {msg}',
      'err.noSamples': 'No samples found in the TNW file',
      'err.notSong': 'Not a song file',
      'err.audioTooLong': 'Song too long for the audio export (max. {min} minutes)',
      'err.audioUnsupported': 'This browser cannot render audio offline',
      'err.mp3Load': 'The MP3 encoder could not be loaded',
      'midi.insecure': 'Web MIDI requires HTTPS (or localhost) – see the README, section “HTTPS and Web MIDI”.',
      'midi.unsupported': 'This browser does not support Web MIDI.',
    },
    de: {
      'doc.title': 'TENORI-ON Web-Emulator',
      'doc.desc': 'Inoffizieller Browser-Emulator des TENORI-ON: 16×16 LED-Matrix, 16 Layer, 6 Modi, 16 Blöcke, LCD-Menüs, Song-Recording, Interior-Uhr.',
      'lang.label': 'Sprache',

      'tip.clear': 'CLEAR – kurz: Layer löschen, 1 s halten: alles löschen (Entf / Rücktaste)',
      'tip.L1': 'L1 – Instrument (Taste 1)',
      'tip.L2': 'L2 – Sound Length (Taste 2)',
      'tip.L3': 'L3 – Octave (Taste 3)',
      'tip.L4': 'L4 – Loop Point / Rotation (Taste 4)',
      'tip.L5': 'L5 – Loop Speed (Taste 5)',
      'tip.R1': 'R1 – Layer (Taste 6)',
      'tip.R2': 'R2 – Tempo (Taste 7)',
      'tip.R3': 'R3 – Transpose (Taste 8)',
      'tip.R4': 'R4 – Volume (Taste 9)',
      'tip.R5': 'R5 – Block, Kopieren (Taste 0)',
      'tip.jog': 'Jog-Dial – Mausrad, ziehen oder Pfeiltasten',
      'tip.ok': 'OK (Enter / Leertaste)',
      'tip.cancel': 'CANCEL (Esc)',
      'aria.matrix': 'LED-Matrix 16×16',
      'hint': 'Zum Einschalten antippen',

      'panel.name': 'Web-Emulator',
      'panel.sub': '16 × 16 LED-Matrix · 16 Layer · 6 Modi · 16 Blöcke',
      'sec.device': 'Gerät',
      'power.on': 'Einschalten',
      'power.off': 'Ausschalten',
      'vol': 'Lautstärke',
      'body': 'Gehäuse:',
      'body.o': 'TNR-O (Magnesium)',
      'body.w': 'TNR-W (Weiß)',
      'pika': '<b>Pika-Blue-Firmware-Erweiterungen</b><br><small>zusätzliche Skalen (HarmMinor, MelMinor, Bebop, Blues6/9, WholeTone), Loop-Speeds ¼ … 16 und neue Animationsformen</small>',
      'sticky': '<b>Funktionstasten einrasten</b><br><small>für Maus-Bedienung: Klick hält L/R-Taste gedrückt bis zum nächsten Klick (alternativ Shift-/Rechtsklick)</small>',
      'sec.demo': 'Demo',
      'demo.blocks': 'Demo-Blöcke laden',
      'demo.song': 'Demo-Song abspielen',
      'demo.interior': 'Interior / Uhr',
      'sec.voices': 'User-Voices (01/16 – 03/16)',
      'voices.load': 'Sample laden …',
      'voices.note': '<b>.TNW</b>-Dateien (User Voice Manager / Pika-Blue-Format) werden in 16 Einzel-Samples dekodiert. Eine einzelne Audiodatei wird chromatisch gespielt (Grundton C3, max. 0,97 s wie am Original). Danach per <b>L1</b> Voice 01/16–03/16 wählen; für Sample-Sets eignet sich die Skala <i>Chromatic</i> am besten.',
      'sec.sd': 'Virtuelle SD-Karte',
      'sd.refresh': 'Aktualisieren',
      'sd.import': 'Datei importieren …',
      'sd.export': 'JSON',
      'sd.export.tip': 'Als JSON-Datei herunterladen (lässt sich wieder importieren)',
      'sd.wav.tip': 'Als Audiodatei rendern (WAV, 44,1 kHz, 16 Bit, Stereo – verlustfrei)',
      'sd.mp3.tip': 'Als MP3-Datei rendern (192 kbit/s, Stereo – klein, zum Teilen)',
      'sd.empty': 'leer',
      'sd.note': 'Speichern, Laden, Umbenennen und Löschen laufen wie am Original über <i>Main menu → 5 File menu</i>. Hier lassen sich die Dateien als <b>JSON</b> exportieren und importieren; Songs zusätzlich als <b>WAV</b>- oder <b>MP3</b>-Audiodatei speichern.',
      'midi.enable': 'Web-MIDI aktivieren',
      'midi.note': 'Layer 1–16 = MIDI-Kanal 1–16. MIDI-Clock-Slave über <i>Preference menu → Synchronize → SLAVE</i>.',
      'sec.help': 'Bedienung',
      'help.matrix': 'LED-Matrix',
      'help.matrix.v': 'Klicken / Tippen, halten, ziehen (Multitouch unterstützt)',
      'help.fn.v': 'Tasten <kbd>1</kbd>–<kbd>5</kbd> / <kbd>6</kbd>–<kbd>0</kbd> gedrückt halten, dabei LEDs drücken',
      'help.clear.v': '<kbd>Entf</kbd> / <kbd>⌫</kbd> (1 s halten = alle Blöcke)',
      'help.okc.v': '<kbd>Enter</kbd> oder <kbd>Leertaste</kbd> / <kbd>Esc</kbd>',
      'help.jog': 'Jog-Dial',
      'help.jog.v': 'Mausrad über Dial/LCD, ziehen, <kbd>↑</kbd><kbd>↓</kbd>',
      'help.menu': 'Hauptmenü',
      'help.menu.v': 'Jog-Dial drehen, dann OK',
      'help.fnbuttons': 'Funktionstasten',
      'help.L1': 'Instrument (256 Voices: Zeile = Gruppe, Spalte = Voice)',
      'help.L2': 'Sound Length (50 ms … 9,99 s)',
      'help.L3': 'Octave (−5 … +5)',
      'help.L4': 'Score: Loop-Start (obere Hälfte) / -Ende (untere) · Random: Rotation durch Kreisbewegung',
      'help.L5': 'Loop Speed',
      'help.R1': 'Layer wählen (unterste Zeile = Layer 1)',
      'help.R2': 'Tempo · R3 Transpose · R4 Lautstärke je Layer',
      'help.R5': 'Block wählen; aktuelle Spalte erneut drücken: hell = Layer kopieren, heller = Block kopieren',
      'help.modes': 'Die sechs Modi',
      'help.l1-7': 'Layer 1–7',
      'help.l8-11': 'Layer 8–11',
      'help.l12-13': 'Layer 12–13',
      'help.l14': 'Layer 14',
      'help.l15': 'Layer 15',
      'help.l16': 'Layer 16',
      'help.score': '<b>Score</b> – Lauflicht-Sequencer, Halten setzt/entfernt Noten',
      'help.random': '<b>Random</b> – Licht springt zwischen gesetzten Punkten',
      'help.draw': '<b>Draw</b> – Fingerbewegungen werden als Loop aufgezeichnet',
      'help.bounce': '<b>Bounce</b> – Lichter fallen und klingen am Boden',
      'help.push': '<b>Push</b> – Halten (&gt; 1 s) lässt Töne weiterklingen',
      'help.solo': '<b>Solo</b> – Höhe der Taste = Wiederholrate',
      'footer': '<b>Inoffizielles Fan-Projekt</b> zu Lern- und Archivzwecken, nicht mit Yamaha verbunden. TENORI-ON ist eine Marke der Yamaha Corporation. Alle Klänge werden im Browser synthetisch nachempfunden; es sind keine Original-Samples enthalten. Pika-Blue-Erweiterungen nach den öffentlichen Beschreibungen auf pika.blue. MP3-Export: <a href="https://github.com/zhuker/lamejs">lamejs</a>, eine JavaScript-Portierung von <a href="https://lame.sourceforge.io/">LAME</a> (LGPL-3.0).',

      'toast.pikaOn': 'Pika-Blue-Erweiterungen aktiv',
      'toast.pikaOff': 'Original-Firmware-Umfang',
      'toast.demoBlocks': 'Demo-Blöcke 1–4 geladen – Blockwechsel mit R5',
      'toast.demoSong': 'Demo-Song läuft – OK stoppt die Wiedergabe',
      'toast.interior': 'Interior-Modus: beliebige Taste beendet ihn',
      'toast.voiceLoaded': '„{name}“ in User{n} ({n2}/16) geladen',
      'toast.imported': 'Importiert: {name}',
      'toast.midiOn': 'Web-MIDI aktiv',
      'toast.audioStart': '„{name}“ wird als {fmt} gerendert …',
      'toast.audioDone': 'Gespeichert: {name} ({len})',
      'toast.audioBusy': 'Ein Audio-Export läuft bereits',
      'toast.error': 'Fehler: {msg}',
      'err.noSamples': 'Keine Samples in der TNW-Datei gefunden',
      'err.notSong': 'Keine Song-Datei',
      'err.audioTooLong': 'Song zu lang für den Audio-Export (max. {min} Minuten)',
      'err.audioUnsupported': 'Dieser Browser kann Audio nicht offline rendern',
      'err.mp3Load': 'Der MP3-Encoder konnte nicht geladen werden',
      'midi.insecure': 'Web-MIDI braucht HTTPS (oder localhost) – siehe README, Abschnitt „HTTPS und Web-MIDI“.',
      'midi.unsupported': 'Dieser Browser unterstützt kein Web-MIDI.',
    },
  };

  const KEY = 'tnr.lang';
  const listeners = [];
  let lang = 'en';

  function detect() {
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (STR[v]) return v; } catch (e) { /* no storage */ }
    const nav = (typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || 'en';
    return /^de\b/i.test(nav) ? 'de' : 'en';
  }

  /** Translate a key; {name} placeholders are filled from vars. Falls back to English, then to the key. */
  function t(key, vars) {
    let s = STR[lang][key];
    if (s === undefined) s = STR.en[key];
    if (s === undefined) s = key;
    return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
  }

  function apply(root) {
    const r = root || document;
    document.documentElement.lang = lang;
    document.title = t('doc.title');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = t('doc.desc');
    r.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    r.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    r.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    r.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  }

  function set(l) {
    if (!STR[l]) return;
    lang = l;
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) { /* no storage */ }
    apply();
    listeners.forEach((f) => f(l));
  }

  lang = detect();
  T.i18n = {
    t, apply, set,
    get lang() { return lang; },
    langs: Object.keys(STR),
    onChange(f) { listeners.push(f); },
    _strings: STR, // for tests
  };
})(window.TNR);
