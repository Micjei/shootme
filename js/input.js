// Klávesnice a vlastní ovládání
(function (FS) {
  const ACTIONS = [
    ['left', 'Doleva', ['KeyA', 'ArrowLeft']],
    ['right', 'Doprava', ['KeyD', 'ArrowRight']],
    ['jump', 'Skok', ['KeyW', 'Space']],
    ['down', 'Seskočit z plošiny', ['KeyS', 'ArrowDown']],
    ['aimUp', 'Mířit nahoru', ['KeyK', '']],
    ['aimDown', 'Mířit dolů', ['KeyM', '']],
    ['fire', 'Střelba', ['KeyL', '']],
    ['swap', 'Přepnout zbraň', ['KeyQ', '']],
    ['nade', 'Hodit granát', ['KeyG', '']],
    ['ready', 'Připraven', ['KeyR', '']],
    ['shop', 'Obchod (při nákupu)', ['KeyB', '']],
    ['scores', 'Tabulka skóre', ['Tab', '']]
  ];
  const KEY = 'prestrelka-keys';
  const def = () => Object.fromEntries(ACTIONS.map(a => [a[0], a[2].slice()]));
  const I = FS.Input = { ACTIONS, K: {}, binds: def(), edges: new Set(), capture: false, onKey: null, waiting: null, ui: [] };
  try {
    const b = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (b) for (const a of ACTIONS) if (Array.isArray(b[a[0]])) I.binds[a[0]] = [String(b[a[0]][0] || ''), String(b[a[0]][1] || '')];
  } catch (e) {}
  I.save = () => { try { localStorage.setItem(KEY, JSON.stringify(I.binds)); } catch (e) {} };
  I.reset = () => { I.binds = def(); I.waiting = null; I.save(); I.render(); };
  I.act = a => I.binds[a].some(c => c && I.K[c]);
  // jednorázové stisknutí (např. přepnutí zbraně)
  I.pressed = a => { for (const c of I.binds[a]) if (c && I.edges.has(c)) { I.edges.delete(c); return true; } return false; };
  I.clear = () => { for (const k in I.K) I.K[k] = false; I.edges.clear(); };

  const KN = { Space: 'Mezerník', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'L Shift', ShiftRight: 'P Shift', ControlLeft: 'L Ctrl', ControlRight: 'P Ctrl', AltLeft: 'L Alt', AltRight: 'P Alt', MetaLeft: 'L Cmd', MetaRight: 'P Cmd', Enter: 'Enter', Tab: 'Tab', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<', CapsLock: 'Caps' };
  I.keyName = c => { if (!c) return '—'; if (KN[c]) return KN[c]; if (c.startsWith('Key')) return c.slice(3); if (c.startsWith('Digit')) return c.slice(5); if (c.startsWith('Numpad')) return 'Num ' + c.slice(6); return c; };
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Připojí nastavení kláves k prvkům stránky
  I.mount = function (rowsEl, helpEl) {
    I.ui = [rowsEl, helpEl];
    rowsEl.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      I.waiting = { a: b.dataset.a, i: +b.dataset.i }; I.render();
      const w = rowsEl.querySelector('.wait'); if (w) w.focus();
    });
    I.render();
  };
  I.render = function () {
    const [rowsEl, helpEl] = I.ui; if (!rowsEl) return;
    rowsEl.innerHTML = ACTIONS.map(([id, label]) => '<div class="kr"><span>' + label + '</span>' + [0, 1].map(i => {
      const w = I.waiting && I.waiting.a === id && I.waiting.i === i;
      return '<button type="button" data-a="' + id + '" data-i="' + i + '" class="' + (w ? 'wait' : '') + '">' + (w ? 'Stiskni…' : esc(I.keyName(I.binds[id][i]))) + '</button>';
    }).join('') + '</div>').join('');
    if (helpEl) helpEl.innerHTML = ACTIONS.map(([id, label]) => '<li><b>' + esc(I.binds[id].filter(Boolean).map(I.keyName).join(', ') || '—') + '</b><span>' + label.toLowerCase() + '</span></li>').join('');
  };

  addEventListener('keydown', e => {
    if (I.waiting) {
      e.preventDefault();
      if (e.code === 'Escape') { I.waiting = null; I.render(); return; }
      const { a, i } = I.waiting;
      if (e.code === 'Backspace' || e.code === 'Delete') I.binds[a][i] = '';
      else { for (const id in I.binds) I.binds[id] = I.binds[id].map(c => c === e.code ? '' : c); I.binds[a][i] = e.code; }
      I.waiting = null; I.save(); I.render(); return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (I.capture) {
      const bound = Object.values(I.binds).some(b => b.includes(e.code));
      if (bound || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' || /^Digit[1-9]$/.test(e.code)) e.preventDefault();
      if (!e.repeat) I.edges.add(e.code);
      I.K[e.code] = true;
    }
    if (I.onKey) I.onKey(e);
  });
  addEventListener('keyup', e => { I.K[e.code] = false; });
  addEventListener('blur', () => I.clear());
})(window.FS);
