// Přátelská přestřelka – hlavní herní logika
(function (FS) {
  const T = FS.T, W = FS.VW, H = FS.VH, STEP = FS.STEP, GUNS = FS.GUNS, I = FS.Input, AU = FS.Audio, E = FS.ECON;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), c = cv.getContext('2d');
  const now = () => performance.now();
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const safeCol = v => FS.COLORS.includes(v) ? v : '#bbbbbb';
  const BOTNAMES = ['Bota', 'Rambo', 'Kulka', 'Šrapnel', 'Pepa', 'Ťuťu', 'Bum', 'Zoufalec'];

  // ---------- stav ----------
  let lv = null, tilesCv = null, bgCv = null, mapHash = '';
  let mode = 'menu', online = false, net = null, roomCode = '', waitingMap = false;
  let settings = { map: 'tovarna', bots: 3, limit: 10, time: 120, rotate: false };
  let match = null, seenR = -1, seenPh = null;
  let locals = [], me = null;
  const remotes = new Map(), peerSeq = new Map();
  let bullets = [], parts = [], feed = [], pops = [], evq = [], seq = 0, shake = 0, lastMd = 0;
  const cam = { x: 0, y: 0 };
  const mouse = { x: W / 2, y: H / 2, down: false };
  let kbAim = false, shopOpen = false, testMode = false;

  function hashMap(m) { let h = 0; const s = m.id + m.theme + m.w + 'x' + m.h + m.tiles.join('|'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function loadMap(m) {
    m = FS.normalizeMap(m);
    lv = new FS.Level(m); lv.mapObj = m;
    tilesCv = lv.renderTiles(document); bgCv = FS.renderBackground(document, lv.theme, W, H);
    mapHash = hashMap(m); bullets = [];
    if (mode !== 'play') { cam.x = 0; cam.y = lv.ph <= H ? (lv.ph - H) / 2 : lv.ph - H; }
    if (mode === 'play') AU.music(lv.theme.music);
  }

  function mkPlayer(o) {
    return Object.assign({ id: uid(), name: 'Hráč', col: '#ff5a3c', x: 0, y: 0, vx: 0, vy: 0, w: 14, h: 24, onG: false, aim: 0, hp: 100, armor: 0, alive: false, resp: 0, inv: 0,
      slot: 'pistol', prim: null, primAmmo: 0, bought: null, boughtArmor: false, nadeBuy: 0, nades: 0, cool: 0, k: 0, d: 0, r: 0, drop: 0, flash: 0, mf: 0,
      auth: true, bot: false, money: E.start, face: 1, elev: 0, th: 0, dir: 0, err: 0, lastBy: null, lastHitT: 0, paid: 0 }, o);
  }
  const gunOf = p => p.slot === 'prim' && p.prim ? p.prim : 'pistol';
  const fighting = () => !!match && match.ph === 'fight';
  const allPlayers = () => locals.concat([...remotes.values()]);
  function byId(id) { for (const p of locals) if (p.id === id) return p; for (const p of remotes.values()) if (p.id === id) return p; return null; }
  function vol(x, y) { const d = Math.hypot(x - (cam.x + W / 2), y - (cam.y + H / 2)); return clamp(1.15 - d / 800, 0, 1); }

  function respawn(p) {
    const others = allPlayers().filter(o => o !== p && o.alive);
    const sc = lv.spawns.map(s => ({ s, d: others.length ? Math.min(...others.map(o => Math.hypot(o.x - s.x, o.y - s.y))) : Math.random() * 999 }));
    sc.sort((a, b) => b.d - a.d);
    const s = sc[Math.floor(Math.random() * Math.min(3, sc.length))].s;
    Object.assign(p, { x: s.x, y: s.y, vx: 0, vy: 0, hp: 100, armor: p.boughtArmor ? 50 : 0, alive: true, inv: fighting() ? 1.2 : 0,
      prim: p.bought, primAmmo: p.bought ? GUNS[p.bought].ammo : 0, slot: p.bought ? 'prim' : 'pistol', nades: p.nadeBuy, cool: .25, lastBy: null });
  }

  // ---------- boj ----------
  function spawnShot(o, x, y, angs, g) {
    const d = GUNS[g];
    for (const a of angs) {
      const b = { x, y, vx: Math.cos(a) * d.spd, vy: Math.sin(a) * d.spd, o, g, life: d.life || 1.8 };
      if (g === 'nade') { b.w = 6; b.h = 6; b.y += 3; b.fuse = d.fuse; b.vy -= 120; }
      bullets.push(b);
    }
  }
  const inBox = (p, x, y) => x > p.x - p.w / 2 - 2 && x < p.x + p.w / 2 + 2 && y > p.y - p.h - 2 && y < p.y + 2;
  function burst(x, y, col, n, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = Math.random() * sp; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * .3, life: .4 + Math.random() * .5, col, s: 2 + Math.random() * 2.5 }); } }
  function addFeed(k, v, self) { feed.unshift({ t: 4.5, txt: self ? v + ' se odpravil' : k + ' ✕ ' + v }); feed.length = Math.min(feed.length, 5); }
  function credit(k) { if (k && k.auth && fighting()) { k.k++; k.money = Math.min(E.max, k.money + E.kill); if (k === me) pops.push({ x: me.x, y: me.y - 40, t: 1.2, txt: '+$' + E.kill, wc: true }); } }
  function dmg(p, a, by) {
    if (!p.auth || !p.alive || p.inv > 0 || !fighting()) return;
    if (p.armor > 0) { const ab = Math.min(p.armor, a * .5); p.armor -= ab; a -= ab; }
    p.hp -= a; p.flash = .12;
    if (by !== p.id) { p.lastBy = by; p.lastHitT = now(); }
    if (p === me) AU.sfx('hurt', .8);
    if (p.hp <= 0) die(p, by);
  }
  function die(p, by) {
    p.alive = false; p.hp = 0; p.resp = 2.5;
    if (fighting()) p.d++;
    burst(p.x, p.y - 12, p.col, 26, 320); burst(p.x, p.y - 12, '#b3122e', 18, 260);
    AU.sfx('die', vol(p.x, p.y) * .8);
    const k = byId(by); addFeed(k ? k.name : '?', p.name, by === p.id);
    if (by !== p.id) credit(k);
    if (online) emitEv({ t: 'k', by: String(by), v: p.id });
  }
  function explode(x, y, o, boom) {
    burst(x, y, '#ffb347', 34, 420); burst(x, y, '#ff5a3c', 20, 300); burst(x, y, '#5a5060', 14, 200);
    parts.push({ x, y, vx: 0, vy: 0, life: .25, ring: boom.r });
    shake = Math.max(shake, 9 * vol(x, y)); AU.sfx('boom', vol(x, y));
    for (const p of locals) {
      if (!p.alive) continue;
      const dx = p.x - x, dy = (p.y - 12) - y, d = Math.hypot(dx, dy) || 1;
      if (d < boom.r) { const f = 1 - d / boom.r; p.vx += dx / d * 420 * f; p.vy -= 380 * f; dmg(p, Math.round(boom.dmg * (.35 + .65 * f)), o); }
    }
  }
  function updateBullets(dt) {
    const pl = allPlayers();
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i], d = GUNS[b.g]; let dead = false;
      if (b.g === 'nade') {
        lv.move(b, dt);
        if (b.hitX) b.vx = -b.impX * .5;
        if (b.landed) { if (b.imp > 150) b.vy = -b.imp * .45; b.vx *= .7; }
        b.fuse -= dt;
        if (b.fuse <= 0) { explode(b.x, b.y - 3, b.o, d.boom); dead = true; }
      } else {
        const sub = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9));
        for (let s = 0; s < sub && !dead; s++) {
          b.x += b.vx * dt / sub; b.y += b.vy * dt / sub;
          if (lv.solidAt(b.x, b.y)) { dead = true; if (d.boom) explode(b.x - b.vx * dt / sub, b.y - b.vy * dt / sub, b.o, d.boom); else burst(b.x, b.y, '#c9c2b5', 4, 120); break; }
          for (const p of pl) {
            if (!p.alive || p.id === b.o || !inBox(p, b.x, b.y)) continue;
            dead = true;
            if (d.boom) explode(b.x, b.y, b.o, d.boom);
            else { dmg(p, d.dmg, b.o); burst(b.x, b.y, '#d01a3a', 6, 160); if (me && b.o === me.id) AU.sfx('hit', .7); }
            break;
          }
        }
        b.life -= dt; if (b.life <= 0) dead = true;
      }
      if (dead) bullets.splice(i, 1);
    }
  }
  function shotEvent(p, x, y, angs, g) {
    if (!online) return;
    const ev = { t: 's', x: Math.round(x), y: Math.round(y), a: angs, g };
    if (p !== me) ev.o = p.id;
    emitEv(ev);
  }
  function fire(p) {
    const g = gunOf(p), d = GUNS[g]; p.cool = d.rate;
    const angs = []; for (let i = 0; i < d.pel; i++) angs.push(+(p.aim + (Math.random() - .5) * 2 * d.spr).toFixed(3));
    const mx = p.x + Math.cos(p.aim) * d.len, my = p.y - 14 + Math.sin(p.aim) * d.len;
    spawnShot(p.id, mx, my, angs, g); p.mf = .06; AU.sfx(d.snd, vol(p.x, p.y) * (p === me ? 1 : .8));
    if (d.kick) { p.vx -= Math.cos(p.aim) * d.kick; if (!p.onG) p.vy -= Math.sin(p.aim) * d.kick * .6; }
    if (g !== 'pistol') { p.primAmmo--; if (p.primAmmo <= 0) { p.prim = null; p.slot = 'pistol'; } }
    shotEvent(p, mx, my, angs, g);
  }
  function throwNade(p) {
    if (p.nades <= 0 || !fighting() || p.cool > 0) return;
    p.nades--; p.cool = .35;
    const mx = p.x + Math.cos(p.aim) * 8, my = p.y - 16 + Math.sin(p.aim) * 8, a = +p.aim.toFixed(3);
    spawnShot(p.id, mx, my, [a], 'nade'); AU.sfx('throw', vol(p.x, p.y));
    shotEvent(p, mx, my, [a], 'nade');
  }
  function pickups(p) {
    const t = now();
    for (const cr of lv.crates) {
      if (t < cr.until) continue;
      if (Math.abs(cr.x - p.x) > 18 || Math.abs((cr.y - 7) - (p.y - 12)) > 22) continue;
      if (cr.kind === 'h') { if (p.hp >= 100) continue; p.hp = Math.min(100, p.hp + 50); cr.until = t + 15000; if (p === me) pops.push({ x: cr.x, y: cr.y - 20, t: 1, txt: '+50' }); }
      else { const g = FS.LOOT[Math.floor(Math.random() * FS.LOOT.length)]; p.prim = g; p.primAmmo = GUNS[g].ammo; p.slot = 'prim'; cr.until = t + 10000; if (p === me) pops.push({ x: cr.x, y: cr.y - 20, t: 1, txt: GUNS[g].n }); }
      if (p === me) AU.sfx('pickup');
      if (online) emitEv({ t: 'p', i: cr.i });
    }
  }

  // ---------- obchod ----------
  function itemInfo(it) { return it.kind === 'gun' ? { n: GUNS[it.id].n, price: GUNS[it.id].price, d: GUNS[it.id].d } : it; }
  function canBuy(p, it) {
    if (!match || match.ph !== 'buy' || !p.alive) return false;
    const inf = itemInfo(it); if (p.money < inf.price) return false;
    if (it.kind === 'gun') return p.bought !== it.id;
    if (it.id === 'armor') return !p.boughtArmor;
    if (it.id === 'nades') return p.nadeBuy < 4;
    return false;
  }
  function buy(p, it) {
    if (!canBuy(p, it)) { if (p === me) AU.sfx('nope'); return false; }
    p.money -= itemInfo(it).price;
    if (it.kind === 'gun') { p.bought = it.id; p.prim = it.id; p.primAmmo = GUNS[it.id].ammo; p.slot = 'prim'; }
    else if (it.id === 'armor') { p.boughtArmor = true; p.armor = 50; }
    else if (it.id === 'nades') { p.nadeBuy = Math.min(4, p.nadeBuy + 2); p.nades = p.nadeBuy; }
    if (p === me) { AU.sfx('buy'); renderShop(); }
    return true;
  }
  function botBuy(b) {
    const guns = FS.SHOP.filter(it => it.kind === 'gun' && canBuy(b, it)).sort((x, y) => itemInfo(y).price - itemInfo(x).price);
    if (guns.length) buy(b, guns[Math.floor(Math.random() * Math.min(2, guns.length))]);
    const armor = FS.SHOP.find(it => it.id === 'armor'), nades = FS.SHOP.find(it => it.id === 'nades');
    if (Math.random() < .7) buy(b, armor);
    if (Math.random() < .5) buy(b, nades);
  }
  const shopEl = $('shop'), shopList = $('shopList'), shopMoney = $('shopMoney'), shopTime = $('shopTime');
  shopList.innerHTML = FS.SHOP.map((it, i) => { const inf = itemInfo(it); return '<button type="button" data-i="' + i + '"><kbd>' + (i + 1) + '</kbd><span class="sn">' + inf.n + '<small>' + inf.d + '</small></span><span class="sp">$' + inf.price + '</span></button>'; }).join('');
  shopList.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b && me) buy(me, FS.SHOP[+b.dataset.i]); });
  $('shopClose').addEventListener('click', () => setShop(false));
  function setShop(open) { shopOpen = open && !!match && match.ph === 'buy'; shopEl.hidden = !shopOpen; if (shopOpen) renderShop(); }
  function renderShop() {
    if (!shopOpen || !me) return;
    shopMoney.textContent = '$' + me.money;
    shopTime.textContent = match ? Math.ceil(match.t) + ' s' : '';
    [...shopList.children].forEach((b, i) => {
      const it = FS.SHOP[i], owned = (it.kind === 'gun' && me.bought === it.id) || (it.id === 'armor' && me.boughtArmor) || (it.id === 'nades' && me.nadeBuy >= 4);
      b.disabled = !canBuy(me, it); b.classList.toggle('own', owned);
    });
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
      aim = Math.atan2(mouse.y + cam.y - (p.y - 14), mouse.x + cam.x - p.x);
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
      if (!b.prim || b.hp < 50) for (const cr of lv.crates) { if (now() < cr.until || (cr.kind === 'h' && b.hp >= 60)) continue; const d = Math.hypot(cr.x - b.x, cr.y - b.y); if (d < 380 && (!goal || d < goal.d)) goal = { x: cr.x, y: cr.y, d }; }
      if (!fighting() && !goal) goal = null;
      const gx = goal ? goal.x : t ? t.x : b.x, gy = goal ? goal.y : t ? t.y : b.y, dx = gx - b.x;
      b.dir = goal ? Math.sign(dx) : Math.abs(dx) > 180 ? Math.sign(dx) : (Math.random() < .5 ? -1 : 1) * (Math.random() < .7 ? 1 : 0);
      if (!fighting() && !goal) b.dir = Math.random() < .5 ? 0 : b.dir;
      b.up = gy < b.y - 40 && Math.random() < .7; b.dn = gy > b.y + 40 && Math.random() < .5;
    }
    const ax = b.x + b.dir * 16;
    const wall = lv.solidAt(b.x + b.dir * 12, b.y - 10) || lv.solidAt(b.x + b.dir * 12, b.y - 20);
    const haz = b.dir && (lv.tile(Math.floor(ax / T), Math.floor((b.y + 4) / T)) === '^' || lv.tile(Math.floor(ax / T), Math.floor((b.y - 4) / T)) === '^' || (lv.tile(Math.floor(ax / T), Math.floor((b.y + 4) / T)) === ' ' && lv.tile(Math.floor(ax / T), Math.floor((b.y + 28) / T)) === '^'));
    const jump = b.onG && (wall || haz || (b.up && Math.random() < .06));
    let aim = b.aim, fireW = false, nade = false;
    if (t) {
      b.err += ((Math.random() - .5) * .35 - b.err) * Math.min(1, dt * 2);
      aim = Math.atan2((t.y - 12) - (b.y - 14), t.x - b.x) + b.err;
      const see = bd < 650 && lv.los(b.x, b.y - 14, t.x, t.y - 12);
      fireW = see && Math.random() < .5 && !(gunOf(b) === 'rocket' && bd < 90);
      nade = see && bd > 120 && bd < 300 && b.nades > 0 && Math.random() < .01;
      if (nade) aim -= .35;
    }
    return { l: b.dir < 0, r: b.dir > 0, jump, down: b.dn && Math.random() < .05, fire: fireW, aim, swap: false, nade };
  }

  // ---------- kola ----------
  const authority = () => !online || (net && net.host);
  function newMatch() { return { r: 1, ph: 'buy', t: FS.BUY_TIME, win: null, wins: {}, limit: settings.limit, time: settings.time }; }
  function runMatch(dt) {
    match.t -= dt;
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
      for (const cr of lv.crates) cr.until = 0;
      bullets = [];
      for (const p of locals) {
        p.r = match.r; p.k = 0; p.d = 0; p.bought = null; p.boughtArmor = false; p.nadeBuy = 0;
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
  function emitEv(ev) { ev.q = ++seq; evq.push(ev); if (evq.length > 16) evq.shift(); }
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
      if (now() - lastMd > 1000) { lastMd = now(); pr.md = { h: mapHash, map: lv.mapObj }; }
    }
    net.presence(pr); net.tick();
  }
  function upsertRemote(key, s) {
    let rp = remotes.get(key);
    if (!rp) { rp = mkPlayer({ auth: false, x: +s.x || 0, y: +s.y || 0 }); rp.tx = rp.x; rp.ty = rp.y; remotes.set(key, rp); }
    rp.id = String(s.id || key); rp.name = String(s.n || 'Hráč').slice(0, 14); rp.col = safeCol(s.c);
    rp.tx = +s.x || 0; rp.ty = +s.y || 0; rp.aim = +s.a || 0; rp.hp = +s.hp || 0; rp.armor = +s.ar || 0; rp.alive = !!s.al;
    rp.prim = GUNS[s.g] && s.g !== 'pistol' && s.g !== 'nade' ? s.g : null; rp.slot = rp.prim ? 'prim' : 'pistol';
    rp.k = s.k | 0; rp.d = s.d | 0; rp.r = s.r | 0; rp.inv = s.iv ? 1 : 0;
    return rp;
  }
  function handleEv(sender, ev) {
    if (ev.t === 's' && GUNS[ev.g] && Array.isArray(ev.a)) {
      const angs = ev.a.slice(0, 8).map(Number).filter(Number.isFinite);
      const owner = ev.o ? String(ev.o) : sender.id, op = byId(owner) || sender;
      if (Number.isFinite(+ev.x) && Number.isFinite(+ev.y)) { spawnShot(owner, +ev.x, +ev.y, angs, ev.g); AU.sfx(GUNS[ev.g].snd, vol(+ev.x, +ev.y) * .8); }
      op.mf = .06;
    } else if (ev.t === 'p') { const cr = lv.crates[ev.i | 0]; if (cr) cr.until = now() + (cr.kind === 'h' ? 15000 : 10000); }
    else if (ev.t === 'k') {
      const by = String(ev.by), vid = String(ev.v || sender.id), victim = byId(vid) || sender, k = byId(by), self = by === vid;
      addFeed(k ? k.name : '?', victim.name, self);
      burst(victim.x, victim.y - 12, victim.col, 26, 320); burst(victim.x, victim.y - 12, '#b3122e', 18, 260);
      AU.sfx('die', vol(victim.x, victim.y) * .8);
      if (!self && k && k.auth) credit(k);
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
      pops.push({ x: cam.x + W / 2, y: cam.y + H / 2 - 40, t: 2.5, txt: 'Hostitel odešel, přepojuji…' });
      setTimeout(() => { if (mode === 'play' && online && !net) connect().catch(() => pops.push({ x: cam.x + W / 2, y: cam.y + H / 2 - 40, t: 3, txt: 'Spojení ztraceno' })); }, 300 + Math.random() * 1200);
    };
    net = n;
    if (n.host && !match) { match = newMatch(); }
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
      const i = p.bot ? botInput(p, dt) : humanInput(p, dt);
      const tg = ((i.r ? 1 : 0) - (i.l ? 1 : 0)) * FS.SPEED;
      p.vx += (tg - p.vx) * Math.min(1, dt * (p.onG ? (slip ? 3.5 : 16) : 7));
      if (i.jump && p.onG) { p.vy = -FS.JUMP; if (p === me) AU.sfx('jump', .7); }
      if (i.down && p.onG) p.drop = .25;
      p.aim = i.aim;
      if (i.swap && p.prim) { p.slot = p.slot === 'prim' ? 'pistol' : 'prim'; if (p === me) AU.sfx('swap'); }
      lv.move(p, dt);
      if (i.fire && p.cool <= 0 && fighting()) fire(p);
      if (i.nade) throwNade(p);
      if (lv.onHazard(p) || p.y > lv.ph + 200) {
        if (fighting()) { p.inv = 0; die(p, p.lastBy && now() - p.lastHitT < 4000 ? p.lastBy : p.id); }
        else respawn(p);
        continue;
      }
      pickups(p);
    }
    updateBullets(dt);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; } if (!q.ring) { q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; } }
    for (const f of feed) f.t -= dt; feed = feed.filter(f => f.t > 0);
    for (const q of pops) { q.t -= dt; q.y -= 30 * dt; } pops = pops.filter(q => q.t > 0);
    shake = Math.max(0, shake - dt * 30);
    if (me && me.alive) {
      const tx = lv.pw <= W ? (lv.pw - W) / 2 : clamp(me.x - W / 2, 0, lv.pw - W);
      const ty = lv.ph <= H ? (lv.ph - H) / 2 : clamp(me.y - H * .55, 0, lv.ph - H);
      const f = Math.min(1, dt * 7); cam.x += (tx - cam.x) * f; cam.y += (ty - cam.y) * f;
    }
  }

  // ---------- kreslení ----------
  function shade(h) { const n = parseInt(h.slice(1), 16); const f = v => Math.round(v * .65); return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')'; }
  function drawPlayer(p, isMe) {
    if (!p.alive) return;
    if (p.inv > 0 && Math.floor(now() / 90) % 2) c.globalAlpha = .45;
    const f = Math.cos(p.aim) >= 0 ? 1 : -1, x = Math.round(p.x), y = Math.round(p.y);
    const ph = Math.abs(p.vx) > 20 ? Math.sin(p.x * .25) * 3 : 0;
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
    if (g === 'rocket') { c.fillStyle = '#55603c'; c.fillRect(-4, -3, d.len + 2, 6); }
    if (g === 'sniper') { c.fillStyle = '#1c1a22'; c.fillRect(6, -5, 6, 3); }
    if (p.mf > 0) { c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(d.len + 4, 0, 5, 0, 7); c.fill(); }
    c.restore(); c.globalAlpha = 1;
    c.font = '600 11px Rubik,sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(p.name, x + 1, y - 33); c.fillStyle = isMe ? '#fff' : p.col; c.fillText(p.name, x, y - 34);
    if (!isMe) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x - 12, y - 31, 24, 3); c.fillStyle = p.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(x - 12, y - 31, 24 * Math.max(0, p.hp) / 100, 3); }
  }
  function render() {
    if (!lv) return;
    c.save();
    c.drawImage(bgCv, 0, 0);
    const sx = shake > 0 ? (Math.random() - .5) * shake : 0, sy = shake > 0 ? (Math.random() - .5) * shake : 0;
    c.translate(Math.round(-cam.x + sx), Math.round(-cam.y + sy));
    if (lv.pw < W || lv.ph < H) { c.fillStyle = lv.theme.solid; c.fillRect(-W, -H, lv.pw + 2 * W, H); c.fillRect(-W, lv.ph, lv.pw + 2 * W, H); c.fillRect(-W, 0, W, lv.ph); c.fillRect(lv.pw, 0, W, lv.ph); }
    c.drawImage(tilesCv, 0, 0);
    const t = now();
    if (lv.theme.lava) { c.fillStyle = 'rgba(255,140,40,' + (.08 + Math.sin(t / 400) * .04) + ')'; c.fillRect(0, lv.ph - T * 3, lv.pw, T * 3); }
    for (const cr of lv.crates) {
      const x = Math.round(cr.x), y = Math.round(cr.y + Math.sin(t / 300 + cr.i) * 1.5);
      if (t < cr.until) { c.strokeStyle = 'rgba(255,255,255,.15)'; c.strokeRect(x - 8, y - 14, 16, 14); continue; }
      if (cr.kind === 'w') { c.fillStyle = '#b5793b'; c.fillRect(x - 8, y - 14, 16, 14); c.fillStyle = '#6b4219'; c.fillRect(x - 8, y - 8, 16, 2); c.fillStyle = '#ffe9b0'; c.font = '800 11px Rubik,sans-serif'; c.textAlign = 'center'; c.fillText('?', x, y - 3); }
      else { c.fillStyle = '#f4f1ea'; c.fillRect(x - 8, y - 14, 16, 14); c.fillStyle = '#e0262f'; c.fillRect(x - 2, y - 12, 4, 10); c.fillRect(x - 6, y - 9, 12, 4); }
    }
    for (const b of bullets) {
      const d = GUNS[b.g];
      if (b.g === 'nade') { c.fillStyle = '#4f7a2a'; c.beginPath(); c.arc(b.x, b.y - 3, 4, 0, 7); c.fill(); c.fillStyle = Math.floor(b.fuse * 8) % 2 ? '#ff5a3c' : '#9be15d'; c.fillRect(b.x - 1, b.y - 8, 2, 2); }
      else if (b.g === 'rocket') { const a = Math.atan2(b.vy, b.vx); c.save(); c.translate(b.x, b.y); c.rotate(a); c.fillStyle = '#c9ccd2'; c.fillRect(-8, -2, 10, 4); c.fillStyle = '#ff9b3d'; c.fillRect(-13, -1.5, 5, 3); c.restore(); if (Math.random() < .6) parts.push({ x: b.x, y: b.y, vx: 0, vy: -20, life: .35, col: 'rgba(190,180,200,.6)', s: 3 }); }
      else { const k = b.g === 'sniper' ? .02 : .012; c.strokeStyle = d.col; c.lineWidth = 2; c.beginPath(); c.moveTo(b.x - b.vx * k, b.y - b.vy * k); c.lineTo(b.x, b.y); c.stroke(); }
    }
    for (const rp of remotes.values()) drawPlayer(rp, false);
    for (const p of locals) drawPlayer(p, p === me);
    for (const q of parts) {
      if (q.ring) { c.strokeStyle = 'rgba(255,220,150,' + (q.life * 3) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(q.x, q.y, q.ring * (1 - q.life * 3) + 10, 0, 7); c.stroke(); continue; }
      c.globalAlpha = Math.min(1, q.life * 2); c.fillStyle = q.col; c.fillRect(q.x, q.y, q.s, q.s); c.globalAlpha = 1;
    }
    c.font = '800 12px Rubik,sans-serif'; c.textAlign = 'center';
    for (const q of pops) { c.globalAlpha = Math.min(1, q.t); c.fillStyle = q.wc ? '#ffd23f' : '#fff'; c.fillText(q.txt, q.x, q.y); c.globalAlpha = 1; }
    if (mode === 'play' && me && me.alive && kbAim) {
      const hx = me.x + Math.cos(me.aim) * 80, hy = me.y - 14 + Math.sin(me.aim) * 80; crosshair(hx, hy);
    }
    c.restore();
    if (mode === 'play') hud();
  }
  function crosshair(hx, hy) {
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(hx, hy, 7, 0, 7);
    c.moveTo(hx - 12, hy); c.lineTo(hx - 4, hy); c.moveTo(hx + 4, hy); c.lineTo(hx + 12, hy); c.moveTo(hx, hy - 12); c.lineTo(hx, hy - 4); c.moveTo(hx, hy + 4); c.lineTo(hx, hy + 12); c.stroke();
  }
  const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function panel(x, y, w, h) { c.fillStyle = 'rgba(15,10,22,.72)'; c.fillRect(x, y, w, h); }
  function hud() {
    const all = allPlayers().slice().sort((a, b) => b.k - a.k);
    // průběh kola nahoře
    c.textAlign = 'center';
    if (match) {
      const lbl = match.ph === 'buy' ? 'Nákup · ' + fmt(match.t) : match.ph === 'fight' ? 'Kolo ' + match.r + ' · ' + fmt(match.t) : 'Konec kola';
      panel(W / 2 - 110, 6, 220, 40);
      c.font = '12px "Press Start 2P",monospace'; c.fillStyle = match.ph === 'buy' ? '#ffd23f' : '#fff'; c.fillText(lbl, W / 2, 26);
      c.font = '600 11px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
      c.fillText((online ? (net ? (remotes.size ? (all.length) + ' hráčů' : 'Čekám na kamarády') + ' · ' + roomCode + (net.host ? ' · hostitel' : '') : 'Přepojuji…') : lv.map.name) + ' · do ' + match.limit, W / 2, 40);
      if (match.ph === 'buy' && !shopOpen) { c.font = '600 12px Rubik,sans-serif'; c.fillStyle = '#ffd23f'; c.fillText('Obchod otevřeš klávesou ' + I.keyName(I.binds.shop[0]), W / 2, 64); }
    } else {
      panel(W / 2 - 150, 6, 300, 30); c.font = '600 13px Rubik,sans-serif'; c.fillStyle = '#fff'; c.fillText(waitingMap ? 'Stahuji mapu od hostitele…' : 'Čekám na hostitele…', W / 2, 26);
    }
    // skóre vlevo
    panel(8, 8, 172, 22 + all.length * 18);
    c.textAlign = 'left'; c.font = '600 11px Rubik,sans-serif'; c.fillStyle = '#b3a6c6'; c.fillText('Hráč', 16, 22); c.textAlign = 'right'; c.fillText('Z / S', 172, 22);
    all.forEach((p, i) => {
      const y = 40 + i * 18; c.textAlign = 'left';
      c.fillStyle = p.col; c.fillRect(16, y - 8, 8, 8);
      c.fillStyle = p === me ? '#fff' : '#e4dbf0'; c.font = (p === me ? '800' : '400') + ' 12px Rubik,sans-serif'; c.fillText(p.name, 30, y);
      c.textAlign = 'right'; c.fillText(p.k + ' / ' + p.d, 172, y);
    });
    // kill feed
    c.textAlign = 'right'; c.font = '600 12px Rubik,sans-serif';
    feed.forEach((f, i) => { c.globalAlpha = Math.min(1, f.t); const w = c.measureText(f.txt).width; panel(W - w - 22, 8 + i * 22, w + 14, 19); c.fillStyle = '#fff'; c.fillText(f.txt, W - 15, 22 + i * 22); c.globalAlpha = 1; });
    if (!me) return;
    // můj stav dole
    panel(8, H - 52, 330, 44);
    c.fillStyle = '#3b2a52'; c.fillRect(16, H - 44, 110, 12); c.fillStyle = me.hp > 40 ? '#5ad65a' : '#ff5a3c'; c.fillRect(16, H - 44, 110 * Math.max(0, me.hp) / 100, 12);
    c.fillStyle = '#3b2a52'; c.fillRect(16, H - 28, 110, 6); c.fillStyle = '#4aa3ff'; c.fillRect(16, H - 28, 110 * me.armor / 50, 6);
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '800 10px Rubik,sans-serif'; c.fillText(Math.max(0, Math.ceil(me.hp)) + ' HP', 20, H - 34);
    const g = gunOf(me);
    c.font = '600 12px Rubik,sans-serif'; c.fillText(GUNS[g].n + (g === 'pistol' ? '  ∞' : '  ' + me.primAmmo), 136, H - 34);
    c.fillStyle = '#9be15d'; c.fillText('Granáty ' + me.nades, 136, H - 17);
    c.fillStyle = '#ffd23f'; c.font = '800 14px Rubik,sans-serif'; c.textAlign = 'right'; c.fillText('$' + me.money, 330, H - 17);
    if (!me.alive && match && match.ph !== 'end') { c.textAlign = 'center'; c.font = '16px "Press Start 2P",monospace'; c.fillStyle = '#fff'; c.fillText('Oživení za ' + Math.max(0, me.resp).toFixed(1), W / 2, H / 2); }
    if (match && match.ph === 'end') {
      panel(0, H / 2 - 70, W, 120); c.textAlign = 'center';
      c.font = '22px "Press Start 2P",monospace'; c.fillStyle = match.win ? match.win.col : '#fff';
      c.fillText(match.win ? match.win.name + ' vyhrává kolo!' : 'Kolo bez vítěze', W / 2, H / 2 - 20);
      c.font = '600 14px Rubik,sans-serif'; c.fillStyle = '#fff'; c.fillText('Další kolo za ' + Math.ceil(match.t) + ' s · vítěz dostane $' + E.win + ', ostatní $' + E.lose, W / 2, H / 2 + 14);
    }
    if (I.act('scores') || (match && match.ph === 'end')) board(all);
    if (!kbAim && me.alive) crosshair(mouse.x, mouse.y);
  }
  function board(all) {
    const rows = all.slice().sort((a, b) => ((match && match.wins[b.id]) || 0) - ((match && match.wins[a.id]) || 0) || b.k - a.k);
    const w = 420, h = 50 + rows.length * 24, x = W / 2 - w / 2, y = H / 2 + 60;
    if (y + h > H - 60) return;
    panel(x, y, w, h); c.font = '600 12px Rubik,sans-serif'; c.fillStyle = '#b3a6c6';
    c.textAlign = 'left'; c.fillText('Hráč', x + 14, y + 22); c.textAlign = 'right'; c.fillText('Vyhraná kola', x + w - 150, y + 22); c.fillText('Zabití', x + w - 80, y + 22); c.fillText('Smrti', x + w - 14, y + 22);
    rows.forEach((p, i) => {
      const yy = y + 46 + i * 24; c.textAlign = 'left'; c.fillStyle = p.col; c.fillRect(x + 14, yy - 9, 10, 10);
      c.fillStyle = '#fff'; c.font = (p === me ? '800' : '400') + ' 13px Rubik,sans-serif'; c.fillText(p.name + (p.bot ? ' (bot)' : ''), x + 30, yy);
      c.textAlign = 'right'; c.fillText(String((match && match.wins[p.id]) || 0), x + w - 150, yy); c.fillText(String(p.k), x + w - 80, yy); c.fillText(String(p.d), x + w - 14, yy);
    });
  }

  let acc = 0, last = now(), shopTick = 0;
  function frame(t) {
    const dt = Math.min(.1, (t - last) / 1000); last = t;
    if (mode === 'play' && lv) {
      acc += dt; while (acc >= STEP) { update(STEP); acc -= STEP; }
      sendState(); I.edges.clear();
      shopTick += dt; if (shopTick > .2) { shopTick = 0; renderShop(); }
      if (match && match.ph === 'buy' && match.t < 3.5 && Math.ceil(match.t) !== frame.lastTick) { frame.lastTick = Math.ceil(match.t); AU.sfx('tick'); }
    } else {
      for (const q of parts) q.life -= dt;
      if (lv) { if (lv.pw <= W) cam.x = (lv.pw - W) / 2; else { cam.x += .3; if (cam.x > lv.pw - W) cam.x = 0; } }
    }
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
    selMap.innerHTML = all.map(m => '<option value="' + m.id + '">' + m.name.replace(/&/g, '&amp;').replace(/</g, '&lt;') + (m.custom ? ' (vlastní)' : '') + ' · ' + FS.THEMES[m.theme].n + '</option>').join('');
    selMap.value = all.some(m => m.id === settings.map) ? settings.map : all[0].id;
  }
  fillMaps();
  selBots.value = String(settings.bots); selLimit.value = String(settings.limit); selTime.value = String(settings.time); chkRot.checked = !!settings.rotate;
  selMap.addEventListener('change', () => { const m = FS.mapStore.get(selMap.value); if (m) loadMap(m); });
  addEventListener('storage', e => { if (e.key === 'prestrelka-maps') fillMaps(); });
  const mv = $('mv'), sv = $('sv'); mv.value = Math.round(AU.mv * 100); sv.value = Math.round(AU.sv * 100);
  mv.addEventListener('input', () => AU.setMusic(mv.value / 100)); sv.addEventListener('input', () => { AU.setSfx(sv.value / 100); AU.sfx('pickup'); });
  const bKeys = $('bKeys'), keysBox = $('keys');
  I.mount($('keyRows'), $('helpKeys'));
  bKeys.addEventListener('click', () => { keysBox.hidden = !keysBox.hidden; bKeys.setAttribute('aria-expanded', !keysBox.hidden); });
  $('bKeyReset').addEventListener('click', () => I.reset());
  if (window.matchMedia && !matchMedia('(pointer:fine)').matches) st.textContent = 'Hra se ovládá klávesnicí (případně myší), na telefonu nepůjde.';

  function readSettings() {
    settings = { map: selMap.value, bots: +selBots.value, limit: +selLimit.value, time: +selTime.value, rotate: chkRot.checked };
  }
  function prepMe() {
    const name = (nm.value.trim() || 'Hráč').slice(0, 14);
    try { localStorage.setItem('prestrelka', JSON.stringify({ n: name, c: myCol, r: codeI.value, s: settings })); } catch (e) {}
    me = mkPlayer({ name, col: myCol });
    bullets = []; parts = []; feed = []; pops = []; evq = []; seq = 0; remotes.clear(); peerSeq.clear();
    match = null; seenR = -1; seenPh = null; waitingMap = false;
  }
  function addBots(n) {
    const bc = FS.COLORS.filter(x => x !== myCol);
    for (let i = 0; i < n; i++) locals.push(mkPlayer({ name: BOTNAMES[i % BOTNAMES.length], col: bc[(i * 2 + 1) % bc.length], bot: true }));
  }
  function start() { menu.hidden = true; mode = 'play'; acc = 0; I.capture = true; I.clear(); AU.init(); AU.music(lv.theme.music); cv.focus(); }
  function startOffline(map) {
    leave(); readSettings(); prepMe(); online = false;
    loadMap(map || FS.mapStore.get(settings.map) || FS.MAPS[0]);
    locals = [me]; addBots(settings.bots);
    match = newMatch(); start();
  }
  let testMap = null;
  bOff.addEventListener('click', () => startOffline(testMap));
  bOn.addEventListener('click', async () => {
    leave(); readSettings();
    roomCode = (codeI.value.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'arena').slice(0, 30); codeI.value = roomCode;
    bOn.disabled = true; st.textContent = 'Připojuji…';
    prepMe(); online = true;
    loadMap(FS.mapStore.get(settings.map) || FS.MAPS[0]);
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
    if (e.code === 'Escape') { if (shopOpen) setShop(false); else toMenu(); return; }
    if (I.binds.shop.includes(e.code)) { if (match && match.ph === 'buy') setShop(!shopOpen); return; }
    const dg = /^Digit([1-9])$/.exec(e.code) || /^Numpad([1-9])$/.exec(e.code);
    if (dg && shopOpen && me) { const it = FS.SHOP[+dg[1] - 1]; if (it) buy(me, it); }
  };
  function mpos(e) { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; }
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
      if (m) { testMode = true; testMap = m; document.querySelectorAll('a[href="editor.html"]').forEach(a => { a.href = 'editor.html#posledni'; a.textContent = 'Zpět do editoru'; }); st.textContent = 'Testuješ mapu z editoru: „' + FS.normalizeMap(m).name + '“. Klikni na Hrát s boty.'; loadMap(m); }
    } catch (e) {}
  }
  AU.music('menu');
  requestAnimationFrame(frame);

  // pro testy
  FS._game = { get locals() { return locals; }, get remotes() { return remotes; }, get match() { return match; }, get net() { return net; }, get me() { return me; }, get lv() { return lv; }, update, buy, startOffline, toMenu, connect: () => bOn.click(), loadMap, step: dt => { update(dt); sendState(); } };
})(window.FS);
