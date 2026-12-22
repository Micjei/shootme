// Přátelská přestřelka – hlavní herní logika: lobby, kola, boj, síť
(function (FS) {
  const T = FS.T, STEP = FS.STEP, GUNS = FS.GUNS, I = FS.Input, AU = FS.Audio, E = FS.ECON;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), c = cv.getContext('2d'), stage = $('stage');
  const now = () => performance.now();
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const safeCol = v => FS.COLORS.includes(v) ? v : '#bbbbbb';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const BOTNAMES = ['Rambo', 'Kulka', 'Pepa', 'Šrapnel', 'Bota', 'Ťuťu', 'Bum', 'Zoufalec'];
  const LEVELS = [['easy', 'Lehký'], ['normal', 'Střední'], ['hard', 'Těžký']];
  // err = rozptyl míření, fire = ochota střílet, react = jak dlouho musí cíl vidět, než vystřelí, dmg = síla jeho střel
  const BOTSKILL = {
    easy:   { err: 1.6, fire: .035, think: 1, range: .45, react: 1.3, nade: 0, dmg: .4, idle: .45, buy: 'cheap' },
    normal: { err: .4, fire: .3, think: .35, range: .9, react: .45, nade: .006, dmg: 1, idle: .3, buy: 'mid' },
    hard:   { err: .12, fire: .8, think: .2, range: 1.2, react: .15, nade: .01, dmg: 1, idle: .3, buy: 'best' }
  };
  const BUY = 15, READY_MAX = 40, ROUND_TIME = 150, MAX_PLAYERS = 4;
  const HW = 960;
  let W = 960, H = 528, HK = 1, HH = 528;
  const TOPH = 30, BOTH = 44; let OFF = 30; // horní a spodní pruh mimo mapu (v jednotkách HUD)
  let quitOpen = false, menuVisits = 1;

  // ---------- stav ----------
  let lv = null, tilesCv = null, bgCv = null, waterCv = null, mapHash = '';
  let mode = 'lobby', online = false, net = null, roomCode = '', waitingMap = false;
  let match = null, seenR = -1, seenPh = null;
  let locals = [], me = null;
  const remotes = new Map(), peerSeq = new Map();
  let bullets = [], parts = [], feed = [], pops = [], evq = [], seq = 0, shake = 0, lastMd = 0;
  let items = [], itemSeq = 0, itemTimer = 0, drops = [], dropSeq = 0;
  const hiddenItems = new Map();
  const mouse = { x: 480, y: 264, down: false };
  let kbAim = false, testMap = null, lobbyReady2 = false;
  let lobbyReady = false, openId = null, lobbyPeers = [], hostL = null;

  // nastavení hráče a zápasu (pamatuje si je prohlížeč)
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('prestrelka2') || '{}') || {}; } catch (e) {}
  const meCfg = Object.assign({ id: uid(), name: 'Hráč' + Math.floor(Math.random() * 90 + 10), col: FS.COLORS[6], look: 'vojak' }, saved.me || {});
  meCfg.col = safeCol(meCfg.col); meCfg.look = FS.safeLook(meCfg.look);
  const cfg = Object.assign({ map: 'tovarna', rot: false, wins: 5, bots: [
    { id: 'b1', name: 'Rambo', col: '#5ad65a', look: 'ninja', lv: 'hard' },
    { id: 'b2', name: 'Kulka', col: '#ffd23f', look: 'robot', lv: 'normal' },
    { id: 'b3', name: 'Pepa', col: '#ff7ac8', look: 'pirat', lv: 'easy' }] }, saved.cfg || {});
  function save() { try { localStorage.setItem('prestrelka2', JSON.stringify({ me: meCfg, cfg, code: $('code').value })); } catch (e) {} }

  function hashMap(m) { let h = 0; const s = m.id + m.theme + m.w + 'x' + m.h + m.tiles.join('|'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function allMaps() { const all = FS.mapStore.all(); if (testMap) all.unshift(Object.assign(FS.normalizeMap(testMap), { id: '__test', name: 'Test: ' + FS.normalizeMap(testMap).name })); return all; }
  function findMap(id) { return allMaps().find(m => m.id === id) || allMaps()[0]; }
  function loadMap(m) {
    m = FS.normalizeMap(m);
    lv = new FS.Level(m); lv.mapObj = m;
    W = lv.pw; H = lv.ph; HK = W / HW; OFF = Math.round(TOPH * HK);
    cv.width = W; cv.height = H + OFF + Math.round(BOTH * HK); HH = cv.height / HK;
    stage.style.setProperty('--ar', (cv.width / cv.height).toFixed(4));
    tilesCv = lv.renderTiles(document); waterCv = lv.renderWater(document); bgCv = FS.renderBackground(document, lv.theme, W, H);
    mapHash = hashMap(m); bullets = []; items = []; drops = []; hiddenItems.clear();
    if (mode === 'play') AU.music(AU.trackFor(lv.theme.music, match ? match.r : 1));
  }

  function mkPlayer(o) {
    return Object.assign({ id: uid(), name: 'Hráč', col: '#ff5a3c', look: 'vojak', x: 0, y: 0, vx: 0, vy: 0, w: 14, h: 24, onG: false, aim: 0, hp: 100, armor: 0, alive: false, inv: 0,
      slot: 'sec', prim: null, primAmmo: 0, sec: 'pistol', secAmmo: Infinity, bought: null, secBought: null, armorMax: 0, nadeBuy: 0, nades: 0, boots: false,
      buffs: { speed: 0, dmg: 0 }, cool: 0, k: 0, d: 0, r: 0, drop: 0, flash: 0, mf: 0, wet: false, rdy: '',
      auth: true, bot: false, lv: 'normal', money: E.start, face: 1, elev: 0, th: 0, dir: 0, err: 0, lastBy: null, lastHitT: 0, paid: 0 }, o);
  }
  const gunOf = p => p.slot === 'prim' && p.prim ? p.prim : p.sec;
  const fighting = () => !!match && match.ph === 'fight';
  const frozen = () => !match || match.ph === 'ready' || match.ph === 'buy';
  const allPlayers = () => locals.concat([...remotes.values()]);
  const inRound = p => !!match && p.r === match.r;
  const phaseKey = () => match ? match.r + ':' + match.ph : '';
  const isReady = p => p.bot || p.rdy === phaseKey();
  function byId(id) { for (const p of locals) if (p.id === id) return p; for (const p of remotes.values()) if (p.id === id) return p; return null; }
  function vol(x, y) { if (!me || !me.alive) return .7; return clamp(1.1 - Math.hypot(x - me.x, y - me.y) / 900, .15, 1); }

  // 4 startovní místa co nejdál od sebe (vybere se jednou pro mapu)
  function spawnSet() {
    if (lv.spawn4) return lv.spawn4;
    const sp = lv.spawns;
    if (sp.length <= 4) return (lv.spawn4 = sp.slice());
    let best = null, bestD = -1, bestSum = -1;
    const n = sp.length, d = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c2 = b + 1; c2 < n; c2++) for (let e = c2 + 1; e < n; e++) {
      const q = [sp[a], sp[b], sp[c2], sp[e]];
      let mn = Infinity, sum = 0;
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const v = d(q[i], q[j]); mn = Math.min(mn, v); sum += v; }
      if (mn > bestD + 1 || (Math.abs(mn - bestD) <= 1 && sum > bestSum)) { best = q; bestD = mn; bestSum = sum; }
    }
    return (lv.spawn4 = best);
  }
  function respawn(p) {
    const set = spawnSet(), ids = allPlayers().map(o => o.id).sort();
    let s;
    if (!fighting() && match) {
      // každý hráč má v kole své místo; s každým kolem se místa posunou
      const i = Math.max(0, ids.indexOf(p.id));
      s = set[(i + match.r) % set.length];
    } else {
      const others = allPlayers().filter(o => o !== p && o.alive);
      const sc = set.map(q => ({ q, d: others.length ? Math.min(...others.map(o => Math.hypot(o.x - q.x, o.y - q.y))) : Math.random() }));
      sc.sort((a, b) => b.d - a.d); s = sc[0].q;
    }
    const sec = p.secBought || 'pistol';
    Object.assign(p, { x: s.x, y: s.y, vx: 0, vy: 0, hp: 100, armor: p.armorMax, alive: true, inv: 0,
      prim: p.bought, primAmmo: p.bought ? GUNS[p.bought].ammo : 0, sec, secAmmo: GUNS[sec].ammo, slot: p.bought ? 'prim' : 'sec',
      nades: p.nadeBuy, cool: .25, lastBy: null, buffs: { speed: 0, dmg: 0 }, face: s.x < lv.pw / 2 ? 1 : -1 });
    p.aim = p.face > 0 ? 0 : Math.PI; p.elev = 0;
  }

  // ---------- boj ----------
  function spawnShot(o, x, y, angs, g, m) {
    const d = GUNS[g];
    for (const a of angs) {
      const b = { x, y, vx: Math.cos(a) * d.spd, vy: Math.sin(a) * d.spd, o, g, m: m || 1, life: d.life || 1.8 };
      if (d.arc) { b.w = 6; b.h = 6; b.y += 3; b.fuse = d.fuse; if (g === 'nade') b.vy -= 120; }
      if (d.pierce) b.hit = new Set();
      bullets.push(b);
    }
  }
  const inBox = (p, x, y) => x > p.x - p.w / 2 - 2 && x < p.x + p.w / 2 + 2 && y > p.y - p.h - 2 && y < p.y + 2;
  function burst(x, y, col, n, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = Math.random() * sp; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * .3, life: .4 + Math.random() * .5, col, s: 2 + Math.random() * 2.5 }); } }
  function addFeed(k, v, self) { feed.unshift({ t: 4.5, txt: self ? v + ' se odpravil' : k + ' ✕ ' + v }); feed.length = Math.min(feed.length, 4); }
  function dmg(p, a, by) {
    if (!p.auth || !p.alive || p.inv > 0 || !fighting()) return;
    if (p.armor > 0) { const ab = Math.min(p.armor, a * .5); p.armor -= ab; a -= ab; }
    p.hp -= a; p.flash = .12;
    if (by !== p.id) { p.lastBy = by; p.lastHitT = now(); }
    if (p === me) AU.sfx('hurt', .8);
    if (p.hp <= 0) die(p, by);
  }
  function spawnDrop(id, x, y, v) {
    if (drops.some(d => d.id === id)) return;
    drops.push({ id, x, y: y - 12, vx: (Math.random() - .5) * 160, vy: -280, w: 12, h: 12, v, life: E.dropLife });
  }
  function die(p, by) {
    p.alive = false; p.hp = 0;
    if (fighting()) p.d++;
    burst(p.x, p.y - 12, p.col, 26, 320); burst(p.x, p.y - 12, '#b3122e', 18, 260);
    AU.sfx('die', vol(p.x, p.y) * .8);
    const k = byId(by), self = by === p.id; addFeed(k ? k.name : '?', p.name, self);
    let di = null;
    if (!self && fighting()) { if (k && k.auth) k.k++; di = p.id + '.' + (++dropSeq); spawnDrop(di, p.x, p.y, E.drop); }
    if (online) emitEv({ t: 'k', by: String(by), v: p.id, di });
  }
  function explode(x, y, o, boom, m) {
    burst(x, y, '#ffb347', 34, 420); burst(x, y, '#ff5a3c', 20, 300); burst(x, y, '#5a5060', 14, 200);
    parts.push({ x, y, vx: 0, vy: 0, life: .25, ring: boom.r });
    shake = Math.max(shake, 9 * vol(x, y)); AU.sfx('boom', vol(x, y));
    for (const p of locals) {
      if (!p.alive) continue;
      const dx = p.x - x, dy = (p.y - 12) - y, d = Math.hypot(dx, dy) || 1;
      if (d < boom.r) { const f = 1 - d / boom.r; p.vx += dx / d * 420 * f; p.vy -= 380 * f; dmg(p, Math.round(boom.dmg * (m || 1) * (.35 + .65 * f)), o); }
    }
  }
  function updateBullets(dt) {
    const pl = allPlayers();
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i], d = GUNS[b.g]; let dead = false;
      if (d.arc) {
        lv.move(b, dt);
        if (b.hitX) b.vx = -b.impX * .5;
        if (b.landed) { if (b.imp > 150) b.vy = -b.imp * .45; b.vx *= .7; }
        b.fuse -= dt;
        let boomNow = b.fuse <= 0;
        if (b.g === 'glaunch') for (const p of pl) if (p.alive && p.id !== b.o && inBox(p, b.x, b.y - 3)) boomNow = true;
        if (boomNow) { explode(b.x, b.y - 3, b.o, d.boom, b.m); dead = true; }
      } else {
        const sub = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9));
        for (let s = 0; s < sub && !dead; s++) {
          b.x += b.vx * dt / sub; b.y += b.vy * dt / sub;
          if (lv.solidAt(b.x, b.y)) { dead = true; if (d.boom) explode(b.x - b.vx * dt / sub, b.y - b.vy * dt / sub, b.o, d.boom, b.m); else if (!d.flame) burst(b.x, b.y, '#c9c2b5', 4, 120); break; }
          for (const p of pl) {
            if (!p.alive || p.id === b.o || !inBox(p, b.x, b.y) || (b.hit && b.hit.has(p.id))) continue;
            if (d.boom) { explode(b.x, b.y, b.o, d.boom, b.m); dead = true; break; }
            dmg(p, d.dmg * b.m, b.o); burst(b.x, b.y, d.flame ? '#ff9b3d' : '#d01a3a', d.flame ? 2 : 6, 160);
            if (me && b.o === me.id && !d.flame) AU.sfx('hit', .7);
            if (b.hit) b.hit.add(p.id); else { dead = true; break; }
          }
        }
        if (d.flame && lv.inWater(b.x, b.y)) dead = true;
        b.life -= dt; if (b.life <= 0) dead = true;
      }
      if (dead) bullets.splice(i, 1);
    }
  }
  function shotEvent(p, x, y, angs, g, m) {
    if (!online) return;
    const ev = { t: 's', x: Math.round(x), y: Math.round(y), a: angs, g };
    if (m !== 1) ev.m = +m.toFixed(2);
    if (p !== me) ev.o = p.id;
    emitEv(ev);
  }
  function fire(p) {
    const g = gunOf(p), d = GUNS[g]; p.cool = d.rate;
    const m = (p.buffs.dmg > 0 ? 2 : 1) * (p.bot ? (BOTSKILL[p.lv] || BOTSKILL.normal).dmg : 1);
    const angs = []; for (let i = 0; i < d.pel; i++) angs.push(+(p.aim + (Math.random() - .5) * 2 * d.spr).toFixed(3));
    const mx = p.x + Math.cos(p.aim) * d.len, my = p.y - 14 + Math.sin(p.aim) * d.len;
    spawnShot(p.id, mx, my, angs, g, m); p.mf = .06; AU.sfx(d.snd, vol(p.x, p.y) * (p === me ? 1 : .8));
    if (d.kick) { p.vx -= Math.cos(p.aim) * d.kick; if (!p.onG) p.vy -= Math.sin(p.aim) * d.kick * .6; }
    if (p.slot === 'prim' && p.prim === g) { p.primAmmo--; if (p.primAmmo <= 0) { p.prim = null; p.slot = 'sec'; } }
    else if (g !== 'pistol') { p.secAmmo--; if (p.secAmmo <= 0) { p.sec = 'pistol'; p.secAmmo = Infinity; } }
    shotEvent(p, mx, my, angs, g, m);
  }
  function throwNade(p) {
    if (p.nades <= 0 || !fighting() || p.cool > 0) return;
    p.nades--; p.cool = .35;
    const mx = p.x + Math.cos(p.aim) * 8, my = p.y - 16 + Math.sin(p.aim) * 8, a = +p.aim.toFixed(3), m = p.buffs.dmg > 0 ? 2 : 1;
    spawnShot(p.id, mx, my, [a], 'nade', m); AU.sfx('throw', vol(p.x, p.y));
    shotEvent(p, mx, my, [a], 'nade', m);
  }

  // ---------- bedny, lékárničky a peníze ----------
  const authority = () => !online || (net && net.host);
  function spawnItem(kind) {
    const players = allPlayers().filter(p => p.alive);
    const ok = lv.spots.filter(s => !items.some(it => Math.hypot(it.x - s.x, it.y - s.y) < T * 4) && !players.some(p => Math.hypot(p.x - s.x, p.y - s.y) < 70));
    const pool = ok.length ? ok : lv.spots;
    const s = pool[Math.floor(Math.random() * pool.length)];
    items.push({ i: ++itemSeq, k: kind, x: s.x, y: s.y });
  }
  function runItems(dt) {
    itemTimer -= dt; if (itemTimer > 0) return;
    itemTimer = 3 + Math.random() * 4;
    const boxes = items.filter(i => i.k === 'p').length, meds = items.filter(i => i.k === 'h').length;
    const need = []; if (boxes < FS.MAX_BOXES) need.push('p'); if (meds < FS.MAX_MEDS) need.push('h');
    if (need.length) spawnItem(need[Math.floor(Math.random() * need.length)]);
  }
  function applyPowerup(p) {
    const opts = FS.POWERUPS.filter(u => (u.id !== 'ammo' || p.prim || p.sec !== 'pistol') && (u.id !== 'nade' || p.nades < 4) && (u.id !== 'armor' || p.armor < 100));
    const u = opts[Math.floor(Math.random() * opts.length)];
    if (u.id === 'ammo') { if (p.prim) p.primAmmo = GUNS[p.prim].ammo; if (p.sec !== 'pistol') p.secAmmo = GUNS[p.sec].ammo; }
    else if (u.id === 'nade') p.nades++;
    else if (u.id === 'armor') p.armor = Math.min(100, p.armor + 25);
    else if (u.id === 'speed') p.buffs.speed = 8;
    else if (u.id === 'dmg') p.buffs.dmg = 8;
    else if (u.id === 'shield') p.inv = 3;
    return u;
  }
  function pickups(p) {
    for (let j = items.length - 1; j >= 0; j--) {
      const it = items[j];
      if (Math.abs(it.x - p.x) > 18 || Math.abs((it.y - 7) - (p.y - 12)) > 22) continue;
      if (it.k === 'h') { if (p.hp >= 100) continue; p.hp = Math.min(100, p.hp + 50); if (p === me) pops.push({ x: it.x, y: it.y - 20, t: 1.2, txt: '+50 životů' }); }
      else { const u = applyPowerup(p); if (p === me) pops.push({ x: it.x, y: it.y - 20, t: 1.4, txt: u.n, col: u.col }); }
      if (p === me) AU.sfx(it.k === 'h' ? 'pickup' : 'power');
      items.splice(j, 1); hiddenItems.set(it.i, now());
      if (online && !net.host) emitEv({ t: 'p', i: it.i });
    }
    for (let j = drops.length - 1; j >= 0; j--) {
      const d = drops[j];
      if (Math.abs(d.x - p.x) > 16 || Math.abs((d.y - 6) - (p.y - 12)) > 20) continue;
      p.money = Math.min(E.max, p.money + d.v);
      if (p === me) { pops.push({ x: d.x, y: d.y - 18, t: 1.2, txt: '+$' + d.v, col: '#ffd23f' }); AU.sfx('coin'); }
      drops.splice(j, 1);
      if (online) emitEv({ t: 'm', id: d.id });
    }
  }
  function updateDrops(dt) {
    for (let j = drops.length - 1; j >= 0; j--) {
      const d = drops[j]; lv.move(d, dt); if (d.onG) d.vx *= .85;
      d.life -= dt; if (d.life <= 0 || lv.onHazard(d)) drops.splice(j, 1);
    }
  }

  // ---------- obchod ----------
  function owned(p, id) {
    const inf = FS.itemInfo(id);
    if (inf.gun) return inf.slot === 'prim' ? p.bought === id : p.secBought === id;
    if (id === 'armor') return p.armorMax >= 50;
    if (id === 'harmor') return p.armorMax >= 100;
    if (id === 'nades') return p.nadeBuy >= 4;
    if (id === 'boots') return p.boots;
    return false;
  }
  function canBuy(p, id) { return !!match && match.ph === 'buy' && p.alive && p.money >= FS.itemInfo(id).price && !owned(p, id); }
  function buy(p, id) {
    const ok = buyItem(p, id);
    if (ok && mode === 'play') renderShops(true);
    return ok;
  }
  function buyItem(p, id) {
    if (!canBuy(p, id)) { if (p === me) AU.sfx('nope'); return false; }
    const inf = FS.itemInfo(id); p.money -= inf.price;
    if (inf.gun && inf.slot === 'prim') { p.bought = id; p.prim = id; p.primAmmo = GUNS[id].ammo; p.slot = 'prim'; }
    else if (inf.gun) { p.secBought = id; p.sec = id; p.secAmmo = GUNS[id].ammo; if (!p.prim) p.slot = 'sec'; }
    else if (id === 'armor') { p.armorMax = 50; p.armor = Math.max(p.armor, 50); }
    else if (id === 'harmor') { p.armorMax = 100; p.armor = 100; }
    else if (id === 'nades') { p.nadeBuy = Math.min(4, p.nadeBuy + 2); p.nades = p.nadeBuy; }
    else if (id === 'boots') p.boots = true;
    if (!p.bot) { AU.sfx('buy'); renderShops(true); }
    return true;
  }
  function botBuy(b) {
    const sk = BOTSKILL[b.lv] || BOTSKILL.normal;
    if (sk.buy === 'cheap') {
      // lehký bot si koupí nanejvýš levný samopal nebo pistoli a lehkou vestu
      const cheap = FS.SHOP_CATS.slice(0, 2).flatMap(c => c.items).filter(id => canBuy(b, id)).sort((x, y) => FS.itemInfo(x).price - FS.itemInfo(y).price);
      if (cheap.length && Math.random() < .5) buy(b, cheap[0]);
      if (Math.random() < .3) buy(b, 'armor');
      return;
    }
    const cat = FS.SHOP_CATS[1 + Math.floor(Math.random() * 5)];
    const pick = ids => ids.filter(id => canBuy(b, id)).sort((x, y) => FS.itemInfo(y).price - FS.itemInfo(x).price)[0];
    let g = pick(cat.items);
    if (!g) g = pick(FS.SHOP_CATS.slice(1, 6).flatMap(c => c.items));
    if (g) buy(b, g);
    if (b.money > 1200 && Math.random() < .6) buy(b, 'harmor'); else if (Math.random() < .7) buy(b, 'armor');
    if (Math.random() < .5) buy(b, 'nades');
    if (b.money > 800 && Math.random() < .5) buy(b, 'deagle');
    if (b.money > 500 && Math.random() < .3) buy(b, 'boots');
  }
  const shopsEl = $('shops');
  const humansLocal = () => locals.filter(p => !p.bot);
  function openShops() { for (const p of humansLocal()) p.sh = { open: p.alive, cat: 0, stage: 'cat', idx: 0 }; renderShops(true); }
  function closeShops() { for (const p of locals) if (p.sh) p.sh.open = false; shopsEl.innerHTML = ''; shopsEl.dataset.key = ''; }
  function shopOpenFor(p) { return !!(p && p.sh && p.sh.open && match && match.ph === 'buy' && p.alive); }
  function anyShopOpen() { return humansLocal().some(shopOpenFor); }
  function renderShops(force) {
    if (mode !== 'play' || !match || match.ph !== 'buy') { if (shopsEl.innerHTML) closeShops(); return; }
    const hs = humansLocal(), dual = hs.length > 1;
    const html = hs.map(p => {
      if (!shopOpenFor(p)) return dual ? '<div></div>' : '';
      const sh = p.sh, cat = FS.SHOP_CATS[sh.cat], pl = p.pl || 0, r = isReady(p);
      const has = [p.bought && GUNS[p.bought].n, p.secBought && GUNS[p.secBought].n, p.armorMax >= 100 ? 'Těžká vesta' : p.armorMax ? 'Vesta' : '', p.nadeBuy ? 'Granáty ×' + p.nadeBuy : '', p.boots ? 'Boty' : ''].filter(Boolean);
      const nav = pl === 0 ? 'Čísla vybírají, 0 zpět' : I.key('aimUp', 1) + ' ' + I.key('aimDown', 1) + ' pohyb, ' + I.key('fire', 1) + ' vybrat, ' + I.key('swap', 1) + ' zpět';
      return '<div class="shop"><div class="shop-head"><span class="shop-who"><i style="background:' + p.col + '"></i>' + esc(p.name) + '</span><span class="shop-money">$' + p.money + '</span></div>' +
        '<div class="shop-time"><b class="st-t"></b><div class="bar"><div class="st-bar"></div></div>' +
        '<button type="button" class="btn' + (r ? ' on' : '') + '" data-ready="' + pl + '">' + (r ? 'Připraven ✓' : 'Připraven (' + esc(I.key('ready', pl)) + ')') + '</button></div>' +
        '<div class="shop-body"><div class="shop-cats">' + FS.SHOP_CATS.map((c2, i) => '<button type="button" data-pl="' + pl + '" data-c="' + i + '" aria-pressed="' + (i === sh.cat) + '"' + (sh.stage === 'cat' && sh.idx === i ? ' class="cur"' : '') + '><kbd>' + (pl === 0 ? i + 1 : '') + '</kbd>' + esc(c2.n) + (c2.items.some(id => owned(p, id)) ? ' <em class="cat-own">✓</em>' : '') + '</button>').join('') + '</div>' +
        '<div class="shop-items">' + cat.items.map((id, i) => {
          const inf = FS.itemInfo(id), own = owned(p, id), poor = !own && p.money < inf.price;
          const cls = [own ? 'own' : '', sh.stage === 'item' && sh.idx === i ? 'cur' : ''].filter(Boolean).join(' ');
          return '<button type="button" data-pl="' + pl + '" data-i="' + id + '"' + (canBuy(p, id) ? '' : ' disabled') + (cls ? ' class="' + cls + '"' : '') + '><kbd>' + (pl === 0 && sh.stage === 'item' ? i + 1 : '') + '</kbd><span><span class="sn">' + esc(inf.n) + '</span><small' + (poor ? ' class="poor"' : '') + '>' + esc(own ? 'Už to máš' : (inf.d || '') + (poor ? ' · chybí $' + (inf.price - p.money) : '')) + '</small></span><span class="sp' + (poor ? ' poor' : '') + '">' + (own ? '✓ Koupeno' : '$' + inf.price) + '</span></button>';
        }).join('') + '</div></div>' +
        '<div class="shop-foot">Máš: ' + esc(has.join(', ') || 'jen pistoli') + ' · ' + esc(nav) + ' · ' + esc(I.key('shop', pl)) + ' zavře</div></div>';
    }).join('');
    if (force || html !== shopsEl.dataset.key) { shopsEl.dataset.key = html; shopsEl.innerHTML = html; shopsEl.classList.toggle('dual', dual); }
    // odpočet se mění jen v textu, aby se tlačítka pod myší nepřekreslovala
    const tt = fmt(match.t), bw = clamp(match.t / BUY * 100, 0, 100).toFixed(1) + '%';
    for (const el of shopsEl.querySelectorAll('.st-t')) if (el.textContent !== tt) el.textContent = tt;
    for (const el of shopsEl.querySelectorAll('.st-bar')) el.style.width = bw;
  }
  shopsEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ready !== undefined) { toggleReady(humansLocal().find(p => (p.pl || 0) === +b.dataset.ready)); renderShops(true); return; }
    const p = humansLocal().find(q => (q.pl || 0) === +b.dataset.pl); if (!p || !p.sh) return;
    if (b.dataset.c !== undefined) { p.sh.cat = +b.dataset.c; p.sh.stage = 'item'; p.sh.idx = 0; renderShops(true); }
    else if (b.dataset.i) buy(p, b.dataset.i);
  });
  function shopKeyPress(p, n) {
    if (!shopOpenFor(p)) return;
    const sh = p.sh;
    if (n === 0) { sh.stage = 'cat'; sh.idx = sh.cat; renderShops(true); return; }
    if (sh.stage === 'cat') { if (FS.SHOP_CATS[n - 1]) { sh.cat = n - 1; sh.stage = 'item'; sh.idx = 0; renderShops(true); } }
    else { const id = FS.SHOP_CATS[sh.cat].items[n - 1]; if (id) buy(p, id); }
  }
  // ovládání obchodu klávesami hráče (šipky/míření nahoru-dolů, střelba = vybrat, přepnout = zpět)
  function shopNav(p) {
    const pl = p.pl || 0;
    if (I.pressed('shop', pl)) { if (p.sh) { p.sh.open = !p.sh.open; renderShops(true); } return; }
    if (!shopOpenFor(p)) return;
    const sh = p.sh, up = I.pressed('aimUp', pl) || I.pressed('jump', pl), dn = I.pressed('aimDown', pl) || I.pressed('down', pl);
    const sel = I.pressed('fire', pl), back = I.pressed('swap', pl);
    if (!up && !dn && !sel && !back) return;
    if (sh.stage === 'cat') {
      if (up) sh.idx = (sh.idx + 6) % 7; if (dn) sh.idx = (sh.idx + 1) % 7; sh.cat = sh.idx;
      if (sel) { sh.stage = 'item'; sh.idx = 0; }
    } else {
      const n = FS.SHOP_CATS[sh.cat].items.length;
      if (up) sh.idx = (sh.idx + n - 1) % n; if (dn) sh.idx = (sh.idx + 1) % n;
      if (sel) buy(p, FS.SHOP_CATS[sh.cat].items[sh.idx]);
      if (back) { sh.stage = 'cat'; sh.idx = sh.cat; }
    }
    AU.sfx('tick', .6); renderShops(true);
  }
  function toggleReady(p) {
    p = p || me;
    if (!p || !match || (match.ph !== 'ready' && match.ph !== 'buy')) return;
    p.rdy = p.rdy === phaseKey() ? '' : phaseKey(); AU.sfx('swap');
  }

  // ---------- ovládání ----------
  function humanInput(p, dt) {
    const pl = p.pl || 0, A = a => !quitOpen && I.act(a, pl);
    const l = A('left'), r = A('right');
    if (pl === 0 && (A('aimUp') || A('aimDown') || A('fire'))) kbAim = true;
    if (l && !r) p.face = -1; else if (r && !l) p.face = 1;
    if (A('aimDown')) p.elev = Math.max(-1.5, p.elev - 2.6 * dt);
    if (A('aimUp')) p.elev = Math.min(1.5, p.elev + 2.6 * dt);
    let aim;
    if (kbAim || pl === 1) aim = p.face > 0 ? -p.elev : Math.PI + p.elev;
    else {
      aim = Math.atan2(mouse.y - (p.y - 14), mouse.x - p.x);
      p.face = Math.cos(aim) >= 0 ? 1 : -1;
      let e = p.face > 0 ? -aim : aim - Math.PI; if (e < -Math.PI) e += 2 * Math.PI; p.elev = clamp(e, -1.5, 1.5);
    }
    return { l, r, jump: A('jump'), down: A('down'), fire: (pl === 0 && mouse.down) || A('fire'), aim, swap: I.pressed('swap', pl), nade: I.pressed('nade', pl) };
  }
  function botInput(b, dt) {
    const sk = BOTSKILL[b.lv] || BOTSKILL.normal;
    let t = null, bd = 1e9;
    for (const o of allPlayers()) { if (o === b || !o.alive) continue; const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < bd) { bd = d; t = o; } }
    b.th -= dt;
    if (b.th <= 0) {
      b.th = sk.think + Math.random() * .3; let goal = null;
      const consider = (x, y, range) => { const d = Math.hypot(x - b.x, y - b.y); if (d < range && (!goal || d < goal.d)) goal = { x, y, d }; };
      for (const d of drops) consider(d.x, d.y, 420);
      for (const it of items) if (it.k === 'p' || b.hp < 60) consider(it.x, it.y, b.hp < 50 && it.k === 'h' ? 700 : 300);
      const gx = goal ? goal.x : t ? t.x : b.x, gy = goal ? goal.y : t ? t.y : b.y, dx = gx - b.x;
      const keep = GUNS[gunOf(b)].flame || GUNS[gunOf(b)].pel > 3 ? 60 : 180;
      b.dir = goal ? Math.sign(dx) : Math.abs(dx) > keep ? Math.sign(dx) : (Math.random() < .5 ? -1 : 1) * (Math.random() < .7 ? 1 : 0);
      if (Math.random() < sk.idle - .3) b.dir = 0; // lehký bot občas jen postává
      b.up = gy < b.y - 40 && Math.random() < .7; b.dn = gy > b.y + 40 && Math.random() < .5;
    }
    // uvízl? (stojí u zdi a nehýbe se) → zkus to obejít z druhé strany
    if (b.dir && Math.abs(b.x - (b.lastX || 0)) < 1.5) b.stuckT = (b.stuckT || 0) + dt; else b.stuckT = 0;
    b.lastX = b.x;
    if (b.stuckT > 1.2) { b.stuckT = 0; b.dir = -b.dir; b.th = 1.5 + Math.random(); }
    const cx = Math.floor((b.x + b.dir * 22) / T);
    const wall = lv.solidAt(b.x + b.dir * 12, b.y - 10) || lv.solidAt(b.x + b.dir * 12, b.y - 20);
    let haz = false;
    if (b.dir && b.onG) {
      if (lv.tile(cx, Math.floor((b.y - 4) / T)) === '^') haz = true;
      for (let k = 0; k < 8 && !haz; k++) { const tt = lv.tile(cx, Math.floor((b.y + 4) / T) + k); if (tt === '#' || tt === '=') break; if (tt === '^') haz = true; }
    }
    const jump = (b.onG && (wall || haz || (b.up && Math.random() < .06))) || (b.wet && (b.up || wall || Math.random() < .5));
    let aim = b.aim, fireW = false, nade = false;
    if (t) {
      b.err += ((Math.random() - .5) * sk.err - b.err) * Math.min(1, dt * 2);
      aim = Math.atan2((t.y - 12) - (b.y - 14), t.x - b.x) + b.err;
      const g = GUNS[gunOf(b)], range = (g.flame ? 140 : g.pel > 3 ? 260 : 700) * sk.range;
      const see = bd < range && lv.los(b.x, b.y - 14, t.x, t.y - 12);
      b.seeT = see ? (b.seeT || 0) + dt : 0;
      fireW = see && b.seeT > sk.react && Math.random() < sk.fire && !(g.boom && bd < 100);
      nade = see && bd > 120 && bd < 300 && b.nades > 0 && Math.random() < sk.nade;
      if (nade || g.arc) aim -= .3;
    }
    b.face = Math.cos(aim) >= 0 ? 1 : -1;
    return { l: b.dir < 0, r: b.dir > 0, jump, down: b.dn && Math.random() < .05, fire: fireW, aim, swap: false, nade };
  }

  // ---------- průběh kola ----------
  function newMatch() { return { r: 1, ph: 'ready', t: READY_MAX, win: null, wins: {}, winsTo: cfg.wins, time: ROUND_TIME }; }
  function allReady() { const ps = allPlayers(); return ps.length > 0 && ps.every(isReady); }
  function runMatch(dt) {
    match.t -= dt;
    if (match.ph === 'fight') runItems(dt);
    if (match.ph === 'ready') {
      if (allReady() || match.t <= 0) { match.ph = 'buy'; match.t = BUY; }
    } else if (match.ph === 'buy') {
      if ((allReady() && match.t < BUY - .5) || match.t <= 0) { match.ph = 'fight'; match.t = match.time; }
    } else if (match.ph === 'fight') {
      const part = allPlayers().filter(inRound), alive = part.filter(p => p.alive);
      if (part.length >= 2 && alive.length <= 1) endRound(alive[0] || null);
      else if (match.t <= 0) endRound(null);
    } else if (match.ph === 'end' && match.t <= 0) {
      if (match.win && (match.wins[match.win.id] || 0) >= match.winsTo) { match.ph = 'over'; match.t = 8; }
      else {
        if (cfg.rot && !testMap) { const all = FS.mapStore.all(), i = all.findIndex(m => hashMap(m) === mapHash); loadMap(all[(i + 1) % all.length]); }
        match.r++; match.ph = 'ready'; match.t = READY_MAX; match.win = null;
      }
    } else if (match.ph === 'over' && match.t <= 0) finishMatch();
  }
  function endRound(w) {
    match.ph = 'end'; match.t = FS.END_TIME;
    match.win = w ? { id: w.id, name: w.name, col: w.col } : null;
    if (w) match.wins[w.id] = (match.wins[w.id] || 0) + 1;
  }
  function reactMatch() {
    if (!match) return;
    if (match.r !== seenR) {
      seenR = match.r; seenPh = match.ph;
      bullets = []; drops = [];
      if (authority()) { items = []; spawnItem('p'); spawnItem('p'); spawnItem('h'); itemTimer = 4; }
      for (const p of locals) {
        p.r = match.r; p.bought = null; p.secBought = null; p.armorMax = 0; p.nadeBuy = 0; p.boots = false; p.rdy = '';
        if (match.ph === 'ready' || match.ph === 'buy') respawn(p); else p.alive = false;
        if (p.bot && match.ph === 'buy') botBuy(p);
      }
      AU.music(AU.trackFor(lv.theme.music, match.r));
      if (match.ph === 'ready') AU.sfx('round', .7);
      if (match.ph === 'buy') openShops();
      if (match.ph === 'end') payRound();
    } else if (match.ph !== seenPh) {
      seenPh = match.ph;
      if (match.ph === 'buy') { openShops(); for (const p of locals) if (p.bot) botBuy(p); AU.sfx('round', .7); }
      if (match.ph === 'fight') { closeShops(); AU.sfx('round'); }
      if (match.ph === 'end') { closeShops(); payRound(); if (match.win && me && match.win.id === me.id) AU.sfx('win'); }
      if (match.ph === 'over') { if (match.win && me && match.win.id === me.id) AU.sfx('win'); }
    }
  }
  function payRound() {
    for (const p of locals) if (p.paid !== match.r) { p.paid = match.r; p.money = Math.min(E.max, p.money + (match.win && match.win.id === p.id ? E.win : E.lose)); }
  }
  function startMatch() {
    save();
    loadMap(findMap(cfg.map));
    me = mkPlayer({ id: meCfg.id, name: meCfg.name, col: meCfg.col, look: meCfg.look });
    locals = [me];
    if (cfg.local2) locals.push(mkPlayer({ id: cfg.local2.id, name: cfg.local2.name, col: cfg.local2.col, look: cfg.local2.look, pl: 1 }));
    for (const b of activeBots()) locals.push(mkPlayer({ id: b.id, name: b.name, col: b.col, look: b.look, lv: b.lv, bot: true }));
    bullets = []; parts = []; feed = []; pops = []; seq = 0; evq = []; items = []; drops = []; hiddenItems.clear();
    match = newMatch(); seenR = -1; seenPh = null;
    enterPlay();
  }
  function joinMatch() {
    me = mkPlayer({ id: meCfg.id, name: meCfg.name, col: meCfg.col, look: meCfg.look });
    locals = [me]; bullets = []; parts = []; feed = []; pops = []; items = []; drops = []; hiddenItems.clear();
    seenR = -1; seenPh = null;
    enterPlay();
  }
  function enterPlay() {
    mode = 'play'; lobbyReady = false; lobbyReady2 = false;
    $('lobby').hidden = true; $('game').hidden = false;
    I.capture = true; I.clear(); AU.init(); AU.music(AU.trackFor(lv.theme.music, match ? match.r : 1)); cv.focus();
  }
  function finishMatch() {
    // zpět do lobby
    match = null; locals = []; me = null; closeShops();
    if (online && net && !net.host) { /* klient čeká, až hostitel přestane posílat zápas */ }
    toLobby();
  }
  function toLobby() {
    mode = 'lobby'; match = null; closeShops();
    $('lobby').hidden = false; $('game').hidden = true;
    I.capture = false; I.clear(); mouse.down = false; lobbyReady = false; lobbyReady2 = false;
    menuVisits++; AU.music(AU.trackFor('menu', menuVisits)); renderLobby(true);
  }

  // ---------- síť ----------
  function emitEv(ev) { ev.q = ++seq; evq.push(ev); if (evq.length > 24) evq.shift(); }
  function stateOf(p) {
    return { id: p.id, n: p.name, c: p.col, lk: p.look, x: Math.round(p.x), y: Math.round(p.y), a: +p.aim.toFixed(2), hp: Math.max(0, Math.round(p.hp)), ar: Math.round(p.armor), al: p.alive ? 1 : 0, g: gunOf(p), k: p.k, d: p.d, r: p.r, iv: p.inv > 0 ? 1 : 0, rd: p.bot ? 'bot' : p.rdy };
  }
  function lobbyState() { return { id: meCfg.id, n: meCfg.name, c: meCfg.col, lk: meCfg.look, lr: lobbyReady ? 1 : 0, lobby: 1 }; }
  function hostLobbyInfo() {
    const m = findMap(cfg.map);
    const bots = activeBots().map(b => ({ id: b.id, n: b.name, c: b.col, lk: b.look, lv: b.lv }));
    if (cfg.local2) bots.unshift({ id: cfg.local2.id, n: cfg.local2.name, c: cfg.local2.col, lk: cfg.local2.look, h: 1, r: lobbyReady2 ? 1 : 0 });
    return { map: cfg.map, mn: m.name, rot: cfg.rot ? 1 : 0, wins: cfg.wins, lr: lobbyReady ? 1 : 0, bots };
  }
  function sendState() {
    if (!net) return;
    const pr = { e: evq };
    if (mode === 'play' && me) {
      pr.s = stateOf(me);
      const bots = locals.filter(p => p.bot);
      if (bots.length) pr.b = bots.map(stateOf);
      if (net.host && match) {
        pr.m = { r: match.r, ph: match.ph, t: +Math.max(0, match.t).toFixed(1), mh: mapHash, win: match.win, wins: match.wins, winsTo: match.winsTo, time: match.time };
        pr.it = items.map(it => ({ i: it.i, k: it.k, x: Math.round(it.x), y: Math.round(it.y) }));
        if (now() - lastMd > 1000) { lastMd = now(); pr.md = { h: mapHash, map: lv.mapObj }; }
      }
    } else {
      pr.s = lobbyState();
    }
    if (net.host) pr.L = hostLobbyInfo();
    net.presence(pr); net.tick();
  }
  function upsertRemote(key, s) {
    let rp = remotes.get(key);
    if (!rp) { rp = mkPlayer({ auth: false, x: +s.x || 0, y: +s.y || 0, alive: false }); rp.tx = rp.x; rp.ty = rp.y; remotes.set(key, rp); }
    rp.id = String(s.id || key); rp.name = String(s.n || 'Hráč').slice(0, 14); rp.col = safeCol(s.c); rp.look = FS.safeLook(s.lk);
    if (s.lobby) { rp.alive = false; rp.r = -1; rp.rdy = ''; return rp; }
    rp.tx = +s.x || 0; rp.ty = +s.y || 0; rp.aim = +s.a || 0; rp.hp = +s.hp || 0; rp.armor = +s.ar || 0; rp.alive = !!s.al;
    const g = GUNS[s.g] && s.g !== 'nade' ? s.g : 'pistol';
    if (GUNS[g].slot === 'prim') { rp.prim = g; rp.slot = 'prim'; } else { rp.sec = g; rp.slot = 'sec'; rp.prim = null; }
    rp.k = s.k | 0; rp.d = s.d | 0; rp.r = s.r | 0; rp.inv = s.iv ? 1 : 0;
    rp.bot = s.rd === 'bot'; rp.rdy = typeof s.rd === 'string' ? s.rd.slice(0, 20) : '';
    rp.face = Math.cos(rp.aim) >= 0 ? 1 : -1;
    return rp;
  }
  function handleEv(sender, ev) {
    if (mode !== 'play' || !lv) return;
    if (ev.t === 's' && GUNS[ev.g] && Array.isArray(ev.a)) {
      const angs = ev.a.slice(0, 12).map(Number).filter(Number.isFinite);
      const owner = ev.o ? String(ev.o) : sender.id, op = byId(owner) || sender;
      if (Number.isFinite(+ev.x) && Number.isFinite(+ev.y)) { spawnShot(owner, +ev.x, +ev.y, angs, ev.g, Number.isFinite(+ev.m) && ev.m ? clamp(+ev.m, .3, 2) : 1); AU.sfx(GUNS[ev.g].snd, vol(+ev.x, +ev.y) * .8); }
      op.mf = .06;
    } else if (ev.t === 'p') { const id = ev.i | 0; items = items.filter(it => it.i !== id); hiddenItems.set(id, now()); }
    else if (ev.t === 'm') { drops = drops.filter(d => d.id !== String(ev.id)); }
    else if (ev.t === 'k') {
      const by = String(ev.by), vid = String(ev.v || sender.id), victim = byId(vid) || sender, k = byId(by), self = by === vid;
      addFeed(k ? k.name : '?', victim.name, self);
      burst(victim.x, victim.y - 12, victim.col, 26, 320); burst(victim.x, victim.y - 12, '#b3122e', 18, 260);
      AU.sfx('die', vol(victim.x, victim.y) * .8);
      if (!self) { if (k && k.auth && fighting()) k.k++; if (typeof ev.di === 'string') spawnDrop(ev.di.slice(0, 40), victim.x, victim.y, E.drop); }
    }
  }
  function applyHostMatch(pr) {
    const m = pr.m; if (!m || typeof m !== 'object') return;
    if (m.mh !== mapHash) {
      if (pr.md && pr.md.h === m.mh && pr.md.map) { loadMap(pr.md.map); if (mapHash !== m.mh) { waitingMap = true; return; } }
      else { waitingMap = true; return; }
    }
    waitingMap = false;
    const win = m.win && typeof m.win === 'object' ? { id: String(m.win.id), name: String(m.win.name || '').slice(0, 14), col: safeCol(m.win.col) } : null;
    match = { r: m.r | 0, ph: ['ready', 'buy', 'fight', 'end', 'over'].includes(m.ph) ? m.ph : 'ready', t: +m.t || 0, win, wins: m.wins && typeof m.wins === 'object' ? m.wins : {}, winsTo: m.winsTo | 0 || 5, time: m.time | 0 || ROUND_TIME };
    if (Array.isArray(pr.it)) {
      const t = now();
      for (const [id, tm] of hiddenItems) if (t - tm > 3000) hiddenItems.delete(id);
      items = pr.it.slice(0, 20).filter(it => it && Number.isFinite(+it.x) && Number.isFinite(+it.y) && !hiddenItems.has(it.i | 0)).map(it => ({ i: it.i | 0, k: it.k === 'h' ? 'h' : 'p', x: +it.x, y: +it.y }));
    }
  }
  function syncNet() {
    if (!net) return;
    const seen = new Set(); let hostPr = null;
    lobbyPeers = [];
    for (const peer of net.peers()) {
      const pr = peer.presence, s = pr && pr.s;
      if (!s || typeof s !== 'object') continue;
      if (!net.host && peer.peer === net.hostPeer) hostPr = pr;
      lobbyPeers.push({ key: peer.peer, id: String(s.id || peer.peer), n: String(s.n || 'Hráč').slice(0, 14), c: safeCol(s.c), lk: FS.safeLook(s.lk), lr: !!s.lr, inGame: !s.lobby, host: peer.peer === net.hostPeer });
      if (mode !== 'play') continue;
      const rp = upsertRemote(peer.peer, s); seen.add(peer.peer);
      if (Array.isArray(pr.b)) for (const b of pr.b.slice(0, 8)) if (b && typeof b === 'object') { const k = peer.peer + ':' + b.id; upsertRemote(k, b); seen.add(k); }
      const evs = Array.isArray(pr.e) ? pr.e.filter(v => v && typeof v === 'object' && Number.isFinite(v.q)).sort((a, b) => a.q - b.q) : [];
      let sq = peerSeq.get(peer.peer);
      if (sq === undefined || (evs.length && evs[evs.length - 1].q < sq - 50)) sq = evs.length ? (sq === undefined ? evs[evs.length - 1].q : 0) : (sq || 0);
      for (const ev of evs) if (ev.q > sq) { sq = ev.q; handleEv(rp, ev); }
      peerSeq.set(peer.peer, sq);
    }
    if (mode === 'play') { for (const k of [...remotes.keys()]) if (!seen.has(k)) remotes.delete(k); for (const k of [...peerSeq.keys()]) if (!seen.has(k)) peerSeq.delete(k); }
    if (!net.host) {
      hostL = hostPr && hostPr.L && typeof hostPr.L === 'object' ? hostPr.L : hostL;
      if (mode === 'lobby' && hostPr && hostPr.m) { applyHostMatch(hostPr); if (match && !waitingMap) joinMatch(); }
      else if (mode === 'play' && hostPr) { if (hostPr.m) applyHostMatch(hostPr); else if (match) toLobby(); }
    }
  }
  async function connect() {
    const n = await FS.Net.connect(roomCode);
    n.onLost = () => {
      if (net !== n) return;
      net = null; remotes.clear(); peerSeq.clear();
      if (mode === 'play') pops.push({ x: W / 2, y: H / 2 - 40, t: 2.5, txt: 'Hostitel odešel, přepojuji…' });
      setTimeout(() => { if (online && !net) connect().then(() => renderLobby(true)).catch(() => { setStatus('Spojení ztraceno.'); }); }, 300 + Math.random() * 1200);
    };
    net = n;
    return n;
  }

  // ---------- hlavní smyčka ----------
  function update(dt) {
    syncNet();
    if (mode !== 'play') return;
    if (match) { if (authority()) runMatch(dt); else match.t = Math.max(0, match.t - dt); }
    if (mode !== 'play') return;
    reactMatch();
    for (const rp of remotes.values()) {
      if (Math.hypot(rp.tx - rp.x, rp.ty - rp.y) > 120) { rp.x = rp.tx; rp.y = rp.ty; }
      else { const f = Math.min(1, dt * 18); rp.vx = (rp.tx - rp.x) / dt * f; rp.x += (rp.tx - rp.x) * f; rp.y += (rp.ty - rp.y) * f; }
      rp.mf = Math.max(0, rp.mf - dt);
    }
    const slip = lv.theme.slip, still = frozen();
    for (const p of humansLocal()) { if (I.pressed('ready', p.pl || 0)) toggleReady(p); if (match && match.ph === 'buy') shopNav(p); }
    for (const p of locals) {
      p.mf = Math.max(0, p.mf - dt); p.flash = Math.max(0, p.flash - dt);
      if (!match || !p.alive) continue;
      if (p.bot && (match.ph === 'ready' || match.ph === 'buy')) p.rdy = phaseKey();
      p.inv = Math.max(0, p.inv - dt); p.cool -= dt; p.drop -= dt;
      p.buffs.speed = Math.max(0, p.buffs.speed - dt); p.buffs.dmg = Math.max(0, p.buffs.dmg - dt);
      const i = p.bot ? (still ? { aim: p.aim } : botInput(p, dt)) : humanInput(p, dt);
      const g = GUNS[gunOf(p)];
      const spd = still ? 0 : FS.SPEED * (p.boots ? 1.15 : 1) * (p.buffs.speed > 0 ? 1.35 : 1) * (g.slow || 1);
      const tg = ((i.r ? 1 : 0) - (i.l ? 1 : 0)) * spd;
      p.vx += (tg - p.vx) * Math.min(1, dt * (p.onG ? (slip ? 3.5 : 16) : 7));
      if (!still) {
        if (p.wet) { if (i.jump) { const surface = !lv.inWater(p.x, p.y - p.h - 6); p.vy = surface ? -FS.JUMP * .85 : Math.max(p.vy - 1600 * dt, -260); } }
        else if (i.jump && p.onG) { p.vy = -FS.JUMP; if (p === me) AU.sfx('jump', .7); }
        if (i.down && p.onG) p.drop = .25;
      }
      p.aim = i.aim;
      if (i.swap && p.prim) { p.slot = p.slot === 'prim' ? 'sec' : 'prim'; if (p === me) AU.sfx('swap'); }
      const wasWet = p.wet;
      lv.move(p, dt);
      if (p.wet && !wasWet && p.vy > 100) { AU.sfx('splash', vol(p.x, p.y)); burst(p.x, p.y - 12, lv.theme.waterTop, 10, 160); }
      if (i.fire && p.cool <= 0 && fighting()) fire(p);
      if (i.nade) throwNade(p);
      p.hazCd = Math.max(0, (p.hazCd || 0) - dt);
      if (lv.theme.cactus && lv.onHazard(p)) {
        if (p.hazCd <= 0 && fighting()) { p.hazCd = .6; p.vy = -420; p.vx = (p.vx >= 0 ? -1 : 1) * 220; if (p === me) AU.sfx('hurt'); dmg(p, 20, p.lastBy && now() - p.lastHitT < 4000 ? p.lastBy : p.id); }
      } else if (lv.onHazard(p) || p.y > lv.ph + 200) {
        if (fighting()) { p.inv = 0; die(p, p.lastBy && now() - p.lastHitT < 4000 ? p.lastBy : p.id); }
        else respawn(p);
        continue;
      }
      if (!still) pickups(p);
    }
    updateBullets(dt); updateDrops(dt);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; } if (!q.ring) { q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; } }
    for (const f of feed) f.t -= dt; feed = feed.filter(f => f.t > 0);
    for (const q of pops) { q.t -= dt; q.y -= 30 * dt; } pops = pops.filter(q => q.t > 0);
    shake = Math.max(0, shake - dt * 30);
  }

  // ---------- kreslení hry ----------
  // stín pod postavou na nejbližší zemi (lehký 3D dojem)
  function groundShadow(x, y) {
    const cx = Math.floor(x / T); let cy = Math.floor((y + 1) / T), k = 0, gy = -1;
    for (; k < 7; k++, cy++) { const t = lv.tile(cx, cy); if (t === '#' || t === '=' || t === 'x') { gy = cy * T; break; } }
    if (gy < 0) return;
    const d = Math.max(0, gy - y), a = .4 * Math.max(0, 1 - d / 160), r = 10 * Math.max(.45, 1 - d / 200);
    if (a < .03) return;
    c.fillStyle = 'rgba(0,0,0,' + a.toFixed(2) + ')'; c.beginPath(); c.ellipse(x + 2, gy + 1, r, 3, 0, 0, 7); c.fill();
  }
  function drawPlayer(p, isMe) {
    if (!p.alive) return;
    if (p.inv > 0 && fighting() && Math.floor(now() / 90) % 2) c.globalAlpha = .45;
    const f = p.face || (Math.cos(p.aim) >= 0 ? 1 : -1), x = Math.round(p.x), y = Math.round(p.y);
    if (p.auth && p.buffs.dmg > 0) { c.fillStyle = 'rgba(255,90,60,.35)'; c.beginPath(); c.arc(x, y - 12, 18, 0, 7); c.fill(); }
    if (p.auth && p.buffs.speed > 0) { c.fillStyle = 'rgba(58,214,196,.5)'; c.fillRect(x - 14 * f - 4, y - 16, 6, 2); c.fillRect(x - 14 * f - 8, y - 10, 8, 2); }
    const walk = Math.abs(p.vx) > 20 && p.onG !== false ? Math.round(Math.sin(p.x * .25) * 1.5) : 0;
    groundShadow(p.x, p.y);
    FS.drawFigure(c, x, y, p.col, p.look, f, 1, { flash: p.flash > 0, armor: p.armor > 0, walk });
    const g = gunOf(p), d = GUNS[g];
    c.save(); c.translate(x, y - 14); c.rotate(p.aim); if (Math.cos(p.aim) < 0) c.scale(1, -1);
    c.fillStyle = '#1c1a22'; c.fillRect(0, -2, d.len, 4); c.fillStyle = d.col; c.fillRect(d.len - 4, -2, 3, 1);
    if (g === 'rocket' || g === 'glaunch') { c.fillStyle = g === 'rocket' ? '#55603c' : '#3c5a3c'; c.fillRect(-4, -3, d.len + 2, 6); }
    if (g === 'sniper' || g === 'heavy' || g === 'hunter') { c.fillStyle = '#1c1a22'; c.fillRect(6, -5, 6, 3); }
    if (g === 'flame') { c.fillStyle = '#b0402a'; c.fillRect(-3, 1, 8, 5); }
    if (g === 'lmg') { c.fillStyle = '#3a3a2a'; c.fillRect(4, 2, 6, 5); }
    if (p.mf > 0 && !d.flame) { c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(d.len + 4, 0, 5, 0, 7); c.fill(); }
    c.restore(); c.globalAlpha = 1;
    c.font = '600 11px Rubik,sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(p.name, x + 1, y - 35); c.fillStyle = isMe ? '#fff' : p.col; c.fillText(p.name, x, y - 36);
    if (!isMe && fighting()) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x - 12, y - 33, 24, 3); c.fillStyle = p.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(x - 12, y - 33, 24 * Math.max(0, p.hp) / 100, 3); }
  }
  function drawItems(t) {
    for (const it of items) {
      const x = Math.round(it.x), y = Math.round(it.y + Math.sin(t / 300 + it.i) * 1.5);
      if (it.k === 'p') {
        c.fillStyle = 'rgba(255,210,63,' + (.18 + Math.sin(t / 200 + it.i) * .1) + ')'; c.beginPath(); c.arc(x, y - 8, 15, 0, 7); c.fill();
        c.fillStyle = '#3a6fd8'; c.fillRect(x - 8, y - 15, 16, 15); c.fillStyle = '#1f3f8a'; c.fillRect(x - 8, y - 9, 16, 2);
        c.fillStyle = '#ffd23f'; c.font = '800 12px Rubik,sans-serif'; c.textAlign = 'center'; c.fillText('★', x, y - 3);
      } else { c.fillStyle = '#f4f1ea'; c.fillRect(x - 8, y - 14, 16, 14); c.fillStyle = '#e0262f'; c.fillRect(x - 2, y - 12, 4, 10); c.fillRect(x - 6, y - 9, 12, 4); }
    }
    for (const d of drops) {
      const x = Math.round(d.x), y = Math.round(d.y);
      if (d.life < 5 && Math.floor(t / 120) % 2) continue;
      c.fillStyle = '#7a5a1a'; c.beginPath(); c.ellipse(x, y - 5, 7, 6, 0, 0, 7); c.fill();
      c.fillStyle = '#c99a2b'; c.fillRect(x - 3, y - 13, 6, 3);
      c.fillStyle = '#ffd23f'; c.font = '800 9px Rubik,sans-serif'; c.textAlign = 'center'; c.fillText('$', x, y - 2);
    }
  }
  function render() {
    if (!lv || mode !== 'play') return;
    const t = now();
    c.fillStyle = '#140d1e'; c.fillRect(0, 0, cv.width, cv.height);
    c.save();
    c.translate(0, OFF);
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    c.drawImage(bgCv, 0, 0);
    if (lv.theme.petals) {
      // padající okvětní lístky / listí
      c.fillStyle = lv.theme.petals;
      for (let i = 0; i < 36; i++) {
        const sp = 18 + (i % 7) * 6, px = ((i * 211 + t * .001 * sp * 2.2) % (W + 40)) - 20, py = ((i * 137 + t * .001 * sp) % (H + 20)) - 10;
        const wob = Math.sin(t * .002 + i) * 6;
        c.fillRect(px + wob, py, 4, 2.5);
      }
    }
    if (shake > 0) c.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    c.drawImage(tilesCv, 0, 0);
    if (lv.theme.lava) { c.fillStyle = 'rgba(255,140,40,' + (.06 + Math.sin(t / 400) * .03) + ')'; c.fillRect(0, lv.ph - T * 4, lv.pw, T * 4); }
    drawItems(t);
    for (const b of bullets) {
      const d = GUNS[b.g];
      if (d.arc) { c.fillStyle = b.g === 'nade' ? '#4f7a2a' : '#6a8a3a'; c.beginPath(); c.arc(b.x, b.y - 3, 4, 0, 7); c.fill(); c.fillStyle = Math.floor(b.fuse * 8) % 2 ? '#ff5a3c' : '#9be15d'; c.fillRect(b.x - 1, b.y - 8, 2, 2); }
      else if (b.g === 'rocket') { const a = Math.atan2(b.vy, b.vx); c.save(); c.translate(b.x, b.y); c.rotate(a); c.fillStyle = '#c9ccd2'; c.fillRect(-8, -2, 10, 4); c.fillStyle = '#ff9b3d'; c.fillRect(-13, -1.5, 5, 3); c.restore(); if (Math.random() < .6) parts.push({ x: b.x, y: b.y, vx: 0, vy: -20, life: .35, col: 'rgba(190,180,200,.6)', s: 3 }); }
      else if (d.flame) { const k = 1 - b.life / d.life; c.fillStyle = k < .4 ? 'rgba(255,230,120,.85)' : k < .7 ? 'rgba(255,140,40,.7)' : 'rgba(150,60,40,.45)'; c.beginPath(); c.arc(b.x, b.y, 3 + k * 7, 0, 7); c.fill(); }
      else { const k = (b.g === 'sniper' || b.g === 'heavy') ? .02 : .012; c.strokeStyle = b.m > 1 ? '#ff6a4a' : d.col; c.lineWidth = b.g === 'heavy' ? 3 : 2; c.beginPath(); c.moveTo(b.x - b.vx * k, b.y - b.vy * k); c.lineTo(b.x, b.y); c.stroke(); }
    }
    for (const rp of remotes.values()) drawPlayer(rp, false);
    for (const p of locals) drawPlayer(p, p === me);
    c.drawImage(waterCv, 0, 0);
    for (const q of parts) {
      if (q.ring) { c.strokeStyle = 'rgba(255,220,150,' + (q.life * 3) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(q.x, q.y, q.ring * (1 - q.life * 3) + 10, 0, 7); c.stroke(); continue; }
      c.globalAlpha = Math.min(1, q.life * 2); c.fillStyle = q.col; c.fillRect(q.x, q.y, q.s, q.s); c.globalAlpha = 1;
    }
    c.font = '800 12px Rubik,sans-serif'; c.textAlign = 'center';
    for (const q of pops) { c.globalAlpha = Math.min(1, q.t); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillText(q.txt, q.x + 1, q.y + 1); c.fillStyle = q.col || '#fff'; c.fillText(q.txt, q.x, q.y); c.globalAlpha = 1; }
    if (fighting()) for (const p of humansLocal()) {
      if (!p.alive) continue;
      if (kbAim || p.pl === 1) crosshair(p.x + Math.cos(p.aim) * 80, p.y - 14 + Math.sin(p.aim) * 80, p.col);
      else crosshair(mouse.x, mouse.y, '#fff');
    }
    c.restore();
    c.save(); c.scale(HK, HK); hud(); c.restore();
  }
  function crosshair(hx, hy, col) {
    c.strokeStyle = col || '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(hx, hy, 7, 0, 7);
    c.moveTo(hx - 12, hy); c.lineTo(hx - 4, hy); c.moveTo(hx + 4, hy); c.lineTo(hx + 12, hy); c.moveTo(hx, hy - 12); c.lineTo(hx, hy - 4); c.moveTo(hx, hy + 4); c.lineTo(hx, hy + 12); c.stroke();
  }
  const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function panel(x, y, w, h, a) { c.fillStyle = 'rgba(15,10,22,' + (a || .78) + ')'; c.fillRect(x, y, w, h); }
  function rr(x, y, w, h, r, fill, stroke) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); } }
  function players() { return allPlayers().slice().sort((a, b) => ((match && match.wins[b.id]) || 0) - ((match && match.wins[a.id]) || 0) || b.k - a.k); }
  function hud() {
    const ps = players();
    // horní pruh
    panel(0, 0, HW, 30);
    c.textAlign = 'left'; c.font = '700 12px Rubik,sans-serif';
    let left = '';
    if (!match) left = waitingMap ? 'Stahuji mapu…' : 'Čekám na hostitele…';
    else if (match.ph === 'ready') left = 'Připravte se';
    else if (match.ph === 'buy') left = 'Nákup ' + fmt(match.t);
    else if (match.ph === 'fight') left = fmt(match.t);
    else left = 'Konec kola';
    c.fillStyle = match && (match.ph === 'buy' || match.ph === 'ready') ? '#ffd23f' : '#fff'; c.fillText(left, 10, 19);
    const lw = c.measureText(left).width;
    c.font = '400 12px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
    if (match) c.fillText('Kolo ' + match.r + ' · do ' + match.winsTo + ' výher', 20 + lw, 19);
    // pilulky hráčů
    c.font = '700 11px Rubik,sans-serif';
    const pills = ps.map(p => { const wins = (match && match.wins[p.id]) || 0; return { p, wins, w: 24 + c.measureText(p.name).width + (wins ? 8 + wins * 7 : 0) }; });
    let total = pills.reduce((a, q) => a + q.w + 5, 0), px = Math.max(200, HW / 2 - total / 2);
    for (const q of pills) {
      const p = q.p, dead = match && match.ph === 'fight' && (!p.alive || !inRound(p));
      rr(px, 4, q.w, 22, 5, p === me ? 'rgba(74,163,255,.25)' : 'rgba(255,255,255,.07)');
      c.fillStyle = dead ? '#6b5a85' : p.col; c.fillRect(px + 7, 11, 8, 8);
      c.fillStyle = dead ? '#7d6f92' : '#f3e9ff'; c.textAlign = 'left'; c.fillText(p.name, px + 19, 19);
      const nw = c.measureText(p.name).width;
      if (dead) { c.fillStyle = '#7d6f92'; c.fillRect(px + 18, 15, nw + 2, 1); }
      for (let i = 0; i < q.wins; i++) { c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(px + 27 + nw + i * 7, 15, 2.6, 0, 7); c.fill(); }
      if (match && match.ph === 'fight' && !dead) { c.fillStyle = '#3b2a52'; c.fillRect(px + 6, 23, q.w - 12, 2); c.fillStyle = p.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(px + 6, 23, (q.w - 12) * clamp(p.hp, 0, 100) / 100, 2); }
      if (match && (match.ph === 'ready' || match.ph === 'buy')) { c.fillStyle = isReady(p) ? '#7ff0b0' : '#6b5a85'; c.beginPath(); c.arc(px + q.w - 6, 7, 2.5, 0, 7); c.fill(); }
      px += q.w + 5;
    }
    c.textAlign = 'right'; c.font = '400 12px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
    if (match) {
      if (match.ph === 'fight') { const part = ps.filter(inRound); c.fillText('naživu ' + part.filter(p => p.alive).length + '/' + part.length, HW - 10, 19); }
      else if (match.ph === 'ready' || match.ph === 'buy') c.fillText('připraveno ' + ps.filter(isReady).length + '/' + ps.length, HW - 10, 19);
    }
    // kill feed
    c.font = '700 11px Rubik,sans-serif';
    feed.forEach((f, i) => { c.globalAlpha = Math.min(1, f.t); const w = c.measureText(f.txt).width; panel(HW - w - 20, 36 + i * 20, w + 12, 17, .7); c.fillStyle = '#fff'; c.fillText(f.txt, HW - 14, 48 + i * 20); c.globalAlpha = 1; });
    if (!me || !match) return;
    const hl = humansLocal();
    hl.forEach((p, i) => statusPanel(p, i === 1));
    if (match.ph === 'fight' && hl.length && hl.every(p => !p.alive)) { c.textAlign = 'center'; panel(HW / 2 - 190, 40, 380, 28, .7); c.fillStyle = '#fff'; c.font = '700 13px Rubik,sans-serif'; c.fillText((hl.length > 1 ? 'Jste' : 'Jsi') + ' mimo hru · sledování do konce kola', HW / 2, 59); }
    if (match.ph === 'ready') readyOverlay(ps);
    if (match.ph === 'over') endOverlay(ps);
    else {
      if (match.ph === 'end') endBanner();
      if (I.act('scores')) table(ps, HW / 2 - 230, 80, 460);
    }
  }
  function statusPanel(p, right) {
    const g = gunOf(p);
    const ammo = g === p.prim && p.slot === 'prim' ? p.primAmmo : (g === 'pistol' ? '∞' : p.secAmmo);
    c.font = '700 12px Rubik,sans-serif';
    const gtxt = GUNS[g].n + ' ' + ammo, gw = c.measureText(gtxt).width;
    c.font = '800 13px Rubik,sans-serif'; const mw = c.measureText('$' + p.money).width;
    const bw = 196 + gw + mw + 6, x0 = right ? HW - 8 - bw : 8;
    panel(x0, HH - 40, bw, 32);
    c.fillStyle = p.col; c.fillRect(x0, HH - 40, 3, 32);
    const X = v => x0 + v - 8;
    if (!p.alive) { c.textAlign = 'left'; c.fillStyle = '#b3a6c6'; c.font = '700 12px Rubik,sans-serif'; c.fillText(p.name + ' · mimo hru', X(16), HH - 20); return; }
    c.fillStyle = '#3b2a52'; c.fillRect(X(16), HH - 33, 90, 7); c.fillStyle = p.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(X(16), HH - 33, 90 * Math.max(0, p.hp) / 100, 7);
    c.fillStyle = '#3b2a52'; c.fillRect(X(16), HH - 23, 90, 4); c.fillStyle = '#4aa3ff'; c.fillRect(X(16), HH - 23, 90 * Math.min(100, p.armor) / 100, 4);
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '800 11px Rubik,sans-serif'; c.fillText(Math.max(0, Math.ceil(p.hp)) + '', X(112), HH - 22);
    c.font = '700 12px Rubik,sans-serif'; c.fillText(gtxt, X(140), HH - 20);
    c.fillStyle = '#9be15d'; c.fillText('G ×' + p.nades, X(150) + gw, HH - 20);
    c.fillStyle = '#ffd23f'; c.font = '800 13px Rubik,sans-serif'; c.fillText('$' + p.money, X(196) + gw, HH - 20);
    const buffs = [p.buffs.dmg > 0 ? '2× poškození ' + Math.ceil(p.buffs.dmg) : '', p.buffs.speed > 0 ? 'rychlost ' + Math.ceil(p.buffs.speed) : ''].filter(Boolean).join(' · ');
    if (buffs) { c.fillStyle = '#ff9b6a'; c.font = '700 11px Rubik,sans-serif'; c.fillText(buffs, x0 + 4, HH - 48); }
  }
  function readyOverlay(ps) {
    c.fillStyle = 'rgba(10,6,16,.55)'; c.fillRect(0, 30, HW, HH - 30);
    const w = 560, x = HW / 2 - w / 2;
    c.font = '700 13px Rubik,sans-serif';
    const rows = []; let row = [], rw = 0;
    for (const p of ps) { const t = p.name + (isReady(p) ? ' ✓' : ' · čeká'), cw = c.measureText(t).width + 34; if (rw + cw > w - 40 && row.length) { rows.push(row); row = []; rw = 0; } row.push({ p, t, cw }); rw += cw + 8; }
    if (row.length) rows.push(row);
    const h = 200 + rows.length * 34, y = HH / 2 - h / 2;
    rr(x, y, w, h, 16, '#241833', '#3b2a52');
    c.textAlign = 'center'; c.fillStyle = '#b3a6c6'; c.font = '400 13px Rubik,sans-serif'; c.fillText('Kolo ' + match.r + ' · ' + lv.map.name, HW / 2, y + 30);
    c.fillStyle = '#f3e9ff'; c.font = '20px "Press Start 2P",monospace'; c.fillText('Připravte se', HW / 2, y + 64);
    c.font = '400 14px Rubik,sans-serif'; c.fillStyle = '#d8cce8'; c.fillText('Nikdo se nehýbe, dokud nejsou všichni připravení. Pak se otevře obchod.', HW / 2, y + 90);
    let yy = y + 108;
    c.font = '700 13px Rubik,sans-serif';
    for (const r of rows) {
      let tw = r.reduce((a, q) => a + q.cw + 8, -8), xx = HW / 2 - tw / 2;
      for (const q of r) {
        const ok = isReady(q.p);
        rr(xx, yy, q.cw, 26, 13, ok ? '#1f4a3a' : '#3b2a52', ok ? null : (q.p === me ? '#ffd23f' : null));
        c.fillStyle = q.p.col; c.fillRect(xx + 10, yy + 9, 9, 9);
        c.fillStyle = '#f3e9ff'; c.textAlign = 'left'; c.fillText(q.t, xx + 25, yy + 18);
        xx += q.cw + 8;
      }
      yy += 34;
    }
    const hl = humansLocal();
    const key = hl.length > 1 ? hl.map(p => I.key('ready', p.pl || 0)).join(' / ') : I.key('ready', 0);
    const ready = hl.length > 0 && hl.every(isReady);
    c.font = '18px "Press Start 2P",monospace'; const kw = Math.max(48, c.measureText(key).width + 26);
    const label = ready ? (hl.length > 1 ? 'Jste připravení, čekáme na ostatní' : 'Jsi připravený, čekáme na ostatní') : (hl.length > 1 ? 'Každý stiskne svou klávesu, až bude připravený' : 'Stiskni, až budeš připravený');
    c.font = '800 16px Rubik,sans-serif'; const lw2 = c.measureText(label).width;
    const tx = HW / 2 - (kw + 14 + lw2) / 2;
    rr(tx, yy + 6, kw, 42, 8, ready ? '#1f4a3a' : '#ffd23f');
    c.fillStyle = ready ? '#7ff0b0' : '#160f1f'; c.textAlign = 'center'; c.font = '18px "Press Start 2P",monospace'; c.fillText(key, tx + kw / 2, yy + 35);
    c.fillStyle = '#f3e9ff'; c.textAlign = 'left'; c.font = '800 16px Rubik,sans-serif'; c.fillText(label, tx + kw + 14, yy + 33);
    c.textAlign = 'center'; c.font = '400 12px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
    c.fillText('Boti potvrzují sami' + (match.t < 25 ? ' · automaticky za ' + Math.ceil(match.t) + ' s' : ''), HW / 2, yy + 68);
  }
  function table(ps, x, y, w) {
    const h = 44 + ps.length * 28;
    rr(x, y, w, h, 12, '#1d1329');
    c.font = '400 12px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
    c.textAlign = 'left'; c.fillText('Hráč', x + 14, y + 24); c.fillText('Výhry (do ' + match.winsTo + ')', x + w - 230, y + 24);
    c.textAlign = 'right'; c.fillText('Zabití', x + w - 70, y + 24); c.fillText('Smrti', x + w - 14, y + 24);
    ps.forEach((p, i) => {
      const yy = y + 50 + i * 28, wins = (match.wins[p.id]) || 0;
      if (match.win && match.win.id === p.id) { c.fillStyle = 'rgba(74,163,255,.16)'; c.fillRect(x + 6, yy - 18, w - 12, 26); }
      c.fillStyle = p.col; c.fillRect(x + 14, yy - 10, 10, 10);
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = (p === me ? '800' : '500') + ' 13px Rubik,sans-serif'; c.fillText(p.name + (p.bot ? ' (bot)' : ''), x + 32, yy);
      for (let k = 0; k < Math.min(match.winsTo, 10); k++) { c.beginPath(); c.arc(x + w - 224 + k * 16, yy - 5, 6, 0, 7); if (k < wins) { c.fillStyle = p.col; c.fill(); } else { c.strokeStyle = '#4a3a60'; c.lineWidth = 2; c.stroke(); } }
      c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = '500 13px Rubik,sans-serif'; c.fillText(String(p.k), x + w - 70, yy); c.fillText(String(p.d), x + w - 14, yy);
    });
    return h;
  }
  function endBanner() {
    const title = match.win ? match.win.name + ' vyhrává kolo ' + match.r : 'Kolo ' + match.r + ' bez vítěze';
    const sub = (match.win ? 'vítěz +$' + E.win + ', ostatní +$' + E.lose : 'všichni +$' + E.lose) + ' · další kolo za ' + Math.ceil(match.t) + ' s · Tab: skóre';
    c.font = '700 16px Rubik,sans-serif'; const tw = c.measureText(title).width;
    c.font = '400 12px Rubik,sans-serif'; const sw = c.measureText(sub).width;
    const w = Math.max(tw, sw) + 40, x = HW / 2 - w / 2, y = 40;
    rr(x, y, w, 50, 10, 'rgba(36,24,51,.88)', match.win ? match.win.col : '#3b2a52');
    c.textAlign = 'center'; c.fillStyle = match.win ? match.win.col : '#fff'; c.font = '700 16px Rubik,sans-serif';
    c.fillText(title, HW / 2, y + 22);
    c.fillStyle = '#d8cce8'; c.font = '400 12px Rubik,sans-serif'; c.fillText(sub, HW / 2, y + 40);
  }
  function endOverlay(ps) {
    c.fillStyle = 'rgba(10,6,16,.6)'; c.fillRect(0, 30, HW, HH - 30);
    const w = 620, x = HW / 2 - w / 2, th = 44 + ps.length * 28, h = 130 + th + 50, y = Math.max(40, HH / 2 - h / 2);
    rr(x, y, w, h, 16, '#241833', '#3b2a52');
    const over = match.ph === 'over';
    c.textAlign = 'center'; c.fillStyle = '#b3a6c6'; c.font = '400 13px Rubik,sans-serif';
    c.fillText(over ? 'Konec zápasu' : 'Kolo ' + match.r + (match.win ? ' · přežil poslední' : ''), HW / 2, y + 30);
    c.font = '20px "Press Start 2P",monospace'; c.fillStyle = match.win ? match.win.col : '#fff';
    c.fillText(match.win ? match.win.name + (over ? ' vyhrává zápas!' : ' vyhrává kolo') : 'Kolo bez vítěze', HW / 2, y + 66);
    c.font = '400 14px Rubik,sans-serif'; c.fillStyle = '#d8cce8';
    if (!over) c.fillText('Vítěz dostane $' + E.win + ', ostatní $' + E.lose + '.', HW / 2, y + 94);
    table(ps, x + 20, y + 112, w - 40);
    c.textAlign = 'left'; c.font = '400 14px Rubik,sans-serif'; c.fillStyle = '#d8cce8';
    c.fillText(over ? 'Zpět do lobby za ' + Math.ceil(match.t) + ' s' : 'Další kolo za ' + Math.ceil(match.t) + ' s', x + 24, y + h - 20);
  }

  // ---------- smyčka ----------
  let acc = 0, last = now(), uiTick = 0, lastTick = 0;
  function frame(t) {
    const dt = Math.min(.1, (t - last) / 1000); last = t;
    if (mode === 'play' && lv) {
      if (quitOpen && !online) acc = 0;
      else { acc += dt; while (acc >= STEP) { update(STEP); acc -= STEP; } }
      sendState(); I.edges.clear();
      uiTick += dt; if (uiTick > .1) { uiTick = 0; renderShops(); }
      if (match && match.ph === 'buy' && match.t < 3.5 && Math.ceil(match.t) !== lastTick) { lastTick = Math.ceil(match.t); AU.sfx('tick'); }
    } else {
      update(dt); sendState();
      uiTick += dt; if (uiTick > .25) { uiTick = 0; renderLobby(); }
    }
    render();
    requestAnimationFrame(frame);
  }
  // ---------- lobby ----------
  const elPlayers = $('players'), elMaps = $('mapGrid'), elWins = $('winsSeg'), chkRot = $('chkRot'), st = $('st');
  const setStatus = t => { st.textContent = t; };
  const isHost = () => !online || (net && net.host);
  // na mapě jsou nejvýš 4 hráči: boti doplní jen volná místa po lidech
  function humanCount() { return 1 + (cfg.local2 ? 1 : 0) + (online ? lobbyPeers.filter(p => p.id !== meCfg.id).length : 0); }
  function activeBots() { return cfg.bots.slice(0, Math.max(0, MAX_PLAYERS - humanCount())); }
  function lobbyList() {
    const list = [{ id: meCfg.id, name: meCfg.name, col: meCfg.col, look: meCfg.look, bot: false, ready: lobbyReady, me: true, local: 0, editable: true, role: (online ? (net && net.host ? 'Ty · hostitel' : 'Ty') : 'Ty') + (cfg.local2 && isHost() ? ' · hráč 1' : '') }];
    if (cfg.local2 && isHost()) list.push({ id: cfg.local2.id, name: cfg.local2.name, col: cfg.local2.col, look: cfg.local2.look, bot: false, ready: lobbyReady2, local: 1, editable: true, role: 'Hráč 2 · tento počítač', removable: true });
    if (online) for (const p of lobbyPeers) if (p.id !== meCfg.id) list.push({ id: p.id, name: p.n, col: p.c, look: p.lk, bot: false, ready: p.lr || p.inGame, editable: false, role: p.host ? 'Hostitel' : 'Kamarád online' });
    const bots = isHost() ? activeBots() : (hostL && Array.isArray(hostL.bots) ? hostL.bots.slice(0, MAX_PLAYERS).map(b => ({ id: String(b.id), name: String(b.n || 'Bot').slice(0, 14), col: safeCol(b.c), look: FS.safeLook(b.lk), lv: BOTSKILL[b.lv] ? b.lv : 'normal', h: !!b.h, r: !!b.r })) : []);
    for (const b of bots) {
      if (!isHost() && hostL && b.h) { list.push({ id: b.id, name: b.name, col: b.col, look: b.look, bot: false, ready: !!b.r, editable: false, role: 'Hostitel · hráč 2' }); continue; }
      list.push({ id: b.id, name: b.name, col: b.col, look: b.look, bot: true, lv: b.lv, ready: true, editable: isHost(), role: 'Bot', removable: true });
    }
    return list;
  }
  let lastLobbyHtml = '';
  function renderLobby(force) {
    if (mode !== 'lobby') return;
    const list = lobbyList(), host = isHost();
    const lvName = id => (LEVELS.find(l => l[0] === id) || LEVELS[1])[1];
    const badgeOf = p => p.local !== undefined
      ? '<button type="button" class="badge' + (p.ready ? ' ok' : '') + '" data-ready="' + p.local + '">' + (p.ready ? 'Připraven ✓' : 'Připraven? (' + esc(I.key('ready', p.local)) + ')') + '</button>'
      : '<span class="badge' + (p.ready ? ' ok' : '') + '">' + (p.ready ? 'Připraven' : 'Čeká') + '</span>';
    // 4 místa na mapě: karty hráčů a volná místa
    let html = '<div class="slots">' + list.slice(0, MAX_PLAYERS).map((p, i) => {
      const open = openId === p.id && p.editable;
      return '<div class="slot' + (open ? ' open' : '') + '" style="--pc:' + esc(p.col) + '">' +
        '<button type="button" class="slot-main" data-open="' + esc(p.id) + '"' + (p.editable ? '' : ' disabled') + '>' +
        '<span class="slot-no">' + (i + 1) + '</span><span class="fig big" data-fig="' + esc(p.col) + '|' + p.look + '|3"></span>' +
        '<span class="slot-info"><span class="pl-name">' + esc(p.name) + '</span><span class="pl-sub">' + esc(p.role) + '</span>' +
        '<span class="pl-sub">' + FS.lookName(p.look) + (p.bot ? ' · ' + lvName(p.lv) : '') + '</span>' +
        (p.editable ? '<span class="slot-edit">' + (open ? 'Zavřít úpravy' : 'Upravit') + '</span>' : '') + '</span></button>' +
        '<div class="slot-badge">' + badgeOf(p) + '</div></div>';
    }).join('');
    for (let i = list.length; i < MAX_PLAYERS; i++) {
      html += '<div class="slot empty"><span class="slot-no">' + (i + 1) + '</span><span class="empty-t">Volné místo</span>' +
        (host ? '<div class="empty-btns"><button type="button" class="btn sec" data-add="bot">+ Bot</button>' + (!cfg.local2 ? '<button type="button" class="btn sec" data-add="local">+ Hráč 2 na tomto počítači</button>' : '') + '</div>' : '<span class="pl-sub">Čeká na kamaráda</span>') + '</div>';
    }
    html += '</div>';
    const op = list.find(p => p.id === openId && p.editable);
    if (op) {
      const p = op;
      let h = '<div class="pl-edit" style="--pc:' + esc(p.col) + '"><div class="edit-title">Upravuješ: <b>' + esc(p.name) + '</b><button type="button" class="linkbtn" data-open="' + esc(p.id) + '">Hotovo</button></div>' +
        '<label>Jméno<input type="text" maxlength="14" data-name="' + esc(p.id) + '" value="' + esc(p.name) + '"></label>' +
        '<div class="fld">Barva<div class="sw">' + FS.COLORS.map(col => '<button type="button" data-col="' + col + '" data-for="' + esc(p.id) + '" style="background:' + col + '" aria-label="Barva ' + col + '" aria-pressed="' + (col === p.col) + '"></button>').join('') + '</div></div>' +
        '<div class="fld full">Vzhled<div class="looks">' + FS.LOOKS.map(l => '<button type="button" data-look="' + l.id + '" data-for="' + esc(p.id) + '" aria-pressed="' + (l.id === p.look) + '"><span data-fig="' + esc(p.col) + '|' + l.id + '|1.5"></span>' + l.n + '</button>').join('') + '</div></div>';
      if (p.bot) h += '<div class="fld">Úroveň bota<div class="seg">' + LEVELS.map(([id, n]) => '<button type="button" data-lv="' + id + '" data-for="' + esc(p.id) + '" aria-pressed="' + (id === p.lv) + '">' + n + '</button>').join('') + '</div></div>';
      if (p.local !== undefined) h += '<div class="fld full"><span class="khead">Ovládání <span>klikni na klávesu a stiskni novou · Esc zruší · Backspace vymaže</span><button type="button" class="linkbtn" data-kreset="' + p.local + '">Výchozí</button></span>' + I.inlineHtml(p.local) + '</div>';
      if (p.removable) h += '<div class="fld"><span>&nbsp;</span><button type="button" class="btn sec" data-rm="' + esc(p.id) + '">' + (p.bot ? 'Odebrat bota' : 'Odebrat hráče 2') + '</button></div>';
      html += h + '</div>';
    }
    if (force || html !== lastLobbyHtml) {
      lastLobbyHtml = html; elPlayers.innerHTML = html;
      for (const el of elPlayers.querySelectorAll('[data-fig]')) { const [col, look, s] = el.dataset.fig.split('|'); el.appendChild(FS.figureCanvas(col, look, +s)); }
    }
    $('plTitle').textContent = 'Hráči ' + list.length + '/' + MAX_PLAYERS;
    $('bAddBot').hidden = !host || list.length >= MAX_PLAYERS;
    $('bAddLocal').hidden = !host || !!cfg.local2 || humanCount() >= MAX_PLAYERS;
    I.names = [meCfg.name, cfg.local2 ? cfg.local2.name : 'Hráč 2'];
    // mapa a pravidla
    const curMap = host ? cfg.map : (hostL && hostL.map) || '';
    const mapKey = allMaps().map(m => m.id).join(',') + '|' + curMap + '|' + host;
    if (force || elMaps.dataset.key !== mapKey) {
      elMaps.dataset.key = mapKey;
      const maps = allMaps();
      const known = maps.some(m => m.id === curMap);
      elMaps.innerHTML = maps.map(m => '<button type="button" data-map="' + esc(m.id) + '" aria-pressed="' + (m.id === curMap) + '"' + (host ? '' : ' disabled') + '><span data-thumb="' + esc(m.id) + '"></span><span>' + esc(m.name) + '</span></button>').join('') +
        (!known && hostL ? '<button type="button" aria-pressed="true" disabled><span>' + esc(String(hostL.mn || 'Mapa hostitele')) + '</span></button>' : '');
      for (const el of elMaps.querySelectorAll('[data-thumb]')) { const m = maps.find(x => x.id === el.dataset.thumb); if (m) el.replaceWith(thumb(m)); }
    }
    const wins = host ? cfg.wins : (hostL && hostL.wins) || 5;
    const winKey = wins + '|' + host;
    if (force || elWins.dataset.key !== winKey) { elWins.dataset.key = winKey; elWins.innerHTML = [3, 5, 7, 10].map(n => '<button type="button" data-wins="' + n + '" aria-pressed="' + (n === wins) + '"' + (host ? '' : ' disabled') + '>' + n + ' kol</button>').join(''); }
    chkRot.checked = host ? cfg.rot : !!(hostL && hostL.rot); chkRot.disabled = !host;
    // spodní lišta
    const humans = list.filter(p => !p.bot), readyN = list.filter(p => p.ready).length, allR = humans.every(p => p.ready);
    $('readySum').textContent = allR ? 'Všichni jsou připravení' : 'Připraveno ' + readyN + ' z ' + list.length;
    $('readyHint').textContent = host ? (allR ? 'Můžeš spustit zápas.' : 'Zápas půjde spustit, až budou všichni připravení.') : 'Zápas spustí hostitel, až budou všichni připravení.';
    const bReady = $('bReady');
    bReady.textContent = (lobbyReady ? 'Připraven ✓' : 'Jsem připraven') + ' (' + I.key('ready', 0) + ')';
    bReady.classList.toggle('on', lobbyReady);
    const bStart = $('bStart'); bStart.hidden = !host; bStart.disabled = !allR || list.length < 2;
    $('roomOff').hidden = online; $('roomOn').hidden = !online;
    if (online) { $('roomCode').textContent = roomCode.toUpperCase(); $('roomRole').textContent = net ? (net.host ? 'Jsi hostitel' : 'Připojen') : 'Přepojuji…'; }
  }
  const thumbCache = new Map();
  function thumb(m) {
    const key = hashMap(m);
    let src = thumbCache.get(key);
    if (!src) {
      const l = new FS.Level(m), tw = 192, th = 108, cvT = document.createElement('canvas'); cvT.width = tw; cvT.height = th;
      const b = cvT.getContext('2d'), sc = Math.min(tw / l.pw, th / l.ph);
      b.fillStyle = l.theme.sky[1]; b.fillRect(0, 0, tw, th);
      b.drawImage(l.renderTiles(document), (tw - l.pw * sc) / 2, (th - l.ph * sc) / 2, l.pw * sc, l.ph * sc);
      b.drawImage(l.renderWater(document), (tw - l.pw * sc) / 2, (th - l.ph * sc) / 2, l.pw * sc, l.ph * sc);
      src = cvT; thumbCache.set(key, src);
    }
    const out = document.createElement('canvas'); out.width = src.width; out.height = src.height; out.getContext('2d').drawImage(src, 0, 0);
    return out;
  }
  function targetOf(id) { if (id === meCfg.id) return meCfg; if (cfg.local2 && cfg.local2.id === id) return cfg.local2; return cfg.bots.find(b => b.id === id); }
  I.onChange = () => renderLobby(true);
  elPlayers.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open !== undefined) {
      openId = openId === b.dataset.open ? null : b.dataset.open; renderLobby(true);
      const ed = elPlayers.querySelector('.pl-edit'); if (ed && ed.scrollIntoView) ed.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      else elPlayers.scrollTop = 0;
      return;
    }
    if (b.dataset.add) { $(b.dataset.add === 'bot' ? 'bAddBot' : 'bAddLocal').click(); return; }
    if (b.dataset.ka) { I.waiting = { pl: +b.dataset.kpl, a: b.dataset.ka, i: +b.dataset.ki }; renderLobby(true); return; }
    if (b.dataset.kreset !== undefined) { I.reset(+b.dataset.kreset); renderLobby(true); return; }
    if (b.dataset.ready !== undefined) { if (b.dataset.ready === '1') lobbyReady2 = !lobbyReady2; else lobbyReady = !lobbyReady; renderLobby(true); return; }
    const t = targetOf(b.dataset.for || b.dataset.rm); if (!t) return;
    if (b.dataset.col) t.col = b.dataset.col;
    else if (b.dataset.look) t.look = b.dataset.look;
    else if (b.dataset.lv) t.lv = b.dataset.lv;
    else if (b.dataset.rm) { if (t === cfg.local2) { cfg.local2 = null; lobbyReady2 = false; } else cfg.bots = cfg.bots.filter(x => x !== t); openId = null; }
    save(); renderLobby(true);
  });
  elPlayers.addEventListener('change', e => {
    const inp = e.target.closest('input[data-name]'); if (!inp) return;
    const t = targetOf(inp.dataset.name); if (!t) return;
    t.name = (inp.value.trim() || t.name).slice(0, 14); save(); renderLobby(true);
  });
  $('bAddBot').addEventListener('click', () => {
    if (!isHost() || lobbyList().length >= MAX_PLAYERS) return;
    const used = new Set(cfg.bots.map(b => b.name)), name = BOTNAMES.find(n => !used.has(n)) || 'Bot ' + (cfg.bots.length + 1);
    const usedC = new Set([meCfg.col, ...cfg.bots.map(b => b.col)]), col = FS.COLORS.find(x => !usedC.has(x)) || FS.COLORS[cfg.bots.length % 8];
    const b = { id: 'b' + uid(), name, col, look: FS.LOOKS[(cfg.bots.length + 1) % FS.LOOKS.length].id, lv: 'normal' };
    cfg.bots.push(b); openId = b.id; save(); renderLobby(true);
  });
  $('bAddLocal').addEventListener('click', () => {
    if (!isHost() || cfg.local2 || humanCount() >= MAX_PLAYERS) return;
    const usedC = new Set([meCfg.col, ...cfg.bots.map(b => b.col)]);
    cfg.local2 = { id: 'h2' + uid(), name: 'Hráč 2', col: FS.COLORS.find(x => !usedC.has(x)) || '#ff5a3c', look: 'kovboj' };
    openId = cfg.local2.id; lobbyReady2 = false; save(); renderLobby(true);
    setStatus('Hráč 2 hraje na šipkách: střelba ' + I.key('fire', 1) + ', míření ' + I.key('aimUp', 1) + ' ' + I.key('aimDown', 1) + ', připraven ' + I.key('ready', 1) + '. Klávesy změníš po kliknutí na hráče.');
  });
  elMaps.addEventListener('click', e => { const b = e.target.closest('button[data-map]'); if (b && isHost()) { cfg.map = b.dataset.map; save(); renderLobby(true); } });
  elWins.addEventListener('click', e => { const b = e.target.closest('button[data-wins]'); if (b && isHost()) { cfg.wins = +b.dataset.wins; save(); renderLobby(true); } });
  chkRot.addEventListener('change', () => { if (isHost()) { cfg.rot = chkRot.checked; save(); } });
  $('bReady').addEventListener('click', () => { lobbyReady = !lobbyReady; renderLobby(true); });
  $('bStart').addEventListener('click', () => {
    if (!isHost()) return;
    const list = lobbyList();
    if (!list.filter(p => !p.bot).every(p => p.ready)) { setStatus('Všichni hráči musí být připravení.'); return; }
    if (list.length < 2) { setStatus('Přidej aspoň jednoho bota nebo počkej na kamaráda.'); return; }
    setStatus(''); startMatch();
  });
  const codeI = $('code'); codeI.value = saved.code || '';
  $('bOn').addEventListener('click', async () => {
    roomCode = (codeI.value.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'arena').slice(0, 30); codeI.value = roomCode; save();
    $('bOn').disabled = true; setStatus('Připojuji…');
    online = true;
    try { await connect(); }
    catch (e) { online = false; $('bOn').disabled = false; const t = e && e.type || 'chyba'; setStatus(FS.Net.ERR[t] || ('Připojení se nepovedlo (' + t + '). Zkus to znovu.')); renderLobby(true); return; }
    $('bOn').disabled = false; lobbyReady = false; hostL = null;
    setStatus(net.host ? 'Místnost je založená. Pošli kamarádům kód ' + roomCode.toUpperCase() + '.' : 'Připojeno k hostiteli. Uprav si postavu a dej Připraven.');
    renderLobby(true);
  });
  $('bLeave').addEventListener('click', () => { leaveNet(); setStatus('Odpojeno. Hraješ s boty.'); renderLobby(true); });
  $('bCopy').addEventListener('click', () => { try { navigator.clipboard.writeText(roomCode); setStatus('Kód zkopírován.'); } catch (e) { setStatus('Kód: ' + roomCode); } });
  function leaveNet() { if (net) { net.leave(); net = null; } online = false; remotes.clear(); peerSeq.clear(); lobbyPeers = []; hostL = null; lobbyReady = false; }

  // nastavení zvuku, kláves a test připojení
  const musSel = $('musSel');
  musSel.innerHTML = '<option value="auto">Podle mapy (střídá se po kolech)</option><option value="random">Náhodně každé kolo</option>' +
    AU.TRACKS.filter(n => n !== 'menu').map(n => '<option value="' + n + '">' + esc(AU.NAMES[n] || n) + '</option>').join('');
  musSel.value = AU.pick;
  musSel.addEventListener('change', () => {
    AU.setPick(musSel.value); AU.init();
    // ukázka skladby hned v lobby, ve hře se přepne hned
    if (mode === 'play' && lv) AU.music(AU.trackFor(lv.theme.music, match ? match.r : 1));
    else if (musSel.value !== 'auto' && musSel.value !== 'random') AU.music(musSel.value);
    else AU.music(AU.trackFor('menu', menuVisits));
  });
  const mv = $('mv'), sv = $('sv'); mv.value = Math.round(AU.mv * 100); sv.value = Math.round(AU.sv * 100);
  mv.addEventListener('input', () => AU.setMusic(mv.value / 100)); sv.addEventListener('input', () => { AU.setSfx(sv.value / 100); AU.sfx('pickup'); });
  I.mount($('keyTabs'), $('keyRows'), $('helpKeys'));
  $('bKeyReset').addEventListener('click', () => I.reset(I.uiPl));
  const setEl = $('settings');
  const openSettings = () => { I.render(); setEl.hidden = false; $('bSetClose').focus(); };
  const closeSettings = () => { setEl.hidden = true; I.waiting = null; $('bSettings').focus(); };
  $('bSettings').addEventListener('click', openSettings);
  $('bSetClose').addEventListener('click', closeSettings);
  setEl.addEventListener('click', e => { if (e.target === setEl) closeSettings(); });
  function toggleFS() {
    try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { setStatus('Celá obrazovka tady nejde.'); }
  }
  for (const b of document.querySelectorAll('.fsbtn')) b.addEventListener('click', toggleFS);
  document.addEventListener('fullscreenchange', () => { for (const b of document.querySelectorAll('.fsbtn')) b.textContent = document.fullscreenElement ? 'Ukončit celou obrazovku' : 'Celá obrazovka'; });
  const diagEl = $('diag');
  $('bDiag').addEventListener('click', async e => { e.target.disabled = true; diagEl.hidden = false; await FS.Net.diagnose(t => { diagEl.textContent = t; }); e.target.disabled = false; });

  // klávesy
  I.onKey = e => {
    if (mode === 'play' && quitOpen) {
      if (e.code === 'Escape') closeQuit();
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault && e.preventDefault(); closeQuit(); leaveMatch(); }
      return;
    }
    if (mode !== 'play') {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' && e.target.id === 'code' && e.key === 'Enter') { $('bOn').click(); return; }
      if (!setEl.hidden && e.code === 'Escape' && !I.waiting) { closeSettings(); return; }
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || I.waiting || !setEl.hidden) return;
      if (I.binds[0].ready.includes(e.code)) { e.preventDefault && e.preventDefault(); lobbyReady = !lobbyReady; renderLobby(true); }
      else if (cfg.local2 && isHost() && I.binds[1].ready.includes(e.code)) { e.preventDefault && e.preventDefault(); lobbyReady2 = !lobbyReady2; renderLobby(true); }
      return;
    }
    if (e.code === 'Escape') { if (shopOpenFor(me)) { if (me.sh.stage === 'item') shopKeyPress(me, 0); else { me.sh.open = false; renderShops(true); } } else openQuit(); return; }
    if (shopOpenFor(me) && e.code === 'Backspace') { shopKeyPress(me, 0); return; }
    const dg = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (dg && shopOpenFor(me)) shopKeyPress(me, +dg[1]);
  };
  const quitEl = $('quit');
  function openQuit() { quitOpen = true; quitEl.hidden = false; I.clear(); mouse.down = false; $('bQuitYes').focus(); $('quitNote').textContent = online ? 'Online hra mezitím běží dál.' : 'Hra je pozastavená.'; }
  function closeQuit() { quitOpen = false; quitEl.hidden = true; I.clear(); cv.focus(); }
  $('bQuitYes').addEventListener('click', () => { closeQuit(); leaveMatch(); });
  $('bQuitNo').addEventListener('click', closeQuit);
  function leaveMatch() {
    quitOpen = false; quitEl.hidden = true;
    // Esc: offline i hostitel ukončí zápas, klient se odpojí
    if (online && net && !net.host) leaveNet();
    match = null; locals = []; me = null; toLobby();
  }
  function mpos(e) { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * cv.width / r.width; mouse.y = (e.clientY - r.top) * cv.height / r.height - OFF; }
  cv.addEventListener('mousemove', e => { const ox = mouse.x, oy = mouse.y; mpos(e); if (Math.hypot(mouse.x - ox, mouse.y - oy) > 4) kbAim = false; });
  cv.addEventListener('mousedown', e => { if (e.button === 0) { mpos(e); mouse.down = true; kbAim = false; e.preventDefault(); } });
  addEventListener('mouseup', () => { mouse.down = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.tabIndex = 0;

  // Test mapy z editoru: index.html#test
  if (location.hash === '#test') {
    try {
      const m = JSON.parse(localStorage.getItem('prestrelka-test') || 'null');
      if (m) {
        testMap = m; cfg.map = '__test';
        document.querySelectorAll('a[href="editor.html"]').forEach(a => { a.href = 'editor.html#posledni'; a.textContent = 'Zpět do editoru'; });
        setStatus('Testuješ mapu z editoru: „' + FS.normalizeMap(m).name + '“. Klikni na Spustit zápas.');
      }
    } catch (e) {}
  }
  if (!allMaps().some(m => m.id === cfg.map)) cfg.map = allMaps()[0].id;
  addEventListener('storage', e => { if (e.key === 'prestrelka-maps') renderLobby(true); });
  AU.music('menu');
  renderLobby(true);
  requestAnimationFrame(frame);

  // pro testy
  FS._game = { get locals() { return locals; }, get remotes() { return remotes; }, get match() { return match; }, get net() { return net; }, get me() { return me; }, get lv() { return lv; }, get items() { return items; }, get drops() { return drops; }, get mode() { return mode; },
    cfg, meCfg, update, buy, startMatch, toLobby, loadMap, toggleReady, shopKeyPress, renderLobby, lobbyList, setLobbyReady2: v => { lobbyReady2 = v; },
    step: dt => { update(dt); sendState(); }, setLobbyReady: v => { lobbyReady = v; } };
})(window.FS);
