// Editor map
(function (FS) {
  const T = FS.T, $ = id => document.getElementById(id);
  const cv = $('ecv'), c = cv.getContext('2d');
  const TOOLS = [
    { ch: '#', n: 'Zeď', col: '#5b6170' },
    { ch: '=', n: 'Plošina', col: '#d99a2b' },
    { ch: '^', n: 'Bodáky / láva', col: '#ff6a1a' },
    { ch: 'S', n: 'Start hráče', col: '#3ad6c4' },
    { ch: 'W', n: 'Bedna se zbraní', col: '#b5793b' },
    { ch: 'H', n: 'Lékárnička', col: '#f4f1ea' },
    { ch: ' ', n: 'Guma', col: '#160f1f' }
  ];
  let map = null, rows = null, tool = '#', mode = 'brush', zoom = 1, painting = 0, rectStart = null, hover = null, undo = [], dirty = false, sourceId = null;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // ---------- nástroje ----------
  $('tools').innerHTML = TOOLS.map((t, i) => '<button type="button" data-ch="' + (t.ch === ' ' ? 'sp' : esc(t.ch)) + '" aria-pressed="' + (t.ch === tool) + '"><i style="background:' + t.col + ';' + (t.ch === ' ' ? 'border:2px dashed #6b5a85' : '') + '"></i>' + t.n + '<kbd>' + (i + 1) + '</kbd></button>').join('');
  function setTool(ch) { tool = ch; for (const b of $('tools').children) b.setAttribute('aria-pressed', (b.dataset.ch === 'sp' ? ' ' : b.dataset.ch) === ch); }
  function setMode(m) { mode = m; for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.m === m); }
  $('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.ch === 'sp' ? ' ' : b.dataset.ch); });
  $('modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); });
  $('theme').innerHTML = Object.entries(FS.THEMES).map(([k, t]) => '<option value="' + k + '">' + t.n + '</option>').join('');

  // ---------- mapa ----------
  function slug(s) { return (s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mapa').slice(0, 24); }
  function load(m, keepId) {
    map = FS.normalizeMap(m); rows = map.tiles.map(r => [...r]);
    sourceId = keepId ? map.id : null; undo = []; dirty = false;
    $('name').value = map.name; $('theme').value = map.theme; $('w').value = map.w; $('h').value = map.h;
    resize(); draw(); stats();
  }
  function current() { return FS.normalizeMap({ id: sourceId || slug($('name').value) + '-' + Math.random().toString(36).slice(2, 6), name: $('name').value.trim() || 'Bez názvu', theme: $('theme').value, w: map.w, h: map.h, tiles: rows.map(r => r.join('')) }); }
  function blank(w, h) {
    const t = []; for (let y = 0; y < h; y++) { let r = ''; for (let x = 0; x < w; x++) r += (x === 0 || x === w - 1 || y === h - 1) ? '#' : ' '; t.push(r); }
    t[h - 2] = '#' + ' S'.padEnd(w - 3, ' ') + 'S#';
    return { name: 'Nová mapa', theme: 'dusk', w, h, tiles: t };
  }
  function fillOpen(sel) {
    const all = FS.mapStore.all();
    $('open').innerHTML = '<option value="">— vyber mapu —</option>' + all.map(m => '<option value="' + esc(m.id) + '">' + esc(m.name) + (m.custom ? ' (vlastní)' : ' (vestavěná)') + '</option>').join('');
    $('open').value = sel || '';
  }
  $('open').addEventListener('change', () => {
    const m = FS.mapStore.get($('open').value); if (!m) return;
    if (dirty && !confirmLoss()) { $('open').value = ''; return; }
    if (m.custom) load(m, true);
    else { load(Object.assign({}, m, { name: m.name + ' (kopie)' }), false); say('Vestavěné mapy se nedají přepsat, upravuješ kopii.'); }
  });
  let lossArmed = 0;
  function confirmLoss() { if (Date.now() - lossArmed < 4000) return true; lossArmed = Date.now(); say('Máš neuložené změny. Klikni znovu, pokud je chceš zahodit.'); return false; }
  $('bNew').addEventListener('click', () => { if (dirty && !confirmLoss()) return; load(blank(48, 24), false); fillOpen(); say('Nová prázdná mapa.'); });
  $('bDel').addEventListener('click', () => {
    if (!sourceId) { say('Smazat jde jen uloženou vlastní mapu.'); return; }
    if (Date.now() - (lossArmed || 0) > 4000) { lossArmed = Date.now(); say('Klikni znovu pro smazání mapy „' + map.name + '“.'); return; }
    FS.mapStore.remove(sourceId); say('Mapa smazána.'); load(blank(48, 24), false); fillOpen();
  });
  $('bSize').addEventListener('click', () => {
    const w = Math.max(20, Math.min(160, parseInt($('w').value, 10) || map.w)), h = Math.max(14, Math.min(80, parseInt($('h').value, 10) || map.h));
    pushUndo();
    const nr = []; for (let y = 0; y < h; y++) { const r = []; for (let x = 0; x < w; x++) r.push(rows[y] && rows[y][x] !== undefined ? rows[y][x] : ' '); nr.push(r); }
    rows = nr; map.w = w; map.h = h; $('w').value = w; $('h').value = h; dirty = true; resize(); draw(); stats();
  });
  $('zoom').addEventListener('change', () => { zoom = +$('zoom').value; resize(); draw(); });
  $('theme').addEventListener('change', () => { dirty = true; draw(); });
  $('name').addEventListener('input', () => { dirty = true; });

  // ---------- kreslení do mapy ----------
  function pushUndo() { undo.push(rows.map(r => r.slice())); if (undo.length > 60) undo.shift(); }
  function cell(e) { const r = cv.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / (T * zoom)), y = Math.floor((e.clientY - r.top) / (T * zoom)); return x >= 0 && y >= 0 && x < map.w && y < map.h ? { x, y } : null; }
  function put(x, y, ch) { if (rows[y][x] !== ch) { rows[y][x] = ch; dirty = true; } }
  function flood(x, y, ch) {
    const from = rows[y][x]; if (from === ch) return;
    const st = [[x, y]]; let n = 0;
    while (st.length && n < 20000) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= map.w || b >= map.h || rows[b][a] !== from) continue; rows[b][a] = ch; n++; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
    dirty = true;
  }
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    const p = cell(e); if (!p) return; e.preventDefault(); cv.setPointerCapture(e.pointerId);
    painting = e.button === 2 ? 2 : 1; const ch = painting === 2 ? ' ' : tool;
    pushUndo();
    if (mode === 'fill') { flood(p.x, p.y, ch); painting = 0; }
    else if (mode === 'rect') rectStart = p;
    else put(p.x, p.y, ch);
    draw(); stats();
  });
  cv.addEventListener('pointermove', e => {
    hover = cell(e);
    if (painting && mode === 'brush' && hover) put(hover.x, hover.y, painting === 2 ? ' ' : tool);
    draw();
  });
  cv.addEventListener('pointerleave', () => { hover = null; draw(); });
  addEventListener('pointerup', () => {
    if (painting && mode === 'rect' && rectStart && hover) {
      const ch = painting === 2 ? ' ' : tool, x0 = Math.min(rectStart.x, hover.x), x1 = Math.max(rectStart.x, hover.x), y0 = Math.min(rectStart.y, hover.y), y1 = Math.max(rectStart.y, hover.y);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, ch);
    }
    painting = 0; rectStart = null; draw(); stats();
  });
  addEventListener('keydown', e => {
    const tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (undo.length) { rows = undo.pop(); map.h = rows.length; map.w = rows[0].length; $('w').value = map.w; $('h').value = map.h; resize(); draw(); stats(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); save(); return; }
    const d = /^Digit([1-7])$/.exec(e.code); if (d) setTool(TOOLS[+d[1] - 1].ch);
    if (e.code === 'KeyB') setMode('brush'); if (e.code === 'KeyR') setMode('rect'); if (e.code === 'KeyF') setMode('fill');
  });
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- vykreslení ----------
  function resize() { cv.width = map.w * T * zoom; cv.height = map.h * T * zoom; }
  function draw() {
    if (!map) return;
    const th = FS.THEMES[$('theme').value] || FS.THEMES.dusk;
    c.setTransform(zoom, 0, 0, zoom, 0, 0);
    const gr = c.createLinearGradient(0, 0, 0, map.h * T); gr.addColorStop(0, th.sky[0]); gr.addColorStop(.6, th.sky[1]); gr.addColorStop(1, th.sky[2]);
    c.fillStyle = gr; c.fillRect(0, 0, map.w * T, map.h * T);
    const lvl = { w: map.w, h: map.h, rows: rows.map(r => r.join('')), tile: FS.Level.prototype.tile };
    FS.drawTiles(c, lvl, th, 0, 0, map.w, map.h);
    c.font = '800 14px Rubik,sans-serif'; c.textAlign = 'center';
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const ch = rows[y][x], px = x * T, py = y * T;
      if (ch === 'S') { c.fillStyle = '#3ad6c4'; c.fillRect(px + 7, py + 4, 10, 18); c.fillStyle = '#0d3f3a'; c.fillText('S', px + 12, py + 18); }
      else if (ch === 'W') { c.fillStyle = '#b5793b'; c.fillRect(px + 4, py + 10, 16, 14); c.fillStyle = '#ffe9b0'; c.fillText('?', px + 12, py + 22); }
      else if (ch === 'H') { c.fillStyle = '#f4f1ea'; c.fillRect(px + 4, py + 10, 16, 14); c.fillStyle = '#e0262f'; c.fillRect(px + 10, py + 12, 4, 10); c.fillRect(px + 6, py + 15, 12, 4); }
    }
    c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1 / zoom; c.beginPath();
    for (let x = 0; x <= map.w; x++) { c.moveTo(x * T, 0); c.lineTo(x * T, map.h * T); }
    for (let y = 0; y <= map.h; y++) { c.moveTo(0, y * T); c.lineTo(map.w * T, y * T); }
    c.stroke();
    // obrazovka hry pro představu velikosti
    c.strokeStyle = 'rgba(255,210,63,.35)'; c.setLineDash([8, 6]); c.lineWidth = 2 / zoom; c.strokeRect(1, map.h * T - FS.VH, FS.VW, FS.VH - 1); c.setLineDash([]);
    if (hover) {
      c.strokeStyle = '#ffd23f'; c.lineWidth = 2 / zoom;
      if (painting && mode === 'rect' && rectStart) { const x0 = Math.min(rectStart.x, hover.x), y0 = Math.min(rectStart.y, hover.y); c.strokeRect(x0 * T, y0 * T, (Math.abs(hover.x - rectStart.x) + 1) * T, (Math.abs(hover.y - rectStart.y) + 1) * T); }
      else c.strokeRect(hover.x * T, hover.y * T, T, T);
    }
  }
  function stats() {
    let s = 0, w = 0, h = 0; for (const r of rows) for (const ch of r) { if (ch === 'S') s++; if (ch === 'W') w++; if (ch === 'H') h++; }
    let html = '<p class="stat">Startů <b>' + s + '</b> · beden <b>' + w + '</b> · lékárniček <b>' + h + '</b> · velikost <b>' + map.w + '×' + map.h + '</b></p>';
    if (s < 2) html += '<p class="warn">Přidej aspoň 2 starty (S).</p>';
    else if (s < 6) html += '<p class="warn">Pro víc hráčů doporučuju aspoň 6 startů.</p>';
    if (!w) html += '<p class="warn">Bez beden se zbraněmi je hra chudší.</p>';
    $('stats').innerHTML = html;
  }

  // ---------- uložení, test, sdílení ----------
  function say(t) { $('msg').textContent = t; }
  function save() {
    const m = current();
    if (FS.MAPS.some(b => b.id === m.id)) m.id += '-' + Math.random().toString(36).slice(2, 5);
    if (FS.mapStore.save(m)) { sourceId = m.id; dirty = false; fillOpen(m.id); say('Uloženo. Mapu najdeš ve hře v nabídce map.'); }
    else say('Uložení se nepovedlo (prohlížeč nepovolil úložiště).');
  }
  $('bSave').addEventListener('click', save);
  $('bTest').addEventListener('click', () => {
    const m = current();
    try { localStorage.setItem('prestrelka-test', JSON.stringify(m)); } catch (e) { say('Nejde uložit testovací mapu.'); return; }
    dirty = false; location.href = 'index.html#test';
  });
  const json = () => JSON.stringify(current(), null, 1);
  $('bExport').addEventListener('click', () => {
    const m = current(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json()], { type: 'application/json' }));
    a.download = slug(m.name) + '.json'; document.body.appendChild(a); a.click(); a.remove();
    say('Soubor stažen.');
  });
  $('bCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(json()); say('Mapa zkopírovaná jako text.'); }
    catch (e) { $('imp').value = json(); $('imp').select(); say('Kopírování nejde, text je v poli Import. Zkopíruj ho ručně.'); }
  });
  $('file').addEventListener('change', async () => { const f = $('file').files[0]; if (f) $('imp').value = await f.text(); });
  $('bImport').addEventListener('click', () => {
    try {
      const o = JSON.parse($('imp').value);
      if (!o || !Array.isArray(o.tiles)) throw 0;
      load(Object.assign({}, o, { id: undefined }), false); say('Mapa načtena. Nezapomeň ji uložit.'); dirty = true;
    } catch (e) { say('Tohle není platná mapa (čekám JSON s polem "tiles").'); }
  });

  fillOpen();
  let start = null;
  try { start = JSON.parse(localStorage.getItem('prestrelka-test') || 'null'); } catch (e) {}
  if (start && location.hash === '#posledni') load(start, false);
  else load(blank(48, 24), false);

  FS._editor = { get rows() { return rows; }, get map() { return map; }, save, current, load };
})(window.FS);
