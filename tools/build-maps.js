// Vygeneruje js/maps.js z popisu map (spouští se jen při vývoji: node tools/build-maps.js)
// Mapy mají velikost obrazovky (40×22 nebo 48×27 dlaždic), aby byly vidět celé.
const fs = require('fs');
function Map(w, h) { this.w = w; this.h = h; this.g = Array.from({ length: h }, () => Array(w).fill(' ')); }
Map.prototype.fill = function (x, y, w, h, ch) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.g[j][i] = ch; return this; };
// kulisy jen do prázdných políček
Map.prototype.deco = function (x, y, w, h, ch) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h && this.g[j][i] === ' ') this.g[j][i] = ch; return this; };
Map.prototype.set = function (x, y, ch) { return this.fill(x, y, 1, 1, ch); };
Map.prototype.pts = function (list, ch) { for (const [x, y] of list) this.set(x, y, ch); return this; };
Map.prototype.frame = function () { this.fill(0, 0, 1, this.h, '#').fill(this.w - 1, 0, 1, this.h, '#').fill(0, this.h - 1, this.w, 1, '#'); return this; };
Map.prototype.rows = function () { return this.g.map(r => r.join('')); };
const maps = [];

// 1) Továrna – původní mapa, doplněná o haly v pozadí, lampy a bedny
{
  const RAW = ["", "", "  S                                S", "======          ======          ======", "", "", "", "        =======          =======", "                  ##", "                  ##", "#####             ##             #####", "", "     ====                    ====", "            ===============", "   S                              S", "  =====                       =====", "", "                     ##", "    S      ##        ##       ##   S", "######################################"];
  const m = new Map(40, 22); m.frame();
  RAW.forEach((r, i) => { for (let x = 0; x < 38; x++) if (r[x] && r[x] !== ' ') m.set(x + 1, i + 1, r[x]); });
  m.set(20, 1, 'S').set(20, 6, 'S');
  m.fill(15, 19, 2, 1, 'x').fill(26, 18, 1, 2, 'x').fill(27, 19, 1, 1, 'x');
  m.deco(2, 13, 8, 6, 'B').deco(31, 13, 7, 6, 'B').deco(12, 4, 6, 6, 'B').deco(24, 4, 5, 6, 'B');
  m.pts([[8, 19], [33, 19], [20, 12]], 'L');
  maps.push({ id: 'tovarna', name: 'Továrna', theme: 'dusk', tiles: m.rows() });
}

// 2) Noční město – domy, do kterých se dá vlézt, kanál uprostřed ulice
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 24, 46, 2, '#');
  m.fill(16, 24, 10, 2, '~');                          // kanál
  m.fill(15, 23, 12, 1, '=');                          // lávka přes kanál
  // dům vlevo
  m.deco(2, 10, 10, 14, 'B'); m.fill(2, 20, 10, 1, '=').fill(2, 16, 10, 1, '=').fill(2, 12, 10, 1, '=');
  m.fill(2, 9, 8, 1, '#').fill(10, 9, 2, 1, '=');
  // vysoký dům vpravo
  m.deco(30, 6, 11, 18, 'B'); m.fill(30, 20, 11, 1, '=').fill(30, 16, 11, 1, '=').fill(30, 12, 11, 1, '=').fill(30, 8, 11, 1, '=');
  m.fill(30, 5, 9, 1, '#').fill(39, 5, 2, 1, '=');
  // malý dům úplně vpravo
  m.deco(42, 16, 5, 8, 'B'); m.fill(42, 20, 5, 1, '=').fill(42, 16, 5, 1, '=');
  // billboardy nad ulicí
  m.fill(14, 19, 5, 1, '=').fill(23, 19, 5, 1, '=').fill(17, 15, 8, 1, '=').fill(14, 11, 5, 1, '=').fill(23, 11, 5, 1, '=').fill(18, 7, 6, 1, '=');
  m.fill(13, 23, 1, 1, 'x').fill(28, 22, 1, 2, 'x').fill(29, 23, 1, 1, 'x');
  m.pts([[14, 22], [27, 22], [44, 23]], 'L');
  m.pts([[5, 19], [8, 15], [33, 19], [36, 11], [20, 13], [44, 15], [21, 22], [20, 5]], 'S');
  maps.push({ id: 'mesto', name: 'Noční město', theme: 'night', tiles: m.rows() });
}

