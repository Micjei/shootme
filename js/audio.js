// Hudba a zvukové efekty – všechno se syntetizuje přes WebAudio, žádné soubory
(function (FS) {
  const A = FS.Audio = { ctx: null, mv: .45, sv: .7, track: null, muted: false };
  let master, musicBus, sfxBus, noiseBuf, timer = null, step = 0, nextT = 0, melody = null, lastSfx = {};

  try { const s = JSON.parse(localStorage.getItem('prestrelka-audio') || '{}'); if (typeof s.mv === 'number') A.mv = s.mv; if (typeof s.sv === 'number') A.sv = s.sv; if (typeof s.pick === 'string') A.pick = s.pick; } catch (e) {}
  A.save = () => { try { localStorage.setItem('prestrelka-audio', JSON.stringify({ mv: A.mv, sv: A.sv, pick: A.pick || 'auto' })); } catch (e) {} };

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    A.ctx = new AC();
    master = A.ctx.createGain(); master.gain.value = 1; master.connect(A.ctx.destination);
    const comp = A.ctx.createDynamicsCompressor(); comp.connect(master);
    musicBus = A.ctx.createGain(); musicBus.gain.value = A.mv; musicBus.connect(comp);
    sfxBus = A.ctx.createGain(); sfxBus.gain.value = A.sv; sfxBus.connect(comp);
    noiseBuf = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (A.track) { const t = A.track; A.track = null; A.music(t); }
  };
  const unlock = () => A.init();
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

  A.setMusic = v => { A.mv = v; if (musicBus) musicBus.gain.value = A.muted ? 0 : v; A.save(); };
  A.setSfx = v => { A.sv = v; if (sfxBus) sfxBus.gain.value = A.muted ? 0 : v; A.save(); };
  A.toggleMute = () => { A.muted = !A.muted; if (musicBus) { musicBus.gain.value = A.muted ? 0 : A.mv; sfxBus.gain.value = A.muted ? 0 : A.sv; } return A.muted; };

  // ---------- stavební kameny ----------
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(t, f0, f1, dur, type, gain, dest, att) {
    const o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + (att || .005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02);
  }
  function noise(t, dur, gain, dest, filt, f0, f1, q) {
    const s = A.ctx.createBufferSource(); s.buffer = noiseBuf;
    const fl = A.ctx.createBiquadFilter(); fl.type = filt || 'lowpass'; fl.frequency.setValueAtTime(f0 || 3000, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q || 1;
    const g = A.ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }

  // ---------- zvukové efekty ----------
  const SFX = {
    pistol: (t, v) => { tone(t, 620, 160, .09, 'square', .22 * v, sfxBus); noise(t, .05, .25 * v, sfxBus, 'highpass', 2000); },
    smg: (t, v) => { tone(t, 760, 260, .05, 'square', .16 * v, sfxBus); noise(t, .04, .18 * v, sfxBus, 'highpass', 2500); },
    rifle: (t, v) => { tone(t, 420, 110, .08, 'sawtooth', .2 * v, sfxBus); noise(t, .07, .3 * v, sfxBus, 'bandpass', 1800, 600); },
    shot: (t, v) => { noise(t, .22, .55 * v, sfxBus, 'lowpass', 2400, 300); tone(t, 140, 50, .15, 'square', .25 * v, sfxBus); },
    sniper: (t, v) => { noise(t, .35, .6 * v, sfxBus, 'lowpass', 5000, 200); tone(t, 1100, 70, .3, 'sawtooth', .22 * v, sfxBus); },
    rocket: (t, v) => { noise(t, .45, .4 * v, sfxBus, 'bandpass', 300, 2500, 3); tone(t, 90, 200, .3, 'sawtooth', .12 * v, sfxBus); },
    throw: (t, v) => { tone(t, 280, 520, .12, 'sine', .25 * v, sfxBus); },
    boom: (t, v) => { noise(t, .9, .9 * v, sfxBus, 'lowpass', 1200, 60); tone(t, 90, 28, .6, 'sine', .7 * v, sfxBus); },
    jump: (t, v) => { tone(t, 280, 620, .09, 'square', .06 * v, sfxBus); },
    hit: (t, v) => { tone(t, 200, 90, .07, 'square', .2 * v, sfxBus); },
    hurt: (t, v) => { tone(t, 160, 70, .12, 'sawtooth', .25 * v, sfxBus); },
    pickup: (t, v) => { tone(t, 660, 0, .08, 'square', .14 * v, sfxBus); tone(t + .08, 990, 0, .12, 'square', .14 * v, sfxBus); },
    buy: (t, v) => { tone(t, 523, 0, .07, 'triangle', .3 * v, sfxBus); tone(t + .07, 784, 0, .14, 'triangle', .3 * v, sfxBus); },
    nope: (t, v) => { tone(t, 180, 0, .12, 'square', .15 * v, sfxBus); },
    die: (t, v) => { tone(t, 420, 55, .5, 'sawtooth', .22 * v, sfxBus); noise(t, .3, .3 * v, sfxBus, 'lowpass', 900, 100); },
    tick: (t, v) => { tone(t, 1200, 0, .04, 'square', .08 * v, sfxBus); },
    round: (t, v) => { [523, 659, 784, 1046].forEach((f, i) => tone(t + i * .11, f, 0, .2, 'square', .16 * v, sfxBus)); },
    win: (t, v) => { [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(t + i * .1, f, 0, .22, 'triangle', .3 * v, sfxBus)); },
    flame: (t, v) => { noise(t, .12, .18 * v, sfxBus, 'bandpass', 900, 500, 1.5); },
    coin: (t, v) => { tone(t, 988, 0, .06, 'square', .14 * v, sfxBus); tone(t + .06, 1319, 0, .14, 'square', .14 * v, sfxBus); },
    power: (t, v) => { [440, 554, 659, 880].forEach((f, i) => tone(t + i * .05, f, 0, .1, 'triangle', .25 * v, sfxBus)); },
    splash: (t, v) => { noise(t, .3, .35 * v, sfxBus, 'lowpass', 1400, 300); },
    swap: (t, v) => { tone(t, 900, 0, .03, 'square', .08 * v, sfxBus); tone(t + .05, 700, 0, .03, 'square', .08 * v, sfxBus); }
  };
  A.sfx = function (name, vol) {
    if (!A.ctx || !SFX[name]) return;
    const v = vol === undefined ? 1 : vol; if (v < .03) return;
    const t = A.ctx.currentTime;
    if (lastSfx[name] && t - lastSfx[name] < .025) return; lastSfx[name] = t;
    SFX[name](t + .005, v);
  };

  // ---------- hudba ----------
  const MIXO = [0, 2, 4, 5, 7, 9, 10], HARM = [0, 2, 3, 5, 7, 8, 11], HIRA = [0, 2, 3, 7, 8, 12, 14], PENT = [0, 2, 4, 7, 9, 12, 14];
  const MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], PHRYG = [0, 1, 4, 5, 7, 8, 10];
  const DR = {
    rock:  { k: 'x...x...x..xx...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    synth: { k: 'x.....x.x.......', s: '....x.......x..x', h: '..x...x...x...x.' },
    tribal:{ k: 'x..x..x...x..x..', s: '......x.......x.', h: 'x...x.x.x...x.x.' },
    light: { k: 'x.......x.......', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
    heavy: { k: 'x.x.x..xx.x.x..x', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    soft:  { k: 'x...............', s: '................', h: '....x.......x...' },
    disco: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
    dnb:   { k: 'x.........x.....', s: '....x..x....x...', h: 'x.xxx.xxx.xxx.xx' },
    shuffle:{ k: 'x..x..x..x..x...', s: '...x.....x...x..', h: 'x.xx.xx.xx.xx.x.' },
    march: { k: 'x...x...x...x...', s: '..x.x.x...x.xxxx', h: '................' },
    half:  { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' }
  };
  const TR = {
    menu:   { bpm: 92, root: 57, sc: MINOR, prog: [0, 5, 3, 4], dr: 'soft', lead: 'triangle', bass: 'triangle', dens: .35, arp: true },
    dusk:   { bpm: 132, root: 57, sc: MINOR, prog: [0, 5, 2, 6], dr: 'rock', lead: 'square', bass: 'triangle', dens: .55, arp: true },
    night:  { bpm: 120, root: 52, sc: DORIAN, prog: [0, 3, 6, 4], dr: 'synth', lead: 'sawtooth', bass: 'square', dens: .45, arp: true },
    desert: { bpm: 116, root: 50, sc: PHRYG, prog: [0, 1, 0, 6], dr: 'tribal', lead: 'square', bass: 'triangle', dens: .5, arp: false },
    ice:    { bpm: 140, root: 60, sc: MAJOR, prog: [5, 3, 0, 4], dr: 'light', lead: 'triangle', bass: 'triangle', dens: .5, arp: true },
    lava:   { bpm: 150, root: 45, sc: MINOR, prog: [0, 0, 5, 6], dr: 'heavy', lead: 'sawtooth', bass: 'square', dens: .6, arp: false },
    // další skladby, střídají se po kolech
    chase:  { bpm: 164, root: 52, sc: MINOR, prog: [0, 6, 5, 6], dr: 'dnb', lead: 'square', bass: 'sawtooth', dens: .55, arp: true },
    funk:   { bpm: 108, root: 55, sc: DORIAN, prog: [0, 3, 0, 4], dr: 'disco', lead: 'square', bass: 'square', dens: .5, arp: false },
    surf:   { bpm: 144, root: 52, sc: MIXO, prog: [0, 3, 4, 3], dr: 'rock', lead: 'triangle', bass: 'triangle', dens: .6, arp: true },
    space:  { bpm: 98, root: 50, sc: DORIAN, prog: [0, 5, 3, 6], dr: 'half', lead: 'sine', bass: 'triangle', dens: .35, arp: true },
    arcade: { bpm: 156, root: 60, sc: MAJOR, prog: [0, 4, 5, 3], dr: 'disco', lead: 'square', bass: 'square', dens: .65, arp: true },
    march:  { bpm: 112, root: 48, sc: HARM, prog: [0, 3, 4, 0], dr: 'march', lead: 'sawtooth', bass: 'triangle', dens: .45, arp: false },
    boss:   { bpm: 172, root: 40, sc: PHRYG, prog: [0, 1, 0, 6], dr: 'heavy', lead: 'sawtooth', bass: 'sawtooth', dens: .55, arp: true },
    swing:  { bpm: 126, root: 57, sc: MIXO, prog: [0, 3, 4, 0], dr: 'shuffle', lead: 'triangle', bass: 'square', dens: .5, arp: false },
    pirate: { bpm: 134, root: 50, sc: HARM, prog: [0, 3, 4, 4], dr: 'shuffle', lead: 'square', bass: 'triangle', dens: .55, arp: true },
    chill:  { bpm: 84, root: 60, sc: MAJOR, prog: [0, 5, 3, 4], dr: 'soft', lead: 'sine', bass: 'triangle', dens: .3, arp: true },
    lounge: { bpm: 96, root: 53, sc: DORIAN, prog: [0, 3, 6, 3], dr: 'half', lead: 'triangle', bass: 'triangle', dens: .3, arp: true },
    forest: { bpm: 118, root: 55, sc: PENT, prog: [0, 3, 4, 0], dr: 'light', lead: 'triangle', bass: 'triangle', dens: .5, arp: true },
    jungle: { bpm: 128, root: 50, sc: DORIAN, prog: [0, 6, 0, 3], dr: 'tribal', lead: 'square', bass: 'triangle', dens: .55, arp: false },
    sakura: { bpm: 92, root: 57, sc: HIRA, prog: [0, 3, 1, 4], dr: 'half', lead: 'sine', bass: 'triangle', dens: .4, arp: true },
    castle: { bpm: 120, root: 53, sc: MAJOR, prog: [0, 4, 5, 3], dr: 'march', lead: 'square', bass: 'triangle', dens: .55, arp: true },
    buy:    { bpm: 100, root: 57, sc: DORIAN, prog: [0, 3], dr: 'soft', lead: 'triangle', bass: 'triangle', dens: .25, arp: true }
  };
  function rng(seed) { let a = 0; for (const ch of seed) a = (a * 31 + ch.charCodeAt(0)) | 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const deg = (tr, d, oct) => tr.root + 12 * (oct + Math.floor(d / 7)) + tr.sc[((d % 7) + 7) % 7];
  function makeMelody(name, tr) {
    const r = rng(name), mel = [];
    for (let i = 0; i < 64; i++) {
      const strong = i % 4 === 0, chord = tr.prog[Math.floor(i / 16) % tr.prog.length];
      if (r() < (strong ? tr.dens + .3 : tr.dens * .5)) {
        const pick = r() < .7 ? [0, 2, 4][Math.floor(r() * 3)] : Math.floor(r() * 7);
        mel[i] = { d: chord + pick, len: 1 + Math.floor(r() * (strong ? 3 : 2)) };
      }
    }
    return mel;
  }
  function schedule(t) {
    const tr = TR[A.track]; if (!tr) return;
    const i = step % 64, bar = Math.floor(i / 16), s = i % 16, sd = 60 / tr.bpm / 4;
    const chord = tr.prog[bar % tr.prog.length], dr = DR[tr.dr];
    if (dr.k[s] === 'x') tone(t, 150, 40, .16, 'sine', .55, musicBus);
    if (dr.s[s] === 'x') { noise(t, .14, .3, musicBus, 'bandpass', 1800, 900, .8); tone(t, 220, 120, .06, 'triangle', .12, musicBus); }
    if (dr.h[s] === 'x') noise(t, .03, .08, musicBus, 'highpass', 7000);
    if (s % 2 === 0 && (tr.dr !== 'soft' || s % 4 === 0)) tone(t, mtof(deg(tr, chord, -1) + ((s % 8 === 4) ? 12 : 0)), 0, sd * 1.8, tr.bass, .2, musicBus, .01);
    if (tr.arp && s % 2 === 1) tone(t, mtof(deg(tr, chord + [0, 2, 4, 7][(s >> 1) % 4], 1)), 0, sd * .9, 'square', .035, musicBus);
    const m = melody[i];
    if (m) { const up = Math.floor(step / 64) % 2 ? 12 : 0; tone(t, mtof(deg(tr, m.d, 1) + up), 0, sd * m.len * .95, tr.lead, .07, musicBus, .01); }
    step++; nextT += sd;
  }
  A.music = function (name) {
    if (name === A.track) return;
    A.track = name;
    if (!A.ctx) return;
    melody = makeMelody(name, TR[name] || TR.menu); step = 0; nextT = A.ctx.currentTime + .08;
    if (!timer) timer = setInterval(() => { if (!A.ctx || !TR[A.track]) return; if (nextT < A.ctx.currentTime - .2) nextT = A.ctx.currentTime + .05; while (nextT < A.ctx.currentTime + .15) schedule(nextT); }, 25);
  };
  A.stopMusic = () => { A.track = null; };
  // každá mapa má svůj seznam skladeb, střídají se po kolech
  A.PLAYLISTS = {
    dusk: ['dusk', 'surf', 'chase'], night: ['night', 'funk', 'space'], desert: ['desert', 'march', 'swing'],
    ice: ['ice', 'arcade', 'chill'], lava: ['lava', 'boss', 'chase'], harbor: ['pirate', 'surf', 'funk'],
    forest: ['forest', 'surf', 'chill'], jungle: ['jungle', 'desert', 'chase'], sakura: ['sakura', 'space', 'lounge'], castle: ['castle', 'march', 'arcade'], menu: ['menu', 'lounge', 'chill']
  };
  A.TRACKS = Object.keys(TR).filter(n => n !== 'buy');
  A.NAMES = { menu: 'Lobby', lounge: 'Salonek', chill: 'Pohoda', dusk: 'Soumrak', surf: 'Surf', chase: 'Honička', night: 'Noční město', funk: 'Funk',
    space: 'Vesmír', desert: 'Poušť', march: 'Pochod', swing: 'Swing', ice: 'Ledovec', arcade: 'Automat', lava: 'Sopka', boss: 'Boss', pirate: 'Piráti', forest: 'Les', jungle: 'Džungle', sakura: 'Sakura', castle: 'Hrad' };
  // A.pick: 'auto' = podle mapy (střídá se po kolech), 'random' = náhodně každé kolo, jinak pořád jedna skladba
  A.pick = A.pick || 'auto';
  A.trackFor = (list, r) => {
    if (list !== 'menu' && A.pick !== 'auto') {
      if (A.pick === 'random') { const l = A.TRACKS.filter(n => n !== A.track); return l[Math.floor(Math.random() * l.length)]; }
      if (TR[A.pick]) return A.pick;
    }
    const l = A.PLAYLISTS[list] || [list]; return l[((r || 1) - 1) % l.length];
  };
  A.setPick = v => { A.pick = v; A.save(); };
})(window.FS);
