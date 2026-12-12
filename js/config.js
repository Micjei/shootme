// Přátelská přestřelka – společné konstanty, zbraně, obchod a vzhled map
window.FS = window.FS || {};
(function (FS) {
  FS.T = 24;            // velikost dlaždice v pixelech
  FS.VW = 960;          // šířka obrazovky hry
  FS.VH = 528;          // výška obrazovky hry
  FS.G = 1500;          // gravitace
  FS.STEP = 1 / 60;     // krok simulace
  FS.JUMP = 580;
  FS.SPEED = 230;
  FS.COLORS = ['#ff5a3c', '#3ad6c4', '#ffd23f', '#8f6bff', '#5ad65a', '#ff7ac8', '#4aa3ff', '#f2f2f2'];

  // Dlaždice v mapách
  FS.TILES = {
    ' ': { n: 'Prázdno' },
    '#': { n: 'Zeď' },
    '=': { n: 'Plošina' },
    '^': { n: 'Bodáky / láva' },
    'S': { n: 'Start hráče' },
    'W': { n: 'Bedna se zbraní' },
    'H': { n: 'Lékárnička' }
  };

  // Primární zbraně. price = cena v obchodě, 0 = nedá se koupit
  FS.GUNS = {
    pistol: { n: 'Pistole', dmg: 16, rate: .3, spd: 950, spr: .025, pel: 1, ammo: Infinity, len: 11, col: '#ffe38a', price: 0, snd: 'pistol' },
    smg:    { n: 'Samopal', dmg: 8, rate: .085, spd: 1000, spr: .08, pel: 1, ammo: 60, len: 15, col: '#ffd166', price: 600, snd: 'smg', d: 'Rychlá palba, menší poškození' },
    shot:   { n: 'Brokovnice', dmg: 10, rate: .85, spd: 850, spr: .2, pel: 7, ammo: 10, len: 15, life: .32, kick: 170, col: '#ffb36b', price: 900, snd: 'shot', d: 'Zblízka smrtící, odhodí tě zpět' },
    rifle:  { n: 'Útočná puška', dmg: 14, rate: .14, spd: 1300, spr: .03, pel: 1, ammo: 40, len: 18, col: '#fff0a8', price: 1300, snd: 'rifle', d: 'Přesná a rychlá, nejlepší na všechno' },
    sniper: { n: 'Odstřelovačka', dmg: 75, rate: 1.3, spd: 2400, spr: 0, pel: 1, ammo: 6, len: 21, col: '#9ff7ff', price: 1600, snd: 'sniper', d: 'Skoro jistý zásah přes celou mapu' },
    rocket: { n: 'Raketomet', rate: 1.1, spd: 560, spr: 0, pel: 1, ammo: 5, len: 17, boom: { r: 85, dmg: 80 }, kick: 120, col: '#ff7b54', price: 2300, snd: 'rocket', d: 'Výbuch zraní i tebe' },
    nade:   { n: 'Granát', rate: .6, spd: 560, spr: 0, pel: 1, ammo: 0, len: 0, boom: { r: 90, dmg: 85 }, fuse: 1.6, col: '#9be15d', price: 0, snd: 'throw' }
  };
  FS.LOOT = ['smg', 'shot', 'rifle', 'sniper', 'rocket'];

  // Obchod (kupuje se ve fázi nákupu na začátku kola)
  FS.SHOP = [
    { id: 'smg', kind: 'gun' },
    { id: 'shot', kind: 'gun' },
    { id: 'rifle', kind: 'gun' },
    { id: 'sniper', kind: 'gun' },
    { id: 'rocket', kind: 'gun' },
    { id: 'armor', kind: 'item', n: 'Vesta', price: 400, d: 'Pohltí polovinu poškození, 50 bodů' },
    { id: 'nades', kind: 'item', n: 'Granáty ×2', price: 300, d: 'Házíš klávesou G, max. 4' }
  ];

  FS.ECON = { start: 800, kill: 300, win: 1200, lose: 700, max: 9000 };
  FS.BUY_TIME = 10;     // sekund nákupu na začátku kola
  FS.END_TIME = 5;      // sekund mezi koly

  // Vzhled map
  FS.THEMES = {
    dusk:   { n: 'Soumrak', sky: ['#1d1233', '#5a2550', '#d8603f'], orb: '#ffcf7a', far: '#3a1838', near: '#2a1230', lights: 'rgba(255,210,120,.35)', solid: '#4a4f5c', line: '#3c404b', top: '#8a96a6', topD: '#5f6878', plat: '#d99a2b', stripe: '#4a2f12', haz: '#c9ccd2', hazBase: '#6b6f78', stars: true, music: 'dusk' },
    night:  { n: 'Noční město', sky: ['#04060d', '#101830', '#25305c'], orb: '#e8ecff', far: '#111833', near: '#0a0f20', lights: 'rgba(120,210,255,.55)', solid: '#2f3749', line: '#252c3b', top: '#6b7ea3', topD: '#46546e', plat: '#3ad6c4', stripe: '#0d3f3a', haz: '#ff4fa3', hazBase: '#5a1d40', stars: true, music: 'night' },
    desert: { n: 'Poušť', sky: ['#f7d08a', '#f39a5a', '#d9653a'], orb: '#fff4d0', far: '#c4703f', near: '#a75a33', lights: 'rgba(255,240,200,.0)', solid: '#b07a45', line: '#956335', top: '#e8b877', topD: '#c9945a', plat: '#7a4b2a', stripe: '#3d2414', haz: '#e9e2d0', hazBase: '#8a6a45', stars: false, music: 'desert' },
    ice:    { n: 'Ledovec', sky: ['#0b2540', '#2a6f9a', '#bfe6f5'], orb: '#ffffff', far: '#7fb0cc', near: '#5b8eae', lights: 'rgba(255,255,255,.0)', solid: '#6f8fa8', line: '#5c7a91', top: '#eef9ff', topD: '#bcd9ea', plat: '#9fd8ef', stripe: '#3d7896', haz: '#d9f4ff', hazBase: '#4d7f9c', stars: false, slip: true, music: 'ice' },
    lava:   { n: 'Sopka', sky: ['#120505', '#3a0d0d', '#a2280f'], orb: '#ff7a2f', far: '#2a0c0c', near: '#1a0707', lights: 'rgba(255,120,40,.55)', solid: '#3b2b2b', line: '#2d2020', top: '#6b4a3c', topD: '#523629', plat: '#c9562b', stripe: '#4a1a0c', haz: '#ff6a1a', hazBase: '#ffb347', lava: true, stars: false, music: 'lava' }
  };
})(window.FS);