// 3) Poušť – pyramida, oáza s palmami a hliněný dům
{
  const m = new Map(48, 27); m.frame();
  for (let x = 1; x < 47; x++) {
    let top = 22;
    if (x >= 2 && x <= 16) top = Math.max(14, 22 - Math.min(x - 2, 16 - x));
    if (x >= 30 && x <= 32) top = 21;
    m.fill(x, top, 1, 26 - top, '#');
  }
  m.fill(20, 22, 8, 3, '~');                           // oáza
  m.deco(34, 15, 11, 7, 'B'); m.fill(34, 18, 11, 1, '=').fill(34, 14, 9, 1, '#').fill(43, 14, 2, 1, '=');
  m.fill(18, 18, 5, 1, '=').fill(25, 18, 5, 1, '=').fill(21, 14, 6, 1, '=').fill(7, 10, 5, 1, '=');
  m.fill(38, 10, 5, 1, '=');
  m.pts([[19, 21], [28, 21], [46, 21]], 'T');
  m.pts([[17, 21], [33, 21]], '^');                     // kaktusy
  m.pts([[3, 19], [9, 12], [15, 19], [38, 17], [40, 12], [30, 19], [45, 20], [23, 12]], 'S');
  maps.push({ id: 'poust', name: 'Poušť', theme: 'desert', tiles: m.rows() });
}

// 4) Ledovec – útesy, zamrzlé jezero a smrky, klouže to
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 23, 46, 3, '#');
  m.fill(17, 23, 13, 2, '~');                          // jezero
  m.fill(1, 15, 8, 8, '#').fill(39, 15, 8, 8, '#');      // útesy
  m.fill(9, 19, 4, 1, '=').fill(35, 19, 4, 1, '=');
  m.fill(16, 19, 6, 1, '=').fill(26, 19, 6, 1, '=').fill(20, 15, 8, 1, '=');
  m.fill(11, 11, 7, 1, '=').fill(30, 11, 7, 1, '=').fill(19, 7, 10, 1, '=');
  m.pts([[3, 14], [6, 14], [42, 14], [45, 14], [14, 22], [33, 22]], 'T');
  m.pts([[12, 22], [35, 22]], '^');
  m.pts([[4, 13], [43, 13], [15, 21], [32, 21], [23, 13], [23, 5], [14, 9], [33, 9]], 'S');
  maps.push({ id: 'ledovec', name: 'Ledovec', theme: 'ice', tiles: m.rows() });
}

// 5) Sopka – ostrovy nad lávou, kráter nahoře
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 24, 46, 2, '^');
  m.fill(1, 19, 7, 7, '#').fill(11, 21, 5, 5, '#').fill(32, 21, 5, 5, '#').fill(40, 19, 7, 7, '#');
  for (let x = 18; x <= 29; x++) { const top = Math.max(16, 21 - Math.min(x - 18, 29 - x)); m.fill(x, top, 1, 26 - top, '#'); }
  m.fill(23, 16, 2, 1, '^');                           // kráter
  m.fill(8, 17, 4, 1, '=').fill(36, 17, 4, 1, '=').fill(2, 14, 5, 1, '=').fill(41, 14, 5, 1, '=');
  m.fill(12, 11, 6, 1, '=').fill(30, 11, 6, 1, '=').fill(20, 12, 8, 1, '=').fill(18, 8, 12, 1, '=');
  m.deco(1, 9, 6, 5, 'B').deco(41, 9, 6, 5, 'B');
  m.pts([[3, 18], [44, 18], [13, 20], [34, 20]], 'T');
  m.pts([[4, 17], [44, 17], [13, 19], [34, 19], [21, 14], [10, 15], [38, 15], [23, 6]], 'S');
  maps.push({ id: 'sopka', name: 'Sopka', theme: 'lava', tiles: m.rows() });
}

