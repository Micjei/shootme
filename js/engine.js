// Mapa, kolize, fyzika a kreslení dlaždic
(function (FS) {
  const T = FS.T;
  const VALID = /[ #x=^~BTLSWH]/;
  const SOLID = { '#': 1, 'x': 1 };

  // Uvede mapu do bezpečného tvaru: obdélník, jen platné znaky, rozumná velikost
  FS.normalizeMap = function (m) {
    m = m && typeof m === 'object' ? m : {};
    const rows = Array.isArray(m.tiles) ? m.tiles.map(r => String(r)) : [];
    const w = Math.max(20, Math.min(120, m.w | 0 || Math.max(0, ...rows.map(r => r.length))));
    const h = Math.max(14, Math.min(70, m.h | 0 || rows.length));
    const tiles = [];
    for (let y = 0; y < h; y++) {
      const r = (rows[y] || '').slice(0, w).padEnd(w, ' ');
      tiles.push([...r].map(ch => VALID.test(ch) ? ch : ' ').join(''));
    }
    return {
      id: String(m.id || 'mapa').replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'mapa',
      name: String(m.name || 'Bez názvu').slice(0, 40),
      theme: FS.THEMES[m.theme] ? m.theme : 'dusk',
      w, h, tiles
    };
  };

  FS.Level = function (map) {
    const m = FS.normalizeMap(map);
    this.map = m; this.w = m.w; this.h = m.h; this.pw = m.w * T; this.ph = m.h * T;
    this.theme = FS.THEMES[m.theme];
    this.rows = m.tiles;
    this.spawns = []; this.spots = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tiles[y][x] === 'S') this.spawns.push({ x: x * T + T / 2, y: y * T + T });
    if (!this.spawns.length) this.spawns.push({ x: this.pw / 2, y: T * 2 });
    for (const s of this.spawns) { const o = { x: s.x, y: s.y, w: 14, h: 24, vx: 0, vy: 0 }; for (let k = 0; k < 600 && !o.onG; k++) this.move(o, FS.STEP); s.y = o.y; }
    // místa, kde se můžou objevit bedny a lékárničky: volné políčko s pevnou zemí nebo plošinou pod sebou
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      const here = this.tile(x, y), below = this.tile(x, y + 1), above = this.tile(x, y - 1);
      if (here === ' ' && !this.isWaterCell(x, y) && (below === '#' || below === '=') && above !== '#') this.spots.push({ x: x * T + T / 2, y: (y + 1) * T });
    }
    if (!this.spots.length) this.spots = this.spawns.slice();
  };
  const L = FS.Level.prototype;
  L.raw = function (x, y) { if (x < 0 || x >= this.w || y < 0 || y >= this.h) return '#'; return this.rows[y][x]; };
  // Pro kolize: '#' pevné, '=' plošina, '^' nebezpečí, jinak volno
  L.tile = function (x, y) {
    const t = this.raw(x, y);
    return SOLID[t] ? '#' : t === '=' || t === '^' ? t : ' ';
  };
  L.isWaterCell = function (x, y) { return this.raw(x, y) === '~'; };
  L.inWater = function (px, py) { return this.isWaterCell(Math.floor(px / T), Math.floor(py / T)); };
  L.solidAt = function (x, y) { return this.tile(Math.floor(x / T), Math.floor(y / T)) === '#'; };
  L.boxHit = function (b) {
    const l = b.x - b.w / 2, r = b.x + b.w / 2 - .001, t = b.y - b.h, bt = b.y - .001;
    for (let y = Math.floor(t / T); y <= Math.floor(bt / T); y++)
      for (let x = Math.floor(l / T); x <= Math.floor(r / T); x++)
        if (this.tile(x, y) === '#') return true;
    return false;
  };
  L.onHazard = function (b) {
    const l = Math.floor((b.x - b.w / 2 + 2) / T), r = Math.floor((b.x + b.w / 2 - 2) / T);
    const y = Math.floor((b.y - 1) / T);
    for (let x = l; x <= r; x++) if (this.tile(x, y) === '^' && b.y > y * T + T * .45) return true;
    return false;
  };
  // Pohyb tělesa s kolizemi. Ve vodě je menší gravitace a pomalé padání.
  L.move = function (b, dt) {
    const wet = this.inWater(b.x, b.y - b.h / 2);
    b.wet = wet;
    b.vy = Math.min(b.vy + FS.G * (wet ? .3 : 1) * dt, wet ? 140 : 900); b.hitX = false; b.landed = false; b.imp = 0;
    b.x += b.vx * dt * (wet ? .7 : 1);
    if (this.boxHit(b)) {
      if (b.vx > 0) b.x = Math.floor((b.x + b.w / 2) / T) * T - b.w / 2 - .01;
      else b.x = (Math.floor((b.x - b.w / 2) / T) + 1) * T + b.w / 2 + .01;
      b.hitX = true; b.impX = b.vx; b.vx = 0;
    }
    const pb = b.y; b.y += b.vy * dt; b.onG = false;
    if (b.vy > 0) {
      let land = this.boxHit(b);
      if (!land && !(b.drop > 0)) {
        const row = Math.floor(b.y / T);
        if (pb <= row * T + .5) {
          const l = Math.floor((b.x - b.w / 2) / T), r = Math.floor((b.x + b.w / 2 - .001) / T);
          for (let x = l; x <= r; x++) if (this.tile(x, row) === '=') land = true;
        }
      }
      if (land) { b.y = Math.floor(b.y / T) * T; b.imp = b.vy; b.vy = 0; b.onG = b.landed = true; }
    } else if (b.vy < 0 && this.boxHit(b)) {
      b.y = (Math.floor((b.y - b.h) / T) + 1) * T + b.h + .01; b.vy = 0;
    }
  };
  L.los = function (x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i < n; i++) if (this.solidAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  };
  L.renderTiles = function (doc) {
    const cv = (doc || document).createElement('canvas'); cv.width = this.pw; cv.height = this.ph;
    FS.drawTiles(cv.getContext('2d'), this, this.theme, 0, 0, this.w, this.h);
    return cv;
  };
  L.renderWater = function (doc) {
    const cv = (doc || document).createElement('canvas'); cv.width = this.pw; cv.height = this.ph;
    FS.drawWater(cv.getContext('2d'), this, this.theme);
    return cv;
  };

  // ---------- kreslení (sdílí hra i editor) ----------
  const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  function drawTree(b, th, px, py, x, y) {
    const bx = px + T / 2, by = py + T;
    if (th.tree === 'palm') {
      b.strokeStyle = '#8a5a2b'; b.lineWidth = 5; b.beginPath(); b.moveTo(bx, by); b.quadraticCurveTo(bx + 10, by - 40, bx + 4, by - 66); b.stroke();
      b.fillStyle = th.leaf;
      for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * .55; b.beginPath(); b.ellipse(bx + 4 + Math.cos(a) * 16, by - 66 + Math.sin(a) * 8 + 6, 18, 5, a, 0, 7); b.fill(); }
      b.fillStyle = '#6b3f1a'; b.beginPath(); b.arc(bx + 2, by - 62, 4, 0, 7); b.fill();
    } else if (th.tree === 'pine') {
      b.fillStyle = '#5a3a22'; b.fillRect(bx - 3, by - 14, 6, 14);
      for (let i = 0; i < 3; i++) {
        const w = 26 - i * 6, yy = by - 12 - i * 18;
        b.fillStyle = th.leaf; b.beginPath(); b.moveTo(bx - w, yy); b.lineTo(bx, yy - 26); b.lineTo(bx + w, yy); b.fill();
        b.fillStyle = '#f2fbff'; b.beginPath(); b.moveTo(bx - w * .45, yy - 14); b.lineTo(bx, yy - 26); b.lineTo(bx + w * .45, yy - 14); b.fill();
      }
    } else if (th.tree === 'dead') {
      b.strokeStyle = '#1a0f0f'; b.lineWidth = 4; b.beginPath(); b.moveTo(bx, by); b.lineTo(bx, by - 50);
      b.moveTo(bx, by - 30); b.lineTo(bx - 14, by - 44); b.moveTo(bx, by - 40); b.lineTo(bx + 16, by - 56); b.moveTo(bx - 7, by - 37); b.lineTo(bx - 10, by - 52); b.stroke();
    } else {
      b.fillStyle = '#5a3a22'; b.fillRect(bx - 3, by - 24, 6, 24);
      b.fillStyle = th.leaf; b.beginPath(); b.arc(bx, by - 34, 16, 0, 7); b.arc(bx - 10, by - 26, 11, 0, 7); b.arc(bx + 10, by - 27, 11, 0, 7); b.fill();
      b.fillStyle = 'rgba(255,255,255,.08)'; b.beginPath(); b.arc(bx - 4, by - 40, 7, 0, 7); b.fill();
    }
  }
  function drawLamp(b, th, px, py) {
    const bx = px + T / 2, by = py + T;
    b.fillStyle = '#23232b'; b.fillRect(bx - 2, by - 56, 4, 56); b.fillRect(bx - 2, by - 56, 12, 3);
    const g = b.createRadialGradient(bx + 9, by - 50, 2, bx + 9, by - 50, 40);
    g.addColorStop(0, 'rgba(255,230,150,.55)'); g.addColorStop(1, 'rgba(255,230,150,0)');
    b.fillStyle = g; b.beginPath(); b.arc(bx + 9, by - 50, 40, 0, 7); b.fill();
    b.fillStyle = '#ffe9a8'; b.fillRect(bx + 5, by - 53, 8, 4);
  }
  FS.drawTiles = function (b, lv, th, x0, y0, x1, y1) {
    const raw = (x, y) => lv.raw ? lv.raw(x, y) : lv.rows[y][x];
    // 1) budovy v pozadí
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const rt = raw(x, y);
      const nb = raw(x - 1, y) === 'B' || raw(x + 1, y) === 'B' || raw(x, y - 1) === 'B' || raw(x, y + 1) === 'B';
      if (rt !== 'B' && !((rt === 'S' || rt === '=' || rt === 'L') && nb)) continue;
      const px = x * T, py = y * T;
      b.fillStyle = th.wall; b.fillRect(px, py, T, T);
      b.fillStyle = 'rgba(0,0,0,.18)'; b.fillRect(px, py + T - 2, T, 2);
      if ((x + y) % 2 === 0) { const lit = hash(x, y) % 3 !== 0; b.fillStyle = lit ? th.win : 'rgba(0,0,0,.35)'; b.fillRect(px + 7, py + 6, 10, 12); b.fillStyle = 'rgba(0,0,0,.3)'; b.fillRect(px + 11, py + 6, 2, 12); }
      if (y > 0 && raw(x, y - 1) !== 'B' && raw(x, y - 1) !== '#') { b.fillStyle = 'rgba(0,0,0,.35)'; b.fillRect(px, py, T, 3); }
    }
    // 2) stromy a lampy
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = raw(x, y), px = x * T, py = y * T;
      if (t === 'T') drawTree(b, th, px, py, x, y);
      else if (t === 'L') drawLamp(b, th, px, py);
    }
    // 3a) lehký 3D dojem: stín pod bloky, horní a boční stěna (hloubka D)
    const D = 5, solid = (x, y) => !!SOLID[raw(x, y)];
    const quad = (pts, col) => { b.fillStyle = col; b.beginPath(); b.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) b.lineTo(pts[i], pts[i + 1]); b.closePath(); b.fill(); };
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = raw(x, y), px = x * T, py = y * T;
      if (SOLID[t] && !solid(x, y + 1) && raw(x, y + 1) !== '=') { b.fillStyle = 'rgba(0,0,0,.26)'; b.fillRect(px + 3, py + T, T, 6); b.fillStyle = 'rgba(0,0,0,.12)'; b.fillRect(px + 3, py + T + 6, T, 4); }
      if (t === '=' && raw(x, y + 1) !== '=' && !solid(x, y + 1)) { b.fillStyle = 'rgba(0,0,0,.18)'; b.fillRect(px + 3, py + 11, T, 5); }
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = raw(x, y), px = x * T, py = y * T;
      if (t === '#' || t === 'x') {
        const top = t === 'x' ? '#c08a55' : th.top, side = t === 'x' ? '#5a3a1c' : th.solid;
        if (!solid(x, y - 1)) quad([px, py, px + T, py, px + T + D, py - D, px + D, py - D], top);
        if (!solid(x + 1, y)) { quad([px + T, py, px + T + D, py - D, px + T + D, py + T - D, px + T, py + T], side); quad([px + T, py, px + T + D, py - D, px + T + D, py + T - D, px + T, py + T], 'rgba(0,0,0,.38)'); }
      } else if (t === '=') {
        quad([px, py, px + T, py, px + T + 4, py - 4, px + 4, py - 4], th.plat);
        quad([px, py, px + T, py, px + T + 4, py - 4, px + 4, py - 4], 'rgba(255,255,255,.22)');
        if (raw(x + 1, y) !== '=') { quad([px + T, py, px + T + 4, py - 4, px + T + 4, py + 4, px + T, py + 8], th.plat); quad([px + T, py, px + T + 4, py - 4, px + T + 4, py + 4, px + T, py + 8], 'rgba(0,0,0,.4)'); }
      }
    }
    // 3) pevné a nebezpečné dlaždice
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = raw(x, y), px = x * T, py = y * T;
      if (t === '#') {
        b.fillStyle = th.solid; b.fillRect(px, py, T, T);
        b.fillStyle = th.line; b.fillRect(px, py + T / 2, T, 1);
        b.fillRect(px + ((y % 2) ? 6 : 16), py, 1, T / 2); b.fillRect(px + ((y % 2) ? 16 : 6), py + T / 2, 1, T / 2);
        if (y > 0 && !SOLID[raw(x, y - 1)]) { b.fillStyle = th.topD; b.fillRect(px, py, T, 2); }
        if (!SOLID[raw(x - 1, y)]) { b.fillStyle = 'rgba(255,255,255,.08)'; b.fillRect(px, py, 2, T); }
      } else if (t === 'x') {
        b.fillStyle = '#9a6a3a'; b.fillRect(px, py, T, T);
        b.fillStyle = '#6b4520'; b.fillRect(px, py, T, 3); b.fillRect(px, py + T - 3, T, 3); b.fillRect(px, py, 3, T); b.fillRect(px + T - 3, py, 3, T);
        b.strokeStyle = '#6b4520'; b.lineWidth = 3; b.beginPath(); b.moveTo(px + 3, py + 3); b.lineTo(px + T - 3, py + T - 3); b.moveTo(px + T - 3, py + 3); b.lineTo(px + 3, py + T - 3); b.stroke();
      } else if (t === '=') {
        b.fillStyle = th.plat; b.fillRect(px, py, T, 8);
        b.fillStyle = th.stripe;
        for (let s = 0; s < T; s += 8) { b.beginPath(); b.moveTo(px + s, py + 8); b.lineTo(px + s + 4, py); b.lineTo(px + s + 7, py); b.lineTo(px + s + 3, py + 8); b.fill(); }
        b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(px, py + 8, T, 3);
      } else if (t === '^') {
        if (th.lava) {
          b.fillStyle = th.haz; b.fillRect(px, py + 10, T, T - 10);
          if (y > 0 && raw(x, y - 1) === '^') b.fillRect(px, py, T, 10);
          else { b.fillStyle = th.hazBase; b.fillRect(px, py + 10, T, 3); }
          b.fillStyle = th.hazBase; b.fillRect(px + 5, py + 16, 3, 2); b.fillRect(px + 15, py + 20, 4, 2);
        } else if (th.cactus) {
          b.fillStyle = th.haz; b.fillRect(px + 9, py + 2, 7, T - 2); b.fillRect(px + 3, py + 8, 4, 8); b.fillRect(px + 3, py + 8, 7, 3); b.fillRect(px + 17, py + 5, 4, 9); b.fillRect(px + 14, py + 11, 7, 3);
          b.fillStyle = th.hazBase; b.fillRect(px + 11, py + 4, 1, T - 6);
        } else {
          b.fillStyle = th.hazBase; b.fillRect(px, py + T - 4, T, 4);
          b.fillStyle = th.haz;
          for (let s = 0; s < 3; s++) { b.beginPath(); b.moveTo(px + s * 8, py + T - 4); b.lineTo(px + s * 8 + 4, py + 9); b.lineTo(px + s * 8 + 8, py + T - 4); b.fill(); }
        }
      }
    }
  };
  FS.drawWater = function (b, lv, th) {
    const raw = (x, y) => lv.raw ? lv.raw(x, y) : lv.rows[y][x];
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      if (raw(x, y) !== '~') continue;
      const px = x * T, py = y * T;
      b.fillStyle = th.water; b.fillRect(px, py, T, T);
      if (y === 0 || raw(x, y - 1) !== '~') {
        b.fillStyle = th.waterTop; b.globalAlpha = .7;
        for (let s = 0; s < T; s += 6) b.fillRect(px + s, py + ((s / 6 + x) % 2 ? 1 : 3), 4, 2);
        b.globalAlpha = 1;
      }
    }
  };

  // Pozadí podle tématu
  FS.renderBackground = function (doc, th, w, h) {
    const cv = (doc || document).createElement('canvas'); cv.width = w; cv.height = h;
    const b = cv.getContext('2d');
    const gr = b.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, th.sky[0]); gr.addColorStop(.55, th.sky[1]); gr.addColorStop(1, th.sky[2]);
    b.fillStyle = gr; b.fillRect(0, 0, w, h);
    if (th.stars) { b.fillStyle = 'rgba(255,240,220,.7)'; for (let i = 0; i < 110; i++) b.fillRect((i * 137) % w, (i * 71) % (h * .45), 1.5, 1.5); }
    b.fillStyle = th.orb; b.beginPath(); b.arc(w * .8, h * .3, 40, 0, 7); b.fill();
    if (th === FS.THEMES.desert) {
      b.fillStyle = th.far;
      for (let x = -100; x < w + 200; x += 260) { b.beginPath(); b.moveTo(x, h); b.lineTo(x + 130, h - 180 - (x % 3) * 20); b.lineTo(x + 260, h); b.fill(); }
    } else if (th === FS.THEMES.ice) {
      for (let x = -60; x < w + 100; x += 150) {
        const pk = h - 260 - (x % 5) * 15;
        b.fillStyle = th.far; b.beginPath(); b.moveTo(x, h); b.lineTo(x + 75, pk); b.lineTo(x + 150, h); b.fill();
        b.fillStyle = '#fff'; b.beginPath(); b.moveTo(x + 52, pk + 55); b.lineTo(x + 75, pk); b.lineTo(x + 98, pk + 55); b.fill();
      }
    } else if (th === FS.THEMES.lava) {
      b.fillStyle = th.far; b.beginPath(); b.moveTo(w * .15, h); b.lineTo(w * .42, h * .3); b.lineTo(w * .58, h * .3); b.lineTo(w * .85, h); b.fill();
      b.fillStyle = 'rgba(255,90,20,.6)'; b.fillRect(w * .43, h * .3, w * .14, 6);
      b.fillStyle = 'rgba(70,40,40,.5)'; for (let i = 0; i < 5; i++) { b.beginPath(); b.arc(w * .5 + i * 30 - 60, h * .22 - i * 20, 30 + i * 6, 0, 7); b.fill(); }
    } else if (th === FS.THEMES.harbor) {
      b.fillStyle = 'rgba(255,255,255,.8)'; [[.15, .15], [.45, .1], [.7, .2]].forEach(([fx, fy]) => { b.beginPath(); b.ellipse(w * fx, h * fy, 50, 14, 0, 0, 7); b.ellipse(w * fx + 30, h * fy - 8, 30, 12, 0, 0, 7); b.fill(); });
      b.fillStyle = th.far; b.fillRect(0, h * .55, w, h * .45);
      b.fillStyle = th.near; for (let x = 0; x < w; x += 90) b.fillRect(x, h * .55 - 20 - (x % 4) * 10, 50, 40);
    } else {
      b.fillStyle = th.far;
      for (let x = 0; x < w; x += 60) { const hh = 110 + ((x * 37) % 160); b.fillRect(x, h - hh, 52, hh); }
      b.fillStyle = th.lights; for (let i = 0; i < 120; i++) b.fillRect((i * 97) % w, h - 30 - ((i * 53) % 200), 4, 4);
      b.fillStyle = th.near;
      for (let x = 90; x < w; x += 210) { const hh = 170 + (x % 70); b.fillRect(x, h - hh, 18, hh); b.fillRect(x - 14, h - hh * .55, 46, hh * .55); }
    }
    return cv;
  };
})(window.FS);
