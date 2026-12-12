// Mapa, kolize a fyzika
(function (FS) {
  const T = FS.T;
  const VALID = /[ #=^SWH]/;

  // Uvede mapu do bezpečného tvaru: obdélník, jen platné znaky, rozumná velikost
  FS.normalizeMap = function (m) {
    m = m && typeof m === 'object' ? m : {};
    let rows = Array.isArray(m.tiles) ? m.tiles.map(r => String(r)) : [];
    let w = Math.max(20, Math.min(160, m.w | 0 || Math.max(0, ...rows.map(r => r.length))));
    let h = Math.max(14, Math.min(80, m.h | 0 || rows.length));
    const tiles = [];
    for (let y = 0; y < h; y++) {
      let r = (rows[y] || '').slice(0, w).padEnd(w, ' ');
      r = [...r].map(ch => VALID.test(ch) ? ch : ' ').join('');
      tiles.push(r);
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
    this.spawns = []; this.crates = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const ch = m.tiles[y][x];
      if (ch === 'S') this.spawns.push({ x: x * T + T / 2, y: y * T + T });
      if (ch === 'W' || ch === 'H') this.crates.push({ i: this.crates.length, kind: ch === 'W' ? 'w' : 'h', x: x * T + T / 2, y: y * T + T, w: 16, h: 14, vx: 0, vy: 0, until: 0 });
    }
    if (!this.spawns.length) this.spawns.push({ x: this.pw / 2, y: T * 2 });
    for (const c of this.crates) for (let k = 0; k < 600 && !c.onG; k++) this.move(c, FS.STEP);
    for (const s of this.spawns) { const o = { x: s.x, y: s.y, w: 14, h: 24, vx: 0, vy: 0 }; for (let k = 0; k < 600 && !o.onG; k++) this.move(o, FS.STEP); s.y = o.y; }
  };
  const L = FS.Level.prototype;
  L.tile = function (x, y) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return '#';
    const t = this.rows[y][x];
    return t === '#' || t === '=' || t === '^' ? t : ' ';
  };
  L.solidAt = function (x, y) { return this.tile(Math.floor(x / T), Math.floor(y / T)) === '#'; };
  L.boxHit = function (b, ch) {
    ch = ch || '#';
    const l = b.x - b.w / 2, r = b.x + b.w / 2 - .001, t = b.y - b.h, bt = b.y - .001;
    for (let y = Math.floor(t / T); y <= Math.floor(bt / T); y++)
      for (let x = Math.floor(l / T); x <= Math.floor(r / T); x++)
        if (this.tile(x, y) === ch) return true;
    return false;
  };
  // Bodáky: zraní, když se jich dotkneš spodní třetinou dlaždice
  L.onHazard = function (b) {
    const l = Math.floor((b.x - b.w / 2 + 2) / T), r = Math.floor((b.x + b.w / 2 - 2) / T);
    const y = Math.floor((b.y - 1) / T);
    for (let x = l; x <= r; x++) if (this.tile(x, y) === '^' && b.y > y * T + T * .45) return true;
    return false;
  };
  L.move = function (b, dt) {
    b.vy = Math.min(b.vy + FS.G * dt, 900); b.hitX = false; b.landed = false; b.imp = 0;
    b.x += b.vx * dt;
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

  // Vykreslí dlaždice mapy do samostatného plátna (kreslí se jednou)
  L.renderTiles = function (doc) {
    const th = this.theme;
    const cv = (doc || document).createElement('canvas'); cv.width = this.pw; cv.height = this.ph;
    const b = cv.getContext('2d');
    FS.drawTiles(b, this, th, 0, 0, this.w, this.h);
    return cv;
  };

  // Sdílené kreslení dlaždic (hra i editor)
  FS.drawTiles = function (b, lv, th, x0, y0, x1, y1) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = lv.tile(x, y), px = x * T, py = y * T;
      if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
      if (t === '#') {
        b.fillStyle = th.solid; b.fillRect(px, py, T, T);
        b.fillStyle = th.line; b.fillRect(px, py + T / 2, T, 1);
        b.fillRect(px + ((y % 2) ? 6 : 16), py, 1, T / 2); b.fillRect(px + ((y % 2) ? 16 : 6), py + T / 2, 1, T / 2);
        if (lv.tile(x, y - 1) !== '#') { b.fillStyle = th.top; b.fillRect(px, py, T, 4); b.fillStyle = th.topD; b.fillRect(px, py + 4, T, 2); }
      } else if (t === '=') {
        b.fillStyle = th.plat; b.fillRect(px, py, T, 8);
        b.fillStyle = th.stripe;
        for (let s = 0; s < T; s += 8) { b.beginPath(); b.moveTo(px + s, py + 8); b.lineTo(px + s + 4, py); b.lineTo(px + s + 7, py); b.lineTo(px + s + 3, py + 8); b.fill(); }
        b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(px, py + 8, T, 3);
      } else if (t === '^') {
        if (th.lava) {
          b.fillStyle = th.haz; b.fillRect(px, py + 10, T, T - 10);
          b.fillStyle = th.hazBase; b.fillRect(px, py + 10, T, 3);
          b.fillRect(px + 5, py + 16, 3, 2); b.fillRect(px + 15, py + 20, 4, 2);
        } else {
          b.fillStyle = th.hazBase; b.fillRect(px, py + T - 4, T, 4);
          b.fillStyle = th.haz;
          for (let s = 0; s < 3; s++) { b.beginPath(); b.moveTo(px + s * 8, py + T - 4); b.lineTo(px + s * 8 + 4, py + 9); b.lineTo(px + s * 8 + 8, py + T - 4); b.fill(); }
        }
      }
    }
  };

  // Pozadí podle tématu (na velikost obrazovky, posouvá se pomaleji než mapa)
  FS.renderBackground = function (doc, th, w, h) {
    const cv = (doc || document).createElement('canvas'); cv.width = w; cv.height = h;
    const b = cv.getContext('2d');
    const gr = b.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, th.sky[0]); gr.addColorStop(.55, th.sky[1]); gr.addColorStop(1, th.sky[2]);
    b.fillStyle = gr; b.fillRect(0, 0, w, h);
    if (th.stars) { b.fillStyle = 'rgba(255,240,220,.7)'; for (let i = 0; i < 90; i++) b.fillRect((i * 137) % w, (i * 71) % (h * .4), 1.5, 1.5); }
    b.fillStyle = th.orb; b.beginPath(); b.arc(w * .78, h * .55, 44, 0, 7); b.fill();
    if (th === FS.THEMES.desert) {
      b.fillStyle = th.far;
      for (let x = -100; x < w + 200; x += 260) { b.beginPath(); b.moveTo(x, h); b.lineTo(x + 130, h - 150 - (x % 3) * 20); b.lineTo(x + 260, h); b.fill(); }
    } else if (th === FS.THEMES.ice) {
      b.fillStyle = th.far;
      for (let x = -60; x < w + 100; x += 140) { b.beginPath(); b.moveTo(x, h); b.lineTo(x + 70, h - 200 - (x % 5) * 15); b.lineTo(x + 140, h); b.fill(); }
      b.fillStyle = '#fff'; for (let x = -60; x < w + 100; x += 140) { b.beginPath(); b.moveTo(x + 50, h - 140 - (x % 5) * 10); b.lineTo(x + 70, h - 200 - (x % 5) * 15); b.lineTo(x + 90, h - 140 - (x % 5) * 10); b.fill(); }
    } else if (th === FS.THEMES.lava) {
      b.fillStyle = th.far; b.beginPath(); b.moveTo(w * .2, h); b.lineTo(w * .45, h * .35); b.lineTo(w * .55, h * .35); b.lineTo(w * .8, h); b.fill();
      b.fillStyle = 'rgba(255,90,20,.6)'; b.fillRect(w * .46, h * .35, w * .08, 6);
    } else {
      b.fillStyle = th.far;
      for (let x = 0; x < w; x += 60) { const hh = 90 + ((x * 37) % 130); b.fillRect(x, h - hh, 52, hh); }
      b.fillStyle = th.lights; for (let i = 0; i < 70; i++) b.fillRect((i * 97) % w, h - 30 - ((i * 53) % 150), 4, 4);
      b.fillStyle = th.near;
      [[90, 170], [300, 220], [520, 190], [700, 240], [880, 180]].forEach(([x, hh]) => { b.fillRect(x, h - hh, 18, hh); b.fillRect(x - 14, h - hh * .55, 46, hh * .55); });
    }
    return cv;
  };
})(window.FS);