// 6) Přístav – sklad, jeřáb, loď a moře
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 20, 22, 6, '#');                           // nábřeží
  m.fill(23, 21, 24, 5, '~');                          // moře
  m.fill(23, 20, 7, 1, '=').fill(42, 20, 5, 1, '=');     // mola
  m.fill(30, 18, 12, 5, '#');                          // trup lodi
  m.deco(33, 13, 6, 5, 'B'); m.fill(33, 15, 6, 1, '=').fill(33, 12, 6, 1, '=');   // kajuta
  m.set(40, 17, 'L');
  m.deco(3, 12, 10, 8, 'B'); m.fill(3, 16, 10, 1, '=').fill(3, 12, 8, 1, '#').fill(11, 12, 2, 1, '=');   // sklad
  m.fill(17, 8, 1, 6, '#').fill(16, 14, 3, 6, 'B').fill(13, 8, 10, 1, '=').fill(18, 15, 4, 1, '=').fill(19, 11, 4, 1, '=');    // jeřáb
  m.fill(14, 18, 2, 2, 'x').fill(20, 19, 2, 1, 'x').fill(28, 19, 1, 1, 'x');
  m.pts([[13, 19], [22, 19]], 'L');
  m.pts([[5, 19], [8, 15], [20, 18], [26, 19], [35, 17], [36, 14], [44, 19], [20, 7]], 'S');
  maps.push({ id: 'pristav', name: 'Přístav', theme: 'harbor', tiles: m.rows() });
}

// 7) Les – kopce, rybník s kládou a patra v korunách stromů
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 23, 46, 3, '#');
  m.fill(1, 21, 8, 2, '#').fill(39, 21, 8, 2, '#').fill(9, 22, 4, 1, '#').fill(35, 22, 4, 1, '#');   // kopečky
  m.fill(19, 23, 10, 2, '~');                                  // rybník
  m.fill(21, 21, 6, 1, '=');                                   // kláda přes rybník
  m.fill(15, 21, 2, 2, '#').fill(31, 21, 2, 2, '#');           // balvany
  m.fill(3, 17, 7, 1, '=').fill(2, 13, 6, 1, '=').fill(6, 9, 6, 1, '=');       // patra vlevo
  m.fill(38, 17, 7, 1, '=').fill(40, 13, 6, 1, '=').fill(36, 9, 6, 1, '=');    // patra vpravo
  m.fill(15, 18, 5, 1, '=').fill(28, 18, 5, 1, '=').fill(19, 14, 10, 1, '=');
  m.fill(14, 10, 5, 1, '=').fill(29, 10, 5, 1, '=').fill(21, 6, 6, 1, '=');
  m.pts([[4, 20], [7, 20], [11, 21], [17, 22], [33, 22], [36, 21], [40, 20], [44, 20], [5, 16], [42, 16], [23, 13]], 'T');
  m.pts([[2, 20], [45, 20], [8, 8], [39, 8]], 'S');
  maps.push({ id: 'les', name: 'Les', theme: 'forest', tiles: m.rows() });
}

// 8) Džungle – řeka, chrám uprostřed a patra v korunách
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 22, 14, 4, '#').fill(33, 22, 14, 4, '#');
  m.fill(15, 23, 18, 3, '~');                                  // řeka
  m.fill(18, 21, 3, 1, '=').fill(27, 21, 3, 1, '=').fill(22, 19, 4, 1, '=');   // kameny a kláda
  m.fill(17, 15, 14, 2, '#').fill(19, 13, 10, 2, '#').fill(21, 11, 6, 2, '#'); // chrám
  m.fill(14, 17, 2, 1, '=').fill(32, 17, 2, 1, '=');
  m.fill(2, 18, 6, 1, '=').fill(8, 14, 6, 1, '=').fill(2, 10, 6, 1, '=');
  m.fill(40, 18, 6, 1, '=').fill(34, 14, 6, 1, '=').fill(40, 10, 6, 1, '=');
  m.fill(11, 7, 6, 1, '=').fill(31, 7, 6, 1, '=');
  m.pts([[13, 21], [34, 21]], '^');                            // trnité keře
  m.pts([[3, 21], [6, 21], [10, 21], [37, 21], [41, 21], [44, 21], [4, 17], [43, 17]], 'T');
  m.pts([[12, 21], [35, 21], [4, 9], [43, 9]], 'S');
  maps.push({ id: 'dzungle', name: 'Džungle', theme: 'jungle', tiles: m.rows() });
}

