// Vygeneruje js/maps.js z popisu map (spouští se jen při vývoji: node tools/build-maps.js)
const fs = require('fs');
function Map(w, h) { this.w = w; this.h = h; this.g = Array.from({ length: h }, () => Array(w).fill(' ')); }
Map.prototype.fill = function (x, y, w, h, ch) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.g[j][i] = ch; return this; };
Map.prototype.set = function (x, y, ch) { return this.fill(x, y, 1, 1, ch); };
Map.prototype.frame = function () { this.fill(0, 0, 1, this.h, '#').fill(this.w - 1, 0, 1, this.h, '#').fill(0, this.h - 1, this.w, 1, '#'); return this; };
Map.prototype.rows = function () { return this.g.map(r => r.join('')); };
const maps = [];

// 1) Továrna – původní mapa
{
  const RAW = ["", "", "  S                W               S", "======          ======          ======", "", "", "          H                  H", "        =======          =======", "                  ##", "  W               ##              W", "#####             ##             #####", "", "     ====                    ====", "            ===============", "   S                              S", "  =====                       =====", "              W        H", "                     ##", "    S      ##        ##       ##   S", "######################################"];
  const m = new Map(40, 22); m.frame();
  RAW.forEach((r, i) => { for (let x = 0; x < 38; x++) if (r[x] && r[x] !== ' ') m.set(x + 1, i + 1, r[x]); });
  maps.push({ id: 'tovarna', name: 'Továrna', theme: 'dusk', tiles: m.rows() });
}

// 2) Noční město – střechy domů, mezi nimi uličky s neonovými bodáky
{
  const m = new Map(72, 26); m.frame();
  const B = [[1, 10, 17], [13, 20, 14], [23, 32, 18], [35, 38, 11], [41, 50, 16], [53, 60, 13], [63, 70, 17]];
  for (const [a, b, t] of B) m.fill(a, t, b - a + 1, 26 - t, '#');
  m.fill(1, 24, 70, 1, '^');
  for (const [a, b, t] of B) m.fill(a, t, b - a + 1, 26 - t, '#');
  // okna (vnitřek domu zůstává pevný, jen ozdoba přes plošiny ne)
  // římsy a billboardy
  [[31, 15, 2], [41, 13, 2], [3, 13, 5], [15, 10, 5], [25, 14, 5], [44, 12, 5], [55, 9, 5], [64, 13, 5], [34, 7, 6]].forEach(([x, y, w]) => m.fill(x, y, w, 1, '='));
  [[4, 16], [16, 13], [27, 17], [36, 10], [45, 15], [56, 12], [66, 16], [36, 6]].forEach(([x, y]) => m.set(x, y, 'S'));
  m.set(17, 9, 'W'); m.set(57, 8, 'W'); m.set(36, 5, 'W'); m.set(5, 12, 'W'); m.set(66, 12, 'W');
  m.set(28, 13, 'H'); m.set(47, 11, 'H');
  maps.push({ id: 'mesto', name: 'Noční město', theme: 'night', tiles: m.rows() });
}

// 3) Poušť – duny, pyramida uprostřed a dvě odstřelovací věže
{
  const m = new Map(60, 24); m.frame();
  for (let x = 1; x < 59; x++) {
    let top = 21;
    if (x >= 8 && x <= 14) top = 20 - (x >= 10 && x <= 12 ? 1 : 0);
    if (x >= 45 && x <= 51) top = 20 - (x >= 47 && x <= 49 ? 1 : 0);
    if (x >= 21 && x <= 38) top = Math.max(13, 21 - Math.min(x - 21, 38 - x));
    m.fill(x, top, 1, 23 - top, '#');
  }
  m.fill(2, 11, 1, 10, '#').fill(9, 11, 1, 9, '#');
  m.fill(2, 15, 8, 1, '=').fill(2, 11, 8, 1, '=');
  m.fill(50, 11, 1, 9, '#').fill(57, 11, 1, 10, '#');
  m.fill(50, 15, 8, 1, '=').fill(50, 11, 8, 1, '=');
  m.fill(14, 15, 6, 1, '=').fill(40, 15, 6, 1, '=').fill(26, 9, 8, 1, '=');
  m.set(16, 20, '^').set(17, 20, '^').set(42, 20, '^').set(43, 20, '^');
  [[4, 14], [55, 14], [6, 20], [53, 20], [29, 12], [18, 20], [41, 20], [30, 8]].forEach(([x, y]) => m.set(x, y, 'S'));
  m.set(5, 10, 'W'); m.set(54, 10, 'W'); m.set(30, 8, 'W'); m.set(16, 14, 'W');
  m.set(43, 14, 'H'); m.set(25, 16, 'H');
  maps.push({ id: 'poust', name: 'Poušť', theme: 'desert', tiles: m.rows() });
}

