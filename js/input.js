// Klávesnice a vlastní ovládání pro dva hráče na jednom počítači
(function (FS) {
  const ACTIONS = [
    ['left', 'Doleva'], ['right', 'Doprava'], ['jump', 'Skok'], ['down', 'Seskočit z plošiny'],
    ['aimUp', 'Mířit nahoru'], ['aimDown', 'Mířit dolů'], ['fire', 'Střelba / koupit'],
    ['swap', 'Přepnout zbraň / zpět v obchodě'], ['nade', 'Hodit granát'], ['ready', 'Připraven'],
    ['shop', 'Otevřít / zavřít obchod'], ['scores', 'Tabulka skóre']
  ];
  const DEF = [
    { left: ['KeyA', ''], right: ['KeyD', ''], jump: ['KeyW', 'Space'], down: ['KeyS', ''], aimUp: ['KeyK', ''], aimDown: ['KeyM', ''], fire: ['KeyL', ''], swap: ['KeyQ', ''], nade: ['KeyG', ''], ready: ['KeyR', ''], shop: ['KeyB', ''], scores: ['Tab', ''] },
    { left: ['ArrowLeft', ''], right: ['ArrowRight', ''], jump: ['ArrowUp', ''], down: ['ArrowDown', ''], aimUp: ['Period', ''], aimDown: ['Comma', ''], fire: ['Slash', ''], swap: ['Semicolon', ''], nade: ['Quote', ''], ready: ['Enter', ''], shop: ['Backslash', ''], scores: ['', ''] }
  ];
  const KEYS = ['prestrelka-keys', 'prestrelka-keys2'];
  const copy = d => Object.fromEntries(ACTIONS.map(a => [a[0], d[a[0]].slice()]));
  const I = FS.Input = { ACTIONS, K: {}, binds: [copy(DEF[0]), copy(DEF[1])], edges: new Set(), capture: false, onKey: null, waiting: null, ui: [], uiPl: 0, names: ['Hráč 1', 'Hráč 2'] };
  KEYS.forEach((k, pl) => {
    try {
      const b = JSON.parse(localStorage.getItem(k) || 'null');
      if (b) for (const [a] of ACTIONS) if (Array.isArray(b[a])) I.binds[pl][a] = [String(b[a][0] || ''), String(b[a][1] || '')];
    } catch (e) {}
  });
  // klávesa může patřit jen jednomu hráči a jedné akci (při kolizi má přednost hráč 2 kvůli šipkám)
  for (const a in I.binds[0]) I.binds[0][a] = I.binds[0][a].map(c => c && Object.values(I.binds[1]).some(b => b.includes(c)) ? '' : c);
  I.save = () => { try { KEYS.forEach((k, pl) => localStorage.setItem(k, JSON.stringify(I.binds[pl]))); } catch (e) {} };
  I.reset = pl => { I.binds[pl] = copy(DEF[pl]); for (const a in I.binds[1 - pl]) I.binds[1 - pl][a] = I.binds[1 - pl][a].map(c => Object.values(I.binds[pl]).some(b => b.includes(c)) ? '' : c); I.waiting = null; I.save(); I.render(); };
  I.act = (a, pl) => I.binds[pl || 0][a].some(c => c && I.K[c]);
  I.pressed = (a, pl) => { for (const c of I.binds[pl || 0][a]) if (c && I.edges.has(c)) { I.edges.delete(c); return true; } return false; };
  I.key = (a, pl) => I.keyName(I.binds[pl || 0][a][0] || I.binds[pl || 0][a][1]);
  I.clear = () => { for (const k in I.K) I.K[k] = false; I.edges.clear(); };

  const KN = { Space: 'Mezerník', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'L Shift', ShiftRight: 'P Shift', ControlLeft: 'L Ctrl', ControlRight: 'P Ctrl', AltLeft: 'L Alt', AltRight: 'P Alt', MetaLeft: 'L Cmd', MetaRight: 'P Cmd', Enter: 'Enter', Tab: 'Tab', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<', CapsLock: 'Caps', Backspace: '⌫' };
  I.keyName = c => { if (!c) return '—'; if (KN[c]) return KN[c]; if (c.startsWith('Key')) return c.slice(3); if (c.startsWith('Digit')) return c.slice(5); if (c.startsWith('Numpad')) return 'Num ' + c.slice(6); return c; };
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  I.mount = function (tabsEl, rowsEl, helpEl) {
    I.ui = [tabsEl, rowsEl, helpEl];
    tabsEl.addEventListener('click', e => { const b = e.target.closest('button[data-pl]'); if (b) { I.uiPl = +b.dataset.pl; I.waiting = null; I.render(); } });
    rowsEl.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      I.waiting = { pl: I.uiPl, a: b.dataset.a, i: +b.dataset.i }; I.render();
      const w = rowsEl.querySelector('.wait'); if (w) w.focus();
    });
    I.render();
  };
  // kompaktní editor kláves přímo u hráče v lobby
  I.inlineHtml = pl => '<div class="kgrid">' + ACTIONS.map(([id, label]) => '<div class="kr"><span>' + label + '</span>' + [0, 1].map(i => {
    const w = I.waiting && I.waiting.pl === pl && I.waiting.a === id && I.waiting.i === i;
    return '<button type="button" data-kpl="' + pl + '" data-ka="' + id + '" data-ki="' + i + '" class="' + (w ? 'wait' : '') + '">' + (w ? 'Stiskni…' : esc(I.keyName(I.binds[pl][id][i]))) + '</button>';
  }).join('') + '</div>').join('') + '</div>';
  I.render = function () {
    const [tabsEl, rowsEl, helpEl] = I.ui; if (!rowsEl) return;
    tabsEl.innerHTML = [0, 1].map(pl => '<button type="button" data-pl="' + pl + '" aria-pressed="' + (pl === I.uiPl) + '">' + esc(I.names[pl]) + '</button>').join('');
    const B = I.binds[I.uiPl];
    rowsEl.innerHTML = ACTIONS.map(([id, label]) => '<div class="kr"><span>' + label + '</span>' + [0, 1].map(i => {
      const w = I.waiting && I.waiting.pl === I.uiPl && I.waiting.a === id && I.waiting.i === i;
      return '<button type="button" data-a="' + id + '" data-i="' + i + '" class="' + (w ? 'wait' : '') + '">' + (w ? 'Stiskni…' : esc(I.keyName(B[id][i]))) + '</button>';
    }).join('') + '</div>').join('');
    if (helpEl) helpEl.innerHTML = '<tr><th>Akce</th><th>Hráč 1</th><th>Hráč 2</th></tr>' + ACTIONS.map(([id, label]) => '<tr><td>' + label + '</td>' + [0, 1].map(pl => '<td>' + esc(I.binds[pl][id].filter(Boolean).map(I.keyName).join(', ') || '—') + '</td>').join('') + '</tr>').join('');
  };

  addEventListener('keydown', e => {
    if (I.waiting) {
      e.preventDefault();
      if (e.code === 'Escape') { I.waiting = null; I.render(); if (I.onChange) I.onChange(); return; }
      const { pl, a, i } = I.waiting;
      if (e.code === 'Backspace' || e.code === 'Delete') I.binds[pl][a][i] = '';
      else { for (const B of I.binds) for (const id in B) B[id] = B[id].map(c => c === e.code ? '' : c); I.binds[pl][a][i] = e.code; }
      I.waiting = null; I.save(); I.render(); if (I.onChange) I.onChange(); return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { if (I.onKey) I.onKey(e); return; }
    if (I.capture) {
      const bound = I.binds.some(B => Object.values(B).some(b => b.includes(e.code)));
      if (bound || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' || /^Digit[0-9]$/.test(e.code)) e.preventDefault();
      if (!e.repeat) I.edges.add(e.code);
      I.K[e.code] = true;
    }
    if (I.onKey) I.onKey(e);
  });
  addEventListener('keyup', e => { I.K[e.code] = false; });
  addEventListener('blur', () => I.clear());
})(window.FS);