// 9) Třešňový sad – dvě pagody, obloukový můstek přes jezírko
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 23, 46, 3, '#');
  m.fill(17, 23, 14, 2, '~');                                  // jezírko
  m.fill(17, 22, 2, 1, '=').fill(19, 21, 2, 1, '=').fill(21, 20, 6, 1, '=').fill(27, 21, 2, 1, '=').fill(29, 22, 2, 1, '=');   // můstek
  m.deco(3, 9, 9, 14, 'B'); m.fill(2, 19, 11, 1, '=').fill(3, 15, 9, 1, '=').fill(4, 11, 7, 1, '=').fill(1, 8, 13, 1, '=');     // pagoda vlevo
  m.deco(36, 9, 9, 14, 'B'); m.fill(35, 19, 11, 1, '=').fill(36, 15, 9, 1, '=').fill(37, 11, 7, 1, '=').fill(34, 8, 13, 1, '='); // pagoda vpravo
  m.fill(20, 12, 8, 2, '#').fill(15, 16, 5, 1, '=').fill(28, 16, 5, 1, '=').fill(21, 8, 6, 1, '=');
  m.pts([[14, 22], [33, 22]], 'L');
  m.pts([[12, 22], [15, 22], [32, 22], [35, 22], [21, 11], [26, 11]], 'T');
  m.pts([[5, 18], [42, 18], [7, 10], [40, 10]], 'S');
  maps.push({ id: 'sad', name: 'Třešňový sad', theme: 'sakura', tiles: m.rows() });
}

// 10) Hrad – věže, hradní palác s patry a vodní příkop
{
  const m = new Map(48, 27); m.frame();
  m.fill(1, 23, 46, 3, '#');
  m.fill(1, 23, 5, 2, '~').fill(42, 23, 5, 2, '~');            // příkop
  m.fill(8, 11, 4, 9, '#').pts([[8, 10], [10, 10]], '#');       // věž vlevo (dole brána)
  m.fill(36, 11, 4, 9, '#').pts([[37, 10], [39, 10]], '#');     // věž vpravo (dole brána)
  m.fill(12, 19, 4, 1, '=').fill(12, 15, 4, 1, '=').fill(32, 19, 4, 1, '=').fill(32, 15, 4, 1, '=');
  m.fill(4, 19, 4, 1, '=').fill(1, 15, 4, 1, '=').fill(40, 19, 4, 1, '=').fill(43, 15, 4, 1, '=');
  m.deco(16, 12, 16, 11, 'B'); m.fill(16, 19, 16, 1, '=').fill(16, 15, 16, 1, '=').fill(16, 11, 16, 1, '=');   // palác
  m.pts([[16, 10], [19, 10], [22, 10], [25, 10], [28, 10], [31, 10]], '#');   // cimbuří
  m.fill(21, 7, 6, 1, '=');
  m.pts([[6, 22], [41, 22]], 'T');
  m.pts([[15, 22], [32, 22]], 'L');
  m.pts([[9, 10], [38, 10], [2, 14], [45, 14]], 'S');
  maps.push({ id: 'hrad', name: 'Hrad', theme: 'castle', tiles: m.rows() });
}

// Na mapě hrají nejvýš 4 hráči: nech jen 4 starty, které jsou nejdál od sebe (stejný výběr jako ve hře)
{
  global.window = global.window || {}; global.FS = window.FS = window.FS || {};
  require('../js/config.js'); require('../js/engine.js');
  for (const mp of maps) {
    const lv = new FS.Level(FS.normalizeMap({ id: mp.id, name: mp.name, theme: mp.theme, tiles: mp.tiles }));
    const cells = []; mp.tiles.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === 'S') cells.push([x, y]); });
    const sp = lv.spawns.map((s, i) => Object.assign({ cell: cells[i] }, s));
    if (sp.length <= 4) continue;
    const d = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);
    let best = null, bd = -1, bs = -1;
    for (let a = 0; a < sp.length; a++) for (let b = a + 1; b < sp.length; b++) for (let c = b + 1; c < sp.length; c++) for (let e = c + 1; e < sp.length; e++) {
      const q = [sp[a], sp[b], sp[c], sp[e]]; let mn = Infinity, sum = 0;
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const v = d(q[i], q[j]); mn = Math.min(mn, v); sum += v; }
      if (mn > bd + 1 || (Math.abs(mn - bd) <= 1 && sum > bs)) { best = q; bd = mn; bs = sum; }
    }
    const keep = new Set(best.map(s => s.cell.join(',')));
    mp.tiles = mp.tiles.map((r, y) => r.split('').map((ch, x) => ch === 'S' && !keep.has(x + ',' + y) ? ' ' : ch).join(''));
  }
}

let out = '// Vestavěné mapy. Vygenerováno skriptem tools/build-maps.js\n';
out += '// Znaky: # zeď, x pevná bedna, = plošina, ^ bodáky/láva, ~ voda, B budova v pozadí, T strom, L lampa, S start\n';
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
