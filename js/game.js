// Přátelská přestřelka – hlavní herní logika
(function (FS) {
  const T = FS.T, STEP = FS.STEP, GUNS = FS.GUNS, I = FS.Input, AU = FS.Audio, E = FS.ECON;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), c = cv.getContext('2d'), stage = $('stage');
  const now = () => performance.now();
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const safeCol = v => FS.COLORS.includes(v) ? v : '#bbbbbb';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const BOTNAMES = ['Bota', 'Rambo', 'Kulka', 'Šrapnel', 'Pepa', 'Ťuťu', 'Bum', 'Zoufalec'];
  const HW = 960;                       // šířka rozhraní (HUD) v „virtuálních“ pixelech
  let W = 960, H = 528, HK = 1, HH = 528; // velikost mapy na plátně a měřítko HUD

  // ---------- stav ----------
  let lv = null, tilesCv = null, bgCv = null, waterCv = null, mapHash = '';
  let mode = 'menu', online = false, net = null, roomCode = '', waitingMap = false;
  let settings = { map: 'tovarna', bots: 3, limit: 10, time: 120, rotate: false };
  let match = null, seenR = -1, seenPh = null;
  let locals = [], me = null;
  const remotes = new Map(), peerSeq = new Map();
  let bullets = [], parts = [], feed = [], pops = [], evq = [], seq = 0, shake = 0, lastMd = 0;
  let items = [], itemSeq = 0, itemTimer = 0, drops = [], dropSeq = 0;
  const hiddenItems = new Map();
  const mouse = { x: 480, y: 264, down: false };
  let kbAim = false, shopOpen = false, shopCat = null, testMode = false;

  function hashMap(m) { let h = 0; const s = m.id + m.theme + m.w + 'x' + m.h + m.tiles.join('|'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function loadMap(m) {
    m = FS.normalizeMap(m);
    lv = new FS.Level(m); lv.mapObj = m;
    W = lv.pw; H = lv.ph; HK = W / HW; HH = H / HK;
    cv.width = W; cv.height = H;
    stage.style.setProperty('--ar', (W / H).toFixed(4));
    tilesCv = lv.renderTiles(document); waterCv = lv.renderWater(document); bgCv = FS.renderBackground(document, lv.theme, W, H);
    mapHash = hashMap(m); bullets = []; items = []; drops = []; hiddenItems.clear();
    if (mode === 'play') AU.music(lv.theme.music);
  }

  function mkPlayer(o) {
    return Object.assign({ id: uid(), name: 'Hráč', col: '#ff5a3c', x: 0, y: 0, vx: 0, vy: 0, w: 14, h: 24, onG: false, aim: 0, hp: 100, armor: 0, alive: false, resp: 0, inv: 0,
      slot: 'sec', prim: null, primAmmo: 0, sec: 'pistol', secAmmo: Infinity, bought: null, secBought: null, armorMax: 0, nadeBuy: 0, nades: 0, boots: false,
      buffs: { speed: 0, dmg: 0 }, cool: 0, k: 0, d: 0, r: 0, drop: 0, flash: 0, mf: 0, wet: false,
      auth: true, bot: false, money: E.start, face: 1, elev: 0, th: 0, dir: 0, err: 0, lastBy: null, lastHitT: 0, paid: 0 }, o);
  }
  const gunOf = p => p.slot === 'prim' && p.prim ? p.prim : p.sec;
  const fighting = () => !!match && match.ph === 'fight';
  const allPlayers = () => locals.concat([...remotes.values()]);
  function byId(id) { for (const p of locals) if (p.id === id) return p; for (const p of remotes.values()) if (p.id === id) return p; return null; }
  function vol(x, y) { if (!me || !me.alive) return .7; return clamp(1.1 - Math.hypot(x - me.x, y - me.y) / 900, .15, 1); }

  function respawn(p) {
    const others = allPlayers().filter(o => o !== p && o.alive);
    const sc = lv.spawns.map(s => ({ s, d: others.length ? Math.min(...others.map(o => Math.hypot(o.x - s.x, o.y - s.y))) : Math.random() * 999 }));
    sc.sort((a, b) => b.d - a.d);
    const s = sc[Math.floor(Math.random() * Math.min(3, sc.length))].s;
    const sec = p.secBought || 'pistol';
    Object.assign(p, { x: s.x, y: s.y, vx: 0, vy: 0, hp: 100, armor: p.armorMax, alive: true, inv: fighting() ? 1.2 : 0,
      prim: p.bought, primAmmo: p.bought ? GUNS[p.bought].ammo : 0, sec, secAmmo: GUNS[sec].ammo, slot: p.bought ? 'prim' : 'sec',
      nades: p.nadeBuy, cool: .25, lastBy: null, buffs: { speed: 0, dmg: 0 } });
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
  function addFeed(k, v, self) { feed.unshift({ t: 4.5, txt: self ? v + ' se odpravil' : k + ' ✕ ' + v }); feed.length = Math.min(feed.length, 5); }
  function credit(k) { if (k && k.auth && fighting()) k.k++; }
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
    p.alive = false; p.hp = 0; p.resp = 2.5;
    if (fighting()) p.d++;
    burst(p.x, p.y - 12, p.col, 26, 320); burst(p.x, p.y - 12, '#b3122e', 18, 260);
    AU.sfx('die', vol(p.x, p.y) * .8);
    const k = byId(by), self = by === p.id; addFeed(k ? k.name : '?', p.name, self);
    let di = null;
    if (!self) { credit(k); if (fighting()) { di = p.id + '.' + (++dropSeq); spawnDrop(di, p.x, p.y, E.drop); } }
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
    if (m > 1) ev.m = m;
    if (p !== me) ev.o = p.id;
    emitEv(ev);
  }
  function fire(p) {
    const g = gunOf(p), d = GUNS[g]; p.cool = d.rate;
    const m = p.buffs.dmg > 0 ? 2 : 1;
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
    if (!canBuy(p, id)) { if (p === me) AU.sfx('nope'); return false; }
    const inf = FS.itemInfo(id); p.money -= inf.price;
    if (inf.gun && inf.slot === 'prim') { p.bought = id; p.prim = id; p.primAmmo = GUNS[id].ammo; p.slot = 'prim'; }
    else if (inf.gun) { p.secBought = id; p.sec = id; p.secAmmo = GUNS[id].ammo; if (!p.prim) p.slot = 'sec'; }
    else if (id === 'armor') { p.armorMax = 50; p.armor = Math.max(p.armor, 50); }
    else if (id === 'harmor') { p.armorMax = 100; p.armor = 100; }
    else if (id === 'nades') { p.nadeBuy = Math.min(4, p.nadeBuy + 2); p.nades = p.nadeBuy; }
    else if (id === 'boots') p.boots = true;
    if (p === me) { AU.sfx('buy'); renderShop(true); }
    return true;
  }
  function botBuy(b) {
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
  const shopEl = $('shop'), shopList = $('shopList'), shopMoney = $('shopMoney'), shopTime = $('shopTime'), shopTitle = $('shopTitle');
  let shopKey = '';
  shopList.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !me) return;
    if (b.dataset.c !== undefined) { shopCat = +b.dataset.c; renderShop(true); }
    else if (b.dataset.back !== undefined) { shopCat = null; renderShop(true); }
    else if (b.dataset.i) buy(me, b.dataset.i);
  });
  $('shopClose').addEventListener('click', () => setShop(false));
  function setShop(open) { shopOpen = open && !!match && match.ph === 'buy'; shopEl.hidden = !shopOpen; if (shopOpen) { shopCat = null; renderShop(true); } }
  function renderShop(force) {
    if (!shopOpen || !me) return;
    shopMoney.textContent = '$' + me.money;
    shopTime.textContent = match ? Math.ceil(match.t) + ' s' : '';
    const key = shopCat + '|' + me.money + '|' + [me.bought, me.secBought, me.armorMax, me.nadeBuy, me.boots].join(',');
    if (!force && key === shopKey) return; shopKey = key;
    if (shopCat === null) {
      shopTitle.textContent = 'Obchod';
      shopList.innerHTML = FS.SHOP_CATS.map((cat, i) => {
        const from = Math.min(...cat.items.map(id => FS.itemInfo(id).price));
        const has = cat.items.filter(id => owned(me, id)).map(id => FS.itemInfo(id).n);
        return '<button type="button" data-c="' + i + '"><kbd>' + (i + 1) + '</kbd><span class="sn">' + esc(cat.n) + '<small>' + esc(has.length ? 'Máš: ' + has.join(', ') : cat.d) + '</small></span><span class="sp">od $' + from + ' ›</span></button>';
      }).join('');
    } else {
      const cat = FS.SHOP_CATS[shopCat];
      shopTitle.textContent = cat.n;
      shopList.innerHTML = '<button type="button" data-back="1" class="back"><kbd>0</kbd><span class="sn">‹ Zpět na kategorie</span><span></span></button>' + cat.items.map((id, i) => {
        const inf = FS.itemInfo(id), own = owned(me, id);
        return '<button type="button" data-i="' + id + '"' + (canBuy(me, id) ? '' : ' disabled') + (own ? ' class="own"' : '') + '><kbd>' + (i + 1) + '</kbd><span class="sn">' + esc(inf.n) + '<small>' + esc(own ? 'Už máš' : inf.d || '') + '</small></span><span class="sp">$' + inf.price + '</span></button>';
      }).join('');
    }
  }
  function shopKeyPress(n) {
    if (n === 0) { if (shopCat !== null) { shopCat = null; renderShop(true); } return; }
    if (shopCat === null) { if (FS.SHOP_CATS[n - 1]) { shopCat = n - 1; renderShop(true); } }
    else { const id = FS.SHOP_CATS[shopCat].items[n - 1]; if (id && me) buy(me, id); }
  }

  // ---------- ovládání ----------
  function humanInput(p, dt) {
    const l = I.act('left'), r = I.act('right');
    if (I.act('aimUp') || I.act('aimDown') || I.act('fire')) kbAim = true;
    if (l && !r) p.face = -1; else if (r && !l) p.face = 1;
    if (I.act('aimDown')) p.elev = Math.max(-1.5, p.elev - 2.6 * dt);
    if (I.act('aimUp')) p.elev = Math.min(1.5, p.elev + 2.6 * dt);
    let aim;
    if (kbAim) aim = p.face > 0 ? -p.elev : Math.PI + p.elev;
    else {
      aim = Math.atan2(mouse.y - (p.y - 14), mouse.x - p.x);
      p.face = Math.cos(aim) >= 0 ? 1 : -1;
      let e = p.face > 0 ? -aim : aim - Math.PI; if (e < -Math.PI) e += 2 * Math.PI; p.elev = clamp(e, -1.5, 1.5);
    }
    return { l, r, jump: I.act('jump'), down: I.act('down'), fire: (mouse.down && !shopOpen) || I.act('fire'), aim, swap: I.pressed('swap'), nade: I.pressed('nade') };
  }
  function botInput(b, dt) {
    let t = null, bd = 1e9;
    for (const o of allPlayers()) { if (o === b || !o.alive) continue; const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < bd) { bd = d; t = o; } }
    b.th -= dt;
    if (b.th <= 0) {
      b.th = .25 + Math.random() * .35; let goal = null;
      const consider = (x, y, range) => { const d = Math.hypot(x - b.x, y - b.y); if (d < range && (!goal || d < goal.d)) goal = { x, y, d }; };
      for (const d of drops) consider(d.x, d.y, 420);
      for (const it of items) if (it.k === 'p' || b.hp < 60) consider(it.x, it.y, b.hp < 50 && it.k === 'h' ? 700 : 300);
      const gx = goal ? goal.x : t ? t.x : b.x, gy = goal ? goal.y : t ? t.y : b.y, dx = gx - b.x;
      const keep = GUNS[gunOf(b)].flame || GUNS[gunOf(b)].pel > 3 ? 60 : 180;
      b.dir = goal ? Math.sign(dx) : Math.abs(dx) > keep ? Math.sign(dx) : (Math.random() < .5 ? -1 : 1) * (Math.random() < .7 ? 1 : 0);
      if (!fighting() && !goal) b.dir = Math.random() < .5 ? 0 : b.dir;
      b.up = gy < b.y - 40 && Math.random() < .7; b.dn = gy > b.y + 40 && Math.random() < .5;
    }
    const ax = b.x + b.dir * 22;
    const wall = lv.solidAt(b.x + b.dir * 12, b.y - 10) || lv.solidAt(b.x + b.dir * 12, b.y - 20);
    const cx = Math.floor(ax / T);
    let haz = false;
    if (b.dir) {
      if (lv.tile(cx, Math.floor((b.y - 4) / T)) === '^') haz = true;
      for (let k = 0; k < 8 && !haz; k++) { const tt = lv.tile(cx, Math.floor((b.y + 4) / T) + k); if (tt === '#' || tt === '=') break; if (tt === '^') haz = true; }
      // před skokem přes lávu se rozběhni: když je láva hned pod nohama vedle, skoč
      if (haz && !b.onG) haz = false;
    }
    const jump = (b.onG && (wall || haz || (b.up && Math.random() < .06))) || (b.wet && (b.up || wall || Math.random() < .5));
    let aim = b.aim, fireW = false, nade = false;
    if (t) {
      b.err += ((Math.random() - .5) * .35 - b.err) * Math.min(1, dt * 2);
      aim = Math.atan2((t.y - 12) - (b.y - 14), t.x - b.x) + b.err;
      const g = GUNS[gunOf(b)], range = g.flame ? 140 : g.pel > 3 ? 260 : 700;
      const see = bd < range && lv.los(b.x, b.y - 14, t.x, t.y - 12);
      fireW = see && Math.random() < .5 && !(g.boom && bd < 100);
      nade = see && bd > 120 && bd < 300 && b.nades > 0 && Math.random() < .01;
      if (nade || g.arc) aim -= .3;
    }
    return { l: b.dir < 0, r: b.dir > 0, jump, down: b.dn && Math.random() < .05, fire: fireW, aim, swap: false, nade };
  }

  // ---------- kola ----------
  function newMatch() { return { r: 1, ph: 'buy', t: FS.BUY_TIME, win: null, wins: {}, limit: settings.limit, time: settings.time }; }
  function runMatch(dt) {
    match.t -= dt;
    if (match.ph !== 'end') runItems(dt);
    if (match.ph === 'buy' && match.t <= 0) { match.ph = 'fight'; match.t = match.time; }
    else if (match.ph === 'fight') {
      const cur = allPlayers().filter(p => p.r === match.r);
      const w = cur.find(p => p.k >= match.limit);
      if (w) endRound(w);
      else if (match.t <= 0) {
        const best = cur.slice().sort((a, b) => b.k - a.k);
        endRound(best.length && best[0].k > 0 && (!best[1] || best[1].k < best[0].k) ? best[0] : null);
      }
    } else if (match.ph === 'end' && match.t <= 0) {
      if (settings.rotate && !testMode) {
        const all = FS.mapStore.all(), i = all.findIndex(m => hashMap(m) === mapHash);
        loadMap(all[(i + 1) % all.length]);
      }
      match.r++; match.ph = 'buy'; match.t = FS.BUY_TIME; match.win = null;
    }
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
        p.r = match.r; p.k = 0; p.d = 0; p.bought = null; p.secBought = null; p.armorMax = 0; p.nadeBuy = 0; p.boots = false;
        respawn(p); if (p.bot) botBuy(p);
      }
      AU.music(lv.theme.music);
      if (match.ph === 'buy') { setShop(true); AU.sfx('round', .7); }
      if (match.ph === 'end') payRound();
    } else if (match.ph !== seenPh) {
      seenPh = match.ph;
      if (match.ph === 'fight') { setShop(false); AU.sfx('round'); for (const p of locals) p.inv = Math.max(p.inv, .5); }
      if (match.ph === 'end') { setShop(false); payRound(); if (match.win && me && match.win.id === me.id) AU.sfx('win'); }
    }
  }
  function payRound() {
    for (const p of locals) if (p.paid !== match.r) { p.paid = match.r; p.money = Math.min(E.max, p.money + (match.win && match.win.id === p.id ? E.win : E.lose)); }
  }

  // ---------- síť ----------
  function emitEv(ev) { ev.q = ++seq; evq.push(ev); if (evq.length > 24) evq.shift(); }
  function stateOf(p) {
    return { id: p.id, n: p.name, c: p.col, x: Math.round(p.x), y: Math.round(p.y), a: +p.aim.toFixed(2), hp: Math.max(0, Math.round(p.hp)), ar: Math.round(p.armor), al: p.alive ? 1 : 0, g: gunOf(p), k: p.k, d: p.d, r: p.r, iv: p.inv > 0 ? 1 : 0 };
  }
  function sendState() {
    if (!net || !me) return;
    const pr = { s: stateOf(me), e: evq };
    const bots = locals.filter(p => p.bot);
    if (bots.length) pr.b = bots.map(stateOf);
    if (net.host && match) {
      pr.m = { r: match.r, ph: match.ph, t: +Math.max(0, match.t).toFixed(1), mh: mapHash, win: match.win, wins: match.wins, limit: match.limit, time: match.time };
      pr.it = items.map(it => ({ i: it.i, k: it.k, x: Math.round(it.x), y: Math.round(it.y) }));
      if (now() - lastMd > 1000) { lastMd = now(); pr.md = { h: mapHash, map: lv.mapObj }; }
    }
    net.presence(pr); net.tick();
  }
  function upsertRemote(key, s) {
    let rp = remotes.get(key);
    if (!rp) { rp = mkPlayer({ auth: false, x: +s.x || 0, y: +s.y || 0 }); rp.tx = rp.x; rp.ty = rp.y; remotes.set(key, rp); }
    rp.id = String(s.id || key); rp.name = String(s.n || 'Hráč').slice(0, 14); rp.col = safeCol(s.c);
    rp.tx = +s.x || 0; rp.ty = +s.y || 0; rp.aim = +s.a || 0; rp.hp = +s.hp || 0; rp.armor = +s.ar || 0; rp.alive = !!s.al;
    const g = GUNS[s.g] && s.g !== 'nade' ? s.g : 'pistol';
    if (GUNS[g].slot === 'prim') { rp.prim = g; rp.slot = 'prim'; } else { rp.sec = g; rp.slot = 'sec'; rp.prim = null; }
    rp.k = s.k | 0; rp.d = s.d | 0; rp.r = s.r | 0; rp.inv = s.iv ? 1 : 0;
    return rp;
  }
  function handleEv(sender, ev) {
    if (ev.t === 's' && GUNS[ev.g] && Array.isArray(ev.a)) {
      const angs = ev.a.slice(0, 12).map(Number).filter(Number.isFinite);
      const owner = ev.o ? String(ev.o) : sender.id, op = byId(owner) || sender;
      if (Number.isFinite(+ev.x) && Number.isFinite(+ev.y)) { spawnShot(owner, +ev.x, +ev.y, angs, ev.g, ev.m === 2 ? 2 : 1); AU.sfx(GUNS[ev.g].snd, vol(+ev.x, +ev.y) * .8); }
      op.mf = .06;
    } else if (ev.t === 'p') { const id = ev.i | 0; items = items.filter(it => it.i !== id); hiddenItems.set(id, now()); }
    else if (ev.t === 'm') { drops = drops.filter(d => d.id !== String(ev.id)); }
    else if (ev.t === 'k') {
      const by = String(ev.by), vid = String(ev.v || sender.id), victim = byId(vid) || sender, k = byId(by), self = by === vid;
      addFeed(k ? k.name : '?', victim.name, self);
      burst(victim.x, victim.y - 12, victim.col, 26, 320); burst(victim.x, victim.y - 12, '#b3122e', 18, 260);
      AU.sfx('die', vol(victim.x, victim.y) * .8);
      if (!self) { if (k && k.auth) credit(k); if (typeof ev.di === 'string') spawnDrop(ev.di.slice(0, 40), victim.x, victim.y, E.drop); }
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
    match = { r: m.r | 0, ph: ['buy', 'fight', 'end'].includes(m.ph) ? m.ph : 'buy', t: +m.t || 0, win, wins: m.wins && typeof m.wins === 'object' ? m.wins : {}, limit: m.limit | 0 || 10, time: m.time | 0 || 120 };
    if (Array.isArray(pr.it)) {
      const t = now();
      for (const [id, tm] of hiddenItems) if (t - tm > 3000) hiddenItems.delete(id);
      items = pr.it.slice(0, 20).filter(it => it && Number.isFinite(+it.x) && Number.isFinite(+it.y) && !hiddenItems.has(it.i | 0)).map(it => ({ i: it.i | 0, k: it.k === 'h' ? 'h' : 'p', x: +it.x, y: +it.y }));
    }
  }
  function syncNet() {
    if (!net) return;
    const seen = new Set();
    for (const peer of net.peers()) {
      const pr = peer.presence, s = pr && pr.s;
      if (!s || typeof s !== 'object') continue;
      const rp = upsertRemote(peer.peer, s); seen.add(peer.peer);
      if (Array.isArray(pr.b)) for (const b of pr.b.slice(0, 8)) if (b && typeof b === 'object') { const k = peer.peer + ':' + b.id; upsertRemote(k, b); seen.add(k); }
      if (!net.host && peer.peer === net.hostPeer) applyHostMatch(pr);
      const evs = Array.isArray(pr.e) ? pr.e.filter(v => v && typeof v === 'object' && Number.isFinite(v.q)).sort((a, b) => a.q - b.q) : [];
      let sq = peerSeq.get(peer.peer);
      if (sq === undefined || (evs.length && evs[evs.length - 1].q < sq - 50)) sq = evs.length ? (sq === undefined ? evs[evs.length - 1].q : 0) : (sq || 0);
      for (const ev of evs) if (ev.q > sq) { sq = ev.q; handleEv(rp, ev); }
      peerSeq.set(peer.peer, sq);
    }
    for (const k of [...remotes.keys()]) if (!seen.has(k)) remotes.delete(k);
    for (const k of [...peerSeq.keys()]) if (!seen.has(k)) peerSeq.delete(k);
  }
  async function connect() {
    const n = await FS.Net.connect(roomCode);
    n.onLost = () => {
      if (net !== n || mode !== 'play') return;
      net = null; remotes.clear(); peerSeq.clear();
      pops.push({ x: W / 2, y: H / 2 - 40, t: 2.5, txt: 'Hostitel odešel, přepojuji…' });
      setTimeout(() => { if (mode === 'play' && online && !net) connect().catch(() => pops.push({ x: W / 2, y: H / 2 - 40, t: 3, txt: 'Spojení ztraceno' })); }, 300 + Math.random() * 1200);
    };
    net = n;
    if (n.host && !match) match = newMatch();
    return n;
  }

  // ---------- hlavní smyčka ----------
  function update(dt) {
    syncNet();
    if (match) { if (authority()) runMatch(dt); else match.t = Math.max(0, match.t - dt); }
    reactMatch();
    for (const rp of remotes.values()) {
      if (Math.hypot(rp.tx - rp.x, rp.ty - rp.y) > 120) { rp.x = rp.tx; rp.y = rp.ty; }
      else { const f = Math.min(1, dt * 18); rp.vx = (rp.tx - rp.x) / dt * f; rp.x += (rp.tx - rp.x) * f; rp.y += (rp.ty - rp.y) * f; }
      rp.mf = Math.max(0, rp.mf - dt);
    }
    const slip = lv.theme.slip;
    for (const p of locals) {
      p.mf = Math.max(0, p.mf - dt); p.flash = Math.max(0, p.flash - dt);
      if (!match) continue;
      if (!p.alive) { p.resp -= dt; if (p.resp <= 0) respawn(p); continue; }
      p.inv = Math.max(0, p.inv - dt); p.cool -= dt; p.drop -= dt;
      p.buffs.speed = Math.max(0, p.buffs.speed - dt); p.buffs.dmg = Math.max(0, p.buffs.dmg - dt);
      const i = p.bot ? botInput(p, dt) : humanInput(p, dt);
      const g = GUNS[gunOf(p)];
      const spd = FS.SPEED * (p.boots ? 1.15 : 1) * (p.buffs.speed > 0 ? 1.35 : 1) * (g.slow || 1);
      const tg = ((i.r ? 1 : 0) - (i.l ? 1 : 0)) * spd;
      p.vx += (tg - p.vx) * Math.min(1, dt * (p.onG ? (slip ? 3.5 : 16) : 7));
      if (p.wet) {
        if (i.jump) {
          const surface = !lv.inWater(p.x, p.y - p.h - 6);
          p.vy = surface ? -FS.JUMP * .85 : Math.max(p.vy - 1600 * dt, -260);
        }
      } else if (i.jump && p.onG) { p.vy = -FS.JUMP; if (p === me) AU.sfx('jump', .7); }
      if (i.down && p.onG) p.drop = .25;
      p.aim = i.aim;
      if (i.swap && p.prim) { p.slot = p.slot === 'prim' ? 'sec' : 'prim'; if (p === me) AU.sfx('swap'); }
      const wasWet = p.wet;
      lv.move(p, dt);
      if (p.wet && !wasWet && p.vy > 100) { AU.sfx('splash', vol(p.x, p.y)); burst(p.x, p.y - 12, lv.theme.waterTop, 10, 160); }
      if (i.fire && p.cool <= 0 && fighting()) fire(p);
      if (i.nade) throwNade(p);
      p.hazCd = Math.max(0, (p.hazCd || 0) - dt);
      if (lv.theme.cactus && lv.onHazard(p)) {
        if (p.hazCd <= 0) { p.hazCd = .6; p.vy = -420; p.vx = (p.vx >= 0 ? -1 : 1) * 220; if (p === me) AU.sfx('hurt'); dmg(p, 20, p.lastBy && now() - p.lastHitT < 4000 ? p.lastBy : p.id); }
      } else if (lv.onHazard(p) || p.y > lv.ph + 200) {
        if (fighting()) { p.inv = 0; die(p, p.lastBy && now() - p.lastHitT < 4000 ? p.lastBy : p.id); }
        else respawn(p);
        continue;
      }
      pickups(p);
    }
    updateBullets(dt); updateDrops(dt);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; } if (!q.ring) { q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; } }
    for (const f of feed) f.t -= dt; feed = feed.filter(f => f.t > 0);
    for (const q of pops) { q.t -= dt; q.y -= 30 * dt; } pops = pops.filter(q => q.t > 0);
    shake = Math.max(0, shake - dt * 30);
  }

  // ---------- kreslení ----------
  function shade(h) { const n = parseInt(h.slice(1), 16); const f = v => Math.round(v * .65); return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')'; }
  function drawPlayer(p, isMe) {
    if (!p.alive) return;
    if (p.inv > 0 && Math.floor(now() / 90) % 2) c.globalAlpha = .45;
    const f = Math.cos(p.aim) >= 0 ? 1 : -1, x = Math.round(p.x), y = Math.round(p.y);
    const ph = Math.abs(p.vx) > 20 ? Math.sin(p.x * .25) * 3 : 0;
    if (p.auth && p.buffs.dmg > 0) { c.fillStyle = 'rgba(255,90,60,.35)'; c.beginPath(); c.arc(x, y - 12, 18, 0, 7); c.fill(); }
    if (p.auth && p.buffs.speed > 0) { c.fillStyle = 'rgba(58,214,196,.5)'; c.fillRect(x - 14 * f - 4, y - 16, 6, 2); c.fillRect(x - 14 * f - 8, y - 10, 8, 2); }
    c.fillStyle = '#262433'; c.fillRect(x - 6, y - 8, 4, 8 + ph * .3); c.fillRect(x + 2, y - 8, 4, 8 - ph * .3);
    c.fillStyle = p.flash > 0 ? '#fff' : p.col; c.fillRect(x - 7, y - 17, 14, 10);
    if (p.armor > 0) { c.fillStyle = 'rgba(40,50,70,.8)'; c.fillRect(x - 5, y - 16, 10, 7); }
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x - 7, y - 9, 14, 2);
    c.fillStyle = '#f2c48d'; c.fillRect(x - 5, y - 24, 10, 7);
    c.fillStyle = p.flash > 0 ? '#fff' : shade(p.col); c.fillRect(x - 6, y - 26, 12, 4);
    c.fillStyle = '#1a1424'; c.fillRect(x + (f > 0 ? 1 : -3), y - 21, 2, 2);
    const g = gunOf(p), d = GUNS[g];
    c.save(); c.translate(x, y - 14); c.rotate(p.aim); if (f < 0) c.scale(1, -1);
    c.fillStyle = '#1c1a22'; c.fillRect(0, -2, d.len, 4); c.fillStyle = d.col; c.fillRect(d.len - 4, -2, 3, 1);
    if (g === 'rocket' || g === 'glaunch') { c.fillStyle = g === 'rocket' ? '#55603c' : '#3c5a3c'; c.fillRect(-4, -3, d.len + 2, 6); }
    if (g === 'sniper' || g === 'heavy' || g === 'hunter') { c.fillStyle = '#1c1a22'; c.fillRect(6, -5, 6, 3); }
    if (g === 'flame') { c.fillStyle = '#b0402a'; c.fillRect(-3, 1, 8, 5); }
    if (g === 'lmg') { c.fillStyle = '#3a3a2a'; c.fillRect(4, 2, 6, 5); }
    if (p.mf > 0 && !d.flame) { c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(d.len + 4, 0, 5, 0, 7); c.fill(); }
    c.restore(); c.globalAlpha = 1;
    c.font = '600 11px Rubik,sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(p.name, x + 1, y - 33); c.fillStyle = isMe ? '#fff' : p.col; c.fillText(p.name, x, y - 34);
    if (!isMe) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x - 12, y - 31, 24, 3); c.fillStyle = p.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(x - 12, y - 31, 24 * Math.max(0, p.hp) / 100, 3); }
  }
  function drawItems(t) {
    for (const it of items) {
      const x = Math.round(it.x), y = Math.round(it.y + Math.sin(t / 300 + it.i) * 1.5);
      if (it.k === 'p') {
        c.fillStyle = 'rgba(255,210,63,' + (.18 + Math.sin(t / 200 + it.i) * .1) + ')'; c.beginPath(); c.arc(x, y - 8, 15, 0, 7); c.fill();
        c.fillStyle = '#3a6fd8'; c.fillRect(x - 8, y - 15, 16, 15); c.fillStyle = '#1f3f8a'; c.fillRect(x - 8, y - 9, 16, 2);
        c.fillStyle = '#ffd23f'; c.font = '800 12px Rubik,sans-serif'; c.textAlign = 'center'; c.fillText('★', x, y - 3);
      } else {
        c.fillStyle = '#f4f1ea'; c.fillRect(x - 8, y - 14, 16, 14); c.fillStyle = '#e0262f'; c.fillRect(x - 2, y - 12, 4, 10); c.fillRect(x - 6, y - 9, 12, 4);
      }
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
    if (!lv) return;
    const t = now();
    c.save();
    c.drawImage(bgCv, 0, 0);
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
    if (mode === 'play' && me && me.alive) {
      if (kbAim) crosshair(me.x + Math.cos(me.aim) * 80, me.y - 14 + Math.sin(me.aim) * 80);
      else crosshair(mouse.x, mouse.y);
    }
    c.restore();
    if (mode === 'play') { c.save(); c.scale(HK, HK); hud(); c.restore(); }
  }
  function crosshair(hx, hy) {
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(hx, hy, 7, 0, 7);
    c.moveTo(hx - 12, hy); c.lineTo(hx - 4, hy); c.moveTo(hx + 4, hy); c.lineTo(hx + 12, hy); c.moveTo(hx, hy - 12); c.lineTo(hx, hy - 4); c.moveTo(hx, hy + 4); c.lineTo(hx, hy + 12); c.stroke();
  }
  const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function panel(x, y, w, h) { c.fillStyle = 'rgba(15,10,22,.72)'; c.fillRect(x, y, w, h); }
  function hud() {
    const all = allPlayers().slice().sort((a, b) => b.k - a.k);
    c.textAlign = 'center';
    if (match) {
      const lbl = match.ph === 'buy' ? 'Nákup · ' + fmt(match.t) : match.ph === 'fight' ? 'Kolo ' + match.r + ' · ' + fmt(match.t) : 'Konec kola';
      panel(HW / 2 - 120, 6, 240, 40);
      c.font = '12px "Press Start 2P",monospace'; c.fillStyle = match.ph === 'buy' ? '#ffd23f' : '#fff'; c.fillText(lbl, HW / 2, 26);
      c.font = '600 11px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
      c.fillText((online ? (net ? (remotes.size ? all.length + ' hráčů' : 'Čekám na kamarády') + ' · ' + roomCode + (net.host ? ' · hostitel' : '') : 'Přepojuji…') : lv.map.name) + ' · do ' + match.limit, HW / 2, 40);
      if (match.ph === 'buy' && !shopOpen) { c.font = '600 12px Rubik,sans-serif'; c.fillStyle = '#ffd23f'; c.fillText('Obchod otevřeš klávesou ' + I.keyName(I.binds.shop[0]), HW / 2, 64); }
    } else {
      panel(HW / 2 - 150, 6, 300, 30); c.font = '600 13px Rubik,sans-serif'; c.fillStyle = '#fff'; c.fillText(waitingMap ? 'Stahuji mapu od hostitele…' : 'Čekám na hostitele…', HW / 2, 26);
    }
    panel(8, 8, 172, 22 + all.length * 18);
    c.textAlign = 'left'; c.font = '600 11px Rubik,sans-serif'; c.fillStyle = '#b3a6c6'; c.fillText('Hráč', 16, 22); c.textAlign = 'right'; c.fillText('Z / S', 172, 22);
    all.forEach((p, i) => {
      const y = 40 + i * 18; c.textAlign = 'left';
      c.fillStyle = p.col; c.fillRect(16, y - 8, 8, 8);
      c.fillStyle = p === me ? '#fff' : '#e4dbf0'; c.font = (p === me ? '800' : '400') + ' 12px Rubik,sans-serif'; c.fillText(p.name, 30, y);
      c.textAlign = 'right'; c.fillText(p.k + ' / ' + p.d, 172, y);
    });
    c.textAlign = 'right'; c.font = '600 12px Rubik,sans-serif';
    feed.forEach((f, i) => { c.globalAlpha = Math.min(1, f.t); const w = c.measureText(f.txt).width; panel(HW - w - 22, 8 + i * 22, w + 14, 19); c.fillStyle = '#fff'; c.fillText(f.txt, HW - 15, 22 + i * 22); c.globalAlpha = 1; });
    if (!me) return;
    panel(8, HH - 56, 380, 48);
    c.fillStyle = '#3b2a52'; c.fillRect(16, HH - 48, 110, 12); c.fillStyle = me.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(16, HH - 48, 110 * Math.max(0, me.hp) / 100, 12);
    c.fillStyle = '#3b2a52'; c.fillRect(16, HH - 32, 110, 6); c.fillStyle = '#4aa3ff'; c.fillRect(16, HH - 32, 110 * Math.min(100, me.armor) / 100, 6);
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '800 10px Rubik,sans-serif'; c.fillText(Math.max(0, Math.ceil(me.hp)) + ' HP', 20, HH - 38);
    const g = gunOf(me), other = me.slot === 'prim' ? me.sec : me.prim;
    const ammo = g === me.prim && me.slot === 'prim' ? me.primAmmo : (g === 'pistol' ? '∞' : me.secAmmo);
    c.font = '800 12px Rubik,sans-serif'; c.fillText(GUNS[g].n + '  ' + ammo, 136, HH - 38);
    c.font = '400 11px Rubik,sans-serif'; c.fillStyle = '#b3a6c6'; c.fillText(other ? 'Q: ' + GUNS[other].n : '', 136, HH - 24);
    c.fillStyle = '#9be15d'; c.fillText('Granáty ' + me.nades + (me.boots ? ' · boty' : ''), 16, HH - 14);
    const buffs = [me.buffs.dmg > 0 ? '2× poškození ' + Math.ceil(me.buffs.dmg) : '', me.buffs.speed > 0 ? 'rychlost ' + Math.ceil(me.buffs.speed) : ''].filter(Boolean).join(' · ');
    if (buffs) { c.fillStyle = '#ff9b6a'; c.fillText(buffs, 136, HH - 12); }
    c.fillStyle = '#ffd23f'; c.font = '800 16px Rubik,sans-serif'; c.textAlign = 'right'; c.fillText('$' + me.money, 380, HH - 18);
    if (!me.alive && match && match.ph !== 'end') { c.textAlign = 'center'; c.font = '16px "Press Start 2P",monospace'; c.fillStyle = '#fff'; c.fillText('Oživení za ' + Math.max(0, me.resp).toFixed(1), HW / 2, HH / 2); }
    if (match && match.ph === 'end') {
      panel(0, HH / 2 - 70, HW, 120); c.textAlign = 'center';
      c.font = '22px "Press Start 2P",monospace'; c.fillStyle = match.win ? match.win.col : '#fff';
      c.fillText(match.win ? match.win.name + ' vyhrává kolo!' : 'Kolo bez vítěze', HW / 2, HH / 2 - 20);
      c.font = '600 14px Rubik,sans-serif'; c.fillStyle = '#fff'; c.fillText('Další kolo za ' + Math.ceil(match.t) + ' s · vítěz dostane $' + E.win + ', ostatní $' + E.lose, HW / 2, HH / 2 + 14);
    }
    if (I.act('scores') || (match && match.ph === 'end')) board(all);
  }
  function board(all) {
    const rows = all.slice().sort((a, b) => ((match && match.wins[b.id]) || 0) - ((match && match.wins[a.id]) || 0) || b.k - a.k);
    const w = 420, h = 50 + rows.length * 24, x = HW / 2 - w / 2, y = HH / 2 + 60;
    if (y + h > HH - 60) return;
    panel(x, y, w, h); c.font = '600 12px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
    c.textAlign = 'left'; c.fillText('Hráč', x + 14, y + 22); c.textAlign = 'right'; c.fillText('Vyhraná kola', x + w - 150, y + 22); c.fillText('Zabití', x + w - 80, y + 22); c.fillText('Smrti', x + w - 14, y + 22);
    rows.forEach((p, i) => {
      const yy = y + 46 + i * 24; c.textAlign = 'left'; c.fillStyle = p.col; c.fillRect(x + 14, yy - 9, 10, 10);
      c.fillStyle = '#fff'; c.font = (p === me ? '800' : '400') + ' 13px Rubik,sans-serif'; c.fillText(p.name + (p.bot ? ' (bot)' : ''), x + 30, yy);
      c.textAlign = 'right'; c.fillText(String((match && match.wins[p.id]) || 0), x + w - 150, yy); c.fillText(String(p.k), x + w - 80, yy); c.fillText(String(p.d), x + w - 14, yy);
    });
  }

  let acc = 0, last = now(), shopTick = 0, lastTick = 0;
  function frame(t) {
    const dt = Math.min(.1, (t - last) / 1000); last = t;
    if (mode === 'play' && lv) {
      acc += dt; while (acc >= STEP) { update(STEP); acc -= STEP; }
      sendState(); I.edges.clear();
      shopTick += dt; if (shopTick > .2) { shopTick = 0; renderShop(); }
      if (match && match.ph === 'buy' && match.t < 3.5 && Math.ceil(match.t) !== lastTick) { lastTick = Math.ceil(match.t); AU.sfx('tick'); }
    } else for (const q of parts) q.life -= dt;
    render();
    requestAnimationFrame(frame);
  }

  // ---------- menu ----------
  const menu = $('menu'), nm = $('nm'), codeI = $('code'), st = $('st'), sw = $('sw'), bOn = $('bOn'), bOff = $('bOff');
  const selMap = $('selMap'), selBots = $('selBots'), selLimit = $('selLimit'), selTime = $('selTime'), chkRot = $('chkRot');
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('prestrelka') || '{}') || {}; } catch (e) {}
  let myCol = FS.COLORS.includes(saved.c) ? saved.c : FS.COLORS[Math.floor(Math.random() * 4)];
  nm.value = saved.n || 'Hráč' + Math.floor(Math.random() * 90 + 10); codeI.value = saved.r || '';
  Object.assign(settings, saved.s || {});
  sw.innerHTML = FS.COLORS.map(col => '<button type="button" style="background:' + col + '" data-c="' + col + '" aria-label="Barva ' + col + '"></button>').join('');
  const paintSw = () => { for (const b of sw.children) b.setAttribute('aria-pressed', b.dataset.c === myCol); }; paintSw();
  sw.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { myCol = b.dataset.c; paintSw(); } });
  function fillMaps() {
    const all = FS.mapStore.all();
    selMap.innerHTML = all.map(m => '<option value="' + esc(m.id) + '">' + esc(m.name) + (m.custom ? ' (vlastní)' : '') + ' · ' + FS.THEMES[m.theme].n + '</option>').join('');
    selMap.value = all.some(m => m.id === settings.map) ? settings.map : all[0].id;
  }
  fillMaps();
  selBots.value = String(settings.bots); selLimit.value = String(settings.limit); selTime.value = String(settings.time); chkRot.checked = !!settings.rotate;
  selMap.addEventListener('change', () => { const m = FS.mapStore.get(selMap.value); if (m) loadMap(m); });
  addEventListener('storage', e => { if (e.key === 'prestrelka-maps') fillMaps(); });
  const mv = $('mv'), sv = $('sv'); mv.value = Math.round(AU.mv * 100); sv.value = Math.round(AU.sv * 100);
  mv.addEventListener('input', () => AU.setMusic(mv.value / 100)); sv.addEventListener('input', () => { AU.setSfx(sv.value / 100); AU.sfx('pickup'); });
  const diagEl = $('diag');
  $('bDiag').addEventListener('click', async e => { e.target.disabled = true; diagEl.hidden = false; await FS.Net.diagnose(t => { diagEl.textContent = t; }); e.target.disabled = false; });
  const bKeys = $('bKeys'), keysBox = $('keys');
  I.mount($('keyRows'), $('helpKeys'));
  bKeys.addEventListener('click', () => { keysBox.hidden = !keysBox.hidden; bKeys.setAttribute('aria-expanded', !keysBox.hidden); });
  $('bKeyReset').addEventListener('click', () => I.reset());
  if (window.matchMedia && !matchMedia('(pointer:fine)').matches) st.textContent = 'Hra se ovládá klávesnicí (případně myší), na telefonu nepůjde.';

  function readSettings() { settings = { map: selMap.value, bots: +selBots.value, limit: +selLimit.value, time: +selTime.value, rotate: chkRot.checked }; }
  function prepMe() {
    const name = (nm.value.trim() || 'Hráč').slice(0, 14);
    try { localStorage.setItem('prestrelka', JSON.stringify({ n: name, c: myCol, r: codeI.value, s: settings })); } catch (e) {}
    me = mkPlayer({ name, col: myCol });
    bullets = []; parts = []; feed = []; pops = []; evq = []; seq = 0; remotes.clear(); peerSeq.clear(); items = []; drops = []; hiddenItems.clear();
    match = null; seenR = -1; seenPh = null; waitingMap = false;
  }
  function addBots(n) {
    const bc = FS.COLORS.filter(x => x !== myCol);
    for (let i = 0; i < n; i++) locals.push(mkPlayer({ name: BOTNAMES[i % BOTNAMES.length], col: bc[(i * 2 + 1) % bc.length], bot: true }));
  }
  function start() { menu.hidden = true; mode = 'play'; acc = 0; I.capture = true; I.clear(); AU.init(); AU.music(lv.theme.music); cv.focus(); }
  let testMap = null;
  function startOffline(map) {
    leave(); readSettings(); prepMe(); online = false;
    loadMap(map || FS.mapStore.get(settings.map) || FS.MAPS[0]);
    locals = [me]; addBots(settings.bots);
    match = newMatch(); start();
  }
  bOff.addEventListener('click', () => startOffline(testMap));
  bOn.addEventListener('click', async () => {
    leave(); readSettings();
    roomCode = (codeI.value.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'arena').slice(0, 30); codeI.value = roomCode;
    bOn.disabled = true; st.textContent = 'Připojuji…';
    prepMe(); online = true;
    loadMap(testMap || FS.mapStore.get(settings.map) || FS.MAPS[0]);
    try { await connect(); }
    catch (e) { online = false; bOn.disabled = false; const t = e && e.type || 'chyba'; st.textContent = FS.Net.ERR[t] || ('Připojení se nepovedlo (' + t + '). Zkus to znovu.'); return; }
    bOn.disabled = false; st.textContent = '';
    locals = [me]; if (net.host) addBots(settings.bots);
    start();
  });
  function leave() { if (net) { net.leave(); net = null; } remotes.clear(); peerSeq.clear(); }
  function toMenu() { mode = 'menu'; leave(); online = false; menu.hidden = false; setShop(false); mouse.down = false; I.capture = false; I.clear(); AU.music('menu'); fillMaps(); }

  I.onKey = e => {
    if (mode !== 'play') { if (e.key === 'Enter' && e.target && e.target.id === 'code') bOn.click(); return; }
    if (e.code === 'Escape') { if (shopOpen) { if (shopCat !== null) { shopCat = null; renderShop(true); } else setShop(false); } else toMenu(); return; }
    if (I.binds.shop.includes(e.code)) { if (match && match.ph === 'buy') setShop(!shopOpen); return; }
    if (shopOpen && (e.code === 'Backspace')) { shopKeyPress(0); return; }
    const dg = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (dg && shopOpen) shopKeyPress(+dg[1]);
  };
  function mpos(e) { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * cv.width / r.width; mouse.y = (e.clientY - r.top) * cv.height / r.height; }
  cv.addEventListener('mousemove', e => { const ox = mouse.x, oy = mouse.y; mpos(e); if (Math.hypot(mouse.x - ox, mouse.y - oy) > 4) kbAim = false; });
  cv.addEventListener('mousedown', e => { if (e.button === 0) { mpos(e); mouse.down = true; kbAim = false; e.preventDefault(); } });
  addEventListener('mouseup', () => { mouse.down = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.tabIndex = 0;

  // Test mapy z editoru: index.html#test
  loadMap(FS.mapStore.get(settings.map) || FS.MAPS[0]);
  if (location.hash === '#test') {
    try {
      const m = JSON.parse(localStorage.getItem('prestrelka-test') || 'null');
      if (m) {
        testMode = true; testMap = m;
        document.querySelectorAll('a[href="editor.html"]').forEach(a => { a.href = 'editor.html#posledni'; a.textContent = 'Zpět do editoru'; });
        st.textContent = 'Testuješ mapu z editoru: „' + FS.normalizeMap(m).name + '“. Klikni na Hrát s boty.'; loadMap(m);
      }
    } catch (e) {}
  }
  AU.music('menu');
  requestAnimationFrame(frame);

  // pro testy
  FS._game = { get locals() { return locals; }, get remotes() { return remotes; }, get match() { return match; }, get net() { return net; }, get me() { return me; }, get lv() { return lv; }, get items() { return items; }, get drops() { return drops; },
    update, buy, startOffline, toMenu, loadMap, step: dt => { update(dt); sendState(); }, setShop, shopKeyPress, get shopCat() { return shopCat; } };
})(window.FS);
