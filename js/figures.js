// Postavy hráčů: vzhledy a jejich kreslení (hra i lobby)
(function (FS) {
  FS.LOOKS = [
    { id: 'vojak', n: 'Voják' },
    { id: 'ninja', n: 'Ninja' },
    { id: 'kovboj', n: 'Kovboj' },
    { id: 'robot', n: 'Robot' },
    { id: 'pirat', n: 'Pirát' },
    { id: 'astronaut', n: 'Astronaut' }
  ];
  FS.lookName = id => (FS.LOOKS.find(l => l.id === id) || FS.LOOKS[0]).n;
  FS.safeLook = id => FS.LOOKS.some(l => l.id === id) ? id : 'vojak';

  function dark(h) { const n = parseInt(h.slice(1), 16); return 'rgb(' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(v * .62)).join(',') + ')'; }
  const SKIN = '#f2c48d', INK = '#1a1424';

  // Obdélníky postavy v jednotkách: tělo 20 široké (střed 10), chodidla na 30
  function rects(color, look, o) {
    const dk = dark(color), body = o.flash ? '#ffffff' : color, lg = o.walk || 0;
    const r = [
      [5, 22 - lg, 4, 8 + lg, '#262433'], [11, 22 + lg, 4, 8 - lg, '#262433'],
      [3, 13, 14, 10, body], [3, 21, 14, 2, 'rgba(0,0,0,.3)'],
      [5, 6, 10, 7, SKIN], [11, 9, 2, 2, INK]
    ];
    if (o.armor) r.push([5, 14, 10, 7, 'rgba(40,50,70,.75)']);
    if (o.gun) r.push([12, 16, 11, 3, '#1c1a22'], [11, 16, 3, 3, look === 'robot' ? '#9aa2ad' : SKIN]);
    const L = {
      vojak: [[4, 4, 12, 3, dk], [4, 7, 2, 2, dk]],
      ninja: [[5, 6, 10, 3, INK], [5, 11, 10, 2, INK], [5, 8, 10, 1, color], [2, 8, 3, 1, color], [1, 9, 2, 1, color]],
      kovboj: [[5, 1, 10, 4, '#8a5a2b'], [5, 4, 10, 1, dk], [2, 5, 16, 2, '#6b4520']],
      robot: [[5, 6, 10, 7, '#9aa2ad'], [6, 8, 8, 3, '#3ad6c4'], [9, 3, 2, 3, '#9aa2ad'], [8, 2, 4, 1, '#ff5a3c']],
      pirat: [[4, 4, 12, 3, '#e0262f'], [15, 6, 3, 2, '#e0262f'], [10, 9, 4, 2, INK], [5, 8, 10, 1, INK], [5, 11, 10, 2, '#6b4520']],
      astronaut: [[1, 13, 3, 8, '#c9ccd2'], [4, 4, 12, 10, 'rgba(200,235,255,.4)'], [5, 3, 10, 1, '#e9f7ff']]
    };
    return r.concat(L[look] || L.vojak);
  }
  // Nakreslí postavu: (x, y) = střed chodidel, face 1 doprava / -1 doleva, s = měřítko
  FS.drawFigure = function (c, x, y, color, look, face, s, o) {
    o = o || {}; s = s || 1; face = face < 0 ? -1 : 1;
    for (const [u, v, w, h, col] of rects(color, look, o)) {
      const ux = face > 0 ? u : 20 - (u + w);
      c.fillStyle = col; c.fillRect(Math.round(x + (ux - 10) * s), Math.round(y + (v - 30) * s), w * s, h * s);
    }
  };
  // Malý obrázek postavy jako <canvas> (pro lobby)
  FS.figureCanvas = function (color, look, s) {
    const cv = document.createElement('canvas'); cv.width = 26 * s; cv.height = 31 * s;
    const c = cv.getContext('2d'); FS.drawFigure(c, 10 * s + 1, 30.5 * s, color, look, 1, s, { gun: true });
    return cv;
  };
})(window.FS);