// 4) Ledovec – vysoká věž, klouže to, dole jáma s rampouchy
{
  const m = new Map(40, 34); m.frame();
  m.fill(16, 32, 8, 1, '^');
  const P = [[29, '=', 2, 11], [29, '=', 27, 11], [29, '#', 15, 10],
    [25, '=', 8, 24],
    [21, '#', 1, 8], [21, '=', 15, 10], [21, '#', 31, 8],
    [17, '=', 5, 10], [17, '=', 25, 10],
    [13, '=', 1, 6], [13, '#', 16, 8], [13, '=', 33, 6],
    [9, '=', 8, 8], [9, '=', 24, 8],
    [5, '=', 14, 12]];
  for (const [y, ch, x, w] of P) m.fill(x, y, w, 1, ch);
  [[4, 32], [35, 32], [4, 28], [35, 28], [20, 24], [3, 20], [36, 20], [19, 12]].forEach(([x, y]) => m.set(x, y, 'S'));
  m.set(19, 4, 'W'); m.set(4, 12, 'W'); m.set(35, 12, 'W'); m.set(19, 28, 'W');
  m.set(10, 16, 'H'); m.set(29, 16, 'H');
  maps.push({ id: 'ledovec', name: 'Ledovec', theme: 'ice', tiles: m.rows() });
}

// 5) Sopka – ostrůvky nad lávou
{
  const m = new Map(50, 22); m.frame();
  m.fill(1, 20, 48, 1, '^');
  [[1, 8, 17], [14, 19, 18], [22, 27, 15], [30, 35, 18], [41, 48, 17]].forEach(([a, b, t]) => m.fill(a, t, b - a + 1, 21 - t, '#'));
  [[9, 13, 6], [35, 13, 6], [20, 10, 10], [2, 13, 5], [43, 13, 5], [12, 7, 6], [32, 7, 6]].forEach(([x, y, w]) => m.fill(x, y, w, 1, '='));
  [[3, 16], [46, 16], [16, 17], [33, 17], [24, 14], [24, 9], [4, 12], [45, 12]].forEach(([x, y]) => m.set(x, y, 'S'));
  m.set(14, 6, 'W'); m.set(34, 6, 'W'); m.set(25, 9, 'W'); m.set(11, 12, 'W'); m.set(37, 12, 'W');
  m.set(6, 16, 'H'); m.set(44, 16, 'H');
  maps.push({ id: 'sopka', name: 'Sopka', theme: 'lava', tiles: m.rows() });
}

let out = '// Vestavěné mapy. Vygenerováno skriptem tools/build-maps.js\n';
out += '// Znaky: # zeď, = plošina, ^ bodáky/láva, S start, W bedna se zbraní, H lékárnička\n';
out += '(function (FS) {\n  FS.MAPS = [\n';
out += maps.map(m => '    {\n      id: ' + JSON.stringify(m.id) + ', name: ' + JSON.stringify(m.name) + ', theme: ' + JSON.stringify(m.theme) + ',\n      tiles: [\n' + m.tiles.map(r => '        ' + JSON.stringify(r)).join(',\n') + '\n      ]\n    }').join(',\n');
out += '\n  ];\n\n';
out += `  // Vlastní mapy z editoru se ukládají v prohlížeči
  const KEY = 'prestrelka-maps';
  function readAll() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  FS.mapStore = {
    custom() { return Object.values(readAll()).map(FS.normalizeMap); },
    all() { return FS.MAPS.map(m => FS.normalizeMap(m)).concat(this.custom().map(m => Object.assign(m, { custom: true }))); },
    get(id) { return this.all().find(m => m.id === id) || null; },
    save(m) { const all = readAll(); m = FS.normalizeMap(m); all[m.id] = m; try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; } },
    remove(id) { const all = readAll(); delete all[id]; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} }
  };
})(window.FS);
`;
fs.writeFileSync(__dirname + '/../js/maps.js', out);
console.log(maps.map(m => m.id + ' ' + m.tiles[0].length + 'x' + m.tiles.length).join('\n'));
