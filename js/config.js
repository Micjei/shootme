// Přátelská přestřelka – společné konstanty, zbraně, obchod a vzhled map
window.FS = window.FS || {};
(function (FS) {
  FS.T = 24;            // velikost dlaždice v pixelech
  FS.G = 1500;          // gravitace
  FS.STEP = 1 / 60;     // krok simulace
  FS.JUMP = 580;
  FS.SPEED = 230;
  FS.COLORS = ['#ff5a3c', '#3ad6c4', '#ffd23f', '#8f6bff', '#5ad65a', '#ff7ac8', '#4aa3ff', '#f2f2f2'];

  // Dlaždice v mapách
  FS.TILES = {
    ' ': 'Prázdno', '#': 'Zeď', 'x': 'Bedna (pevná)', '=': 'Plošina', '^': 'Bodáky / láva', '~': 'Voda',
    'B': 'Budova v pozadí', 'T': 'Strom', 'L': 'Lampa', 'S': 'Start hráče'
  };

  // Zbraně. slot: 'sec' = pistole (druhá zbraň), 'prim' = hlavní zbraň
  FS.GUNS = {
    pistol:     { n: 'Pistole', slot: 'sec', dmg: 16, rate: .3, spd: 950, spr: .025, ammo: Infinity, len: 11, col: '#ffe38a', price: 0, snd: 'pistol' },
    autopistol: { n: 'Rychlopalná pistole', slot: 'sec', dmg: 10, rate: .11, spd: 950, spr: .06, ammo: 40, len: 12, col: '#ffe38a', price: 350, snd: 'pistol', d: 'Pistole, která střílí dávkou' },
    deagle:     { n: 'Deagle', slot: 'sec', dmg: 42, rate: .5, spd: 1300, spr: .01, ammo: 14, len: 13, col: '#fff0a8', price: 600, snd: 'rifle', d: 'Silná pistole, dva zásahy zabijí' },

    smg:    { n: 'Samopal', slot: 'prim', dmg: 8, rate: .085, spd: 1000, spr: .08, ammo: 60, len: 15, col: '#ffd166', price: 600, snd: 'smg', d: 'Rychlá palba, menší poškození' },
    uzi:    { n: 'Uzi', slot: 'prim', dmg: 7, rate: .06, spd: 950, spr: .12, ammo: 70, len: 12, col: '#ffd166', price: 750, snd: 'smg', d: 'Nejrychlejší palba, hodně rozptyluje' },
    ssmg:   { n: 'Tichý samopal', slot: 'prim', dmg: 11, rate: .1, spd: 1100, spr: .045, ammo: 50, len: 17, col: '#cfe7ff', price: 1000, snd: 'smg', d: 'Přesnější a silnější samopal' },

    dbl:      { n: 'Dvouhlavňovka', slot: 'prim', dmg: 10, rate: 1.0, spd: 820, spr: .26, pel: 11, ammo: 6, len: 14, life: .28, kick: 260, col: '#ffb36b', price: 700, snd: 'shot', d: 'Jeden výstřel zblízka, obří zpětný ráz' },
    shot:     { n: 'Brokovnice', slot: 'prim', dmg: 10, rate: .85, spd: 850, spr: .2, pel: 7, ammo: 10, len: 15, life: .32, kick: 170, col: '#ffb36b', price: 900, snd: 'shot', d: 'Zblízka smrtící, odhodí tě zpět' },
    autoshot: { n: 'Automatická brokovnice', slot: 'prim', dmg: 8, rate: .32, spd: 850, spr: .18, pel: 6, ammo: 20, len: 16, life: .3, kick: 90, col: '#ffb36b', price: 1600, snd: 'shot', d: 'Brokovnice, která střílí pořád' },

    rifle:  { n: 'Útočná puška', slot: 'prim', dmg: 14, rate: .14, spd: 1300, spr: .03, ammo: 40, len: 18, col: '#fff0a8', price: 1300, snd: 'rifle', d: 'Přesná a rychlá, nejlepší na všechno' },
    battle: { n: 'Bitevní puška', slot: 'prim', dmg: 24, rate: .22, spd: 1500, spr: .012, ammo: 30, len: 19, col: '#fff0a8', price: 1800, snd: 'rifle', d: 'Pomalejší, ale každá rána bolí' },
    lmg:    { n: 'Kulomet', slot: 'prim', dmg: 10, rate: .07, spd: 1150, spr: .085, ammo: 120, len: 20, col: '#ffd166', price: 2100, snd: 'rifle', slow: .85, d: '120 nábojů, ale zpomalí tě' },

    hunter: { n: 'Lovecká puška', slot: 'prim', dmg: 45, rate: .8, spd: 1900, spr: .004, ammo: 8, len: 19, col: '#9ff7ff', price: 900, snd: 'sniper', d: 'Levná dalekonosná puška' },
    sniper: { n: 'Odstřelovačka', slot: 'prim', dmg: 75, rate: 1.3, spd: 2400, spr: 0, ammo: 6, len: 21, col: '#9ff7ff', price: 1600, snd: 'sniper', d: 'Skoro jistý zásah přes celou mapu' },
    heavy:  { n: 'Těžká odstřelovačka', slot: 'prim', dmg: 120, rate: 1.8, spd: 3200, spr: 0, ammo: 4, len: 24, col: '#9ff7ff', price: 2700, snd: 'sniper', pierce: true, slow: .9, d: 'Zabije na jednu ránu a proletí lidmi' },

    flame:   { n: 'Plamenomet', slot: 'prim', dmg: 3, rate: .035, spd: 430, spr: .22, ammo: 160, len: 14, life: .3, flame: true, col: '#ff9b3d', price: 1500, snd: 'flame', d: 'Krátký dosah, pálí všechno před sebou' },
    glaunch: { n: 'Granátomet', slot: 'prim', rate: .8, spd: 620, spr: .02, ammo: 6, len: 15, arc: true, fuse: 1.2, boom: { r: 75, dmg: 70 }, col: '#9be15d', price: 1900, snd: 'throw', d: 'Granáty, které bouchnou o nepřítele' },
    rocket:  { n: 'Raketomet', slot: 'prim', rate: 1.1, spd: 560, spr: 0, ammo: 5, len: 17, boom: { r: 85, dmg: 80 }, kick: 120, col: '#ff7b54', price: 2300, snd: 'rocket', d: 'Výbuch zraní i tebe' },

    nade: { n: 'Granát', slot: 'nade', rate: .6, spd: 560, spr: 0, ammo: 0, len: 0, arc: true, fuse: 1.6, boom: { r: 90, dmg: 85 }, col: '#9be15d', price: 0, snd: 'throw' }
  };
  for (const g of Object.values(FS.GUNS)) g.pel = g.pel || 1;

  FS.ITEMS = {
    armor:  { n: 'Vesta', price: 400, d: '50 bodů ochrany, pohltí polovinu poškození' },
    harmor: { n: 'Těžká vesta', price: 900, d: '100 bodů ochrany' },
    nades:  { n: 'Granáty ×2', price: 300, d: 'Házíš klávesou G, max. 4' },
    boots:  { n: 'Rychlé boty', price: 500, d: 'O 15 % rychlejší pohyb do konce kola' }
  };

  // Obchod rozdělený do kategorií
  FS.SHOP_CATS = [
    { n: 'Pistole', d: 'Druhá zbraň, přepínáš klávesou Q', items: ['autopistol', 'deagle'] },
    { n: 'Samopaly', d: 'Rychlá palba na střední vzdálenost', items: ['smg', 'uzi', 'ssmg'] },
    { n: 'Brokovnice', d: 'Zblízka nejsilnější', items: ['dbl', 'shot', 'autoshot'] },
    { n: 'Pušky', d: 'Univerzální zbraně', items: ['rifle', 'battle', 'lmg'] },
    { n: 'Odstřelovačky', d: 'Na dlouhou vzdálenost', items: ['hunter', 'sniper', 'heavy'] },
    { n: 'Těžké zbraně', d: 'Oheň a výbuchy', items: ['flame', 'glaunch', 'rocket'] },
    { n: 'Výbava', d: 'Vesty, granáty, boty', items: ['armor', 'harmor', 'nades', 'boots'] }
  ];
  FS.itemInfo = id => FS.GUNS[id] ? { n: FS.GUNS[id].n, price: FS.GUNS[id].price, d: FS.GUNS[id].d, gun: true, slot: FS.GUNS[id].slot } : Object.assign({ gun: false }, FS.ITEMS[id]);

  // Vylepšení z beden (bedny nedávají zbraně z obchodu)
  FS.POWERUPS = [
    { id: 'ammo', n: 'Plný zásobník', col: '#ffd166' },
    { id: 'nade', n: '+1 granát', col: '#9be15d' },
    { id: 'armor', n: '+25 vesta', col: '#4aa3ff' },
    { id: 'speed', n: 'Rychlost na 8 s', col: '#3ad6c4' },
    { id: 'dmg', n: 'Dvojité poškození na 8 s', col: '#ff5a3c' },
    { id: 'shield', n: 'Štít na 3 s', col: '#f2f2f2' }
  ];

  // Servery pro navázání spojení online (WebRTC).
  // STUN stačí, když obě sítě dovolí přímé spojení. Na přísnějších sítích (škola, koleje, některé routery)
  // je potřeba TURN server, který spojení přepošle. Zdarma ho dostaneš po registraci třeba na
  // expressturn.com nebo metered.ca (Open Relay). Jméno a heslo z jejich stránky doplň do TURN níže.
  FS.TURN = [
    // ExpressTURN (bezplatný účet). Když údaje v dashboardu obnovíš, přepiš je i tady.
    { urls: ['turn:free.expressturn.com:3478?transport=udp', 'turn:free.expressturn.com:3478?transport=tcp'], username: '000000002113353300', credential: 'syWchZsQHe1HV4e4/HlAd8nTR0w=' }
  ];
  FS.ICE_SERVERS = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ].concat(FS.TURN);

  FS.ECON = { start: 800, drop: 300, win: 1200, lose: 700, max: 12000, dropLife: 25 };
  FS.BUY_TIME = 12;     // sekund nákupu na začátku kola
  FS.END_TIME = 5;      // sekund mezi koly
  FS.MAX_BOXES = 3;     // bedny s vylepšením na mapě najednou
  FS.MAX_MEDS = 2;      // lékárničky na mapě najednou

  // Vzhled map
  FS.THEMES = {
    dusk:   { n: 'Soumrak', sky: ['#1d1233', '#5a2550', '#d8603f'], orb: '#ffcf7a', far: '#3a1838', near: '#2a1230', lights: 'rgba(255,210,120,.35)', solid: '#4a4f5c', line: '#3c404b', top: '#8a96a6', topD: '#5f6878', plat: '#d99a2b', stripe: '#4a2f12', haz: '#c9ccd2', hazBase: '#6b6f78', wall: '#2e2438', win: '#ffcf7a', water: 'rgba(60,110,170,.6)', waterTop: '#9fd0ff', tree: 'round', leaf: '#3f6b3a', stars: true, music: 'dusk' },
    night:  { n: 'Noční město', sky: ['#04060d', '#101830', '#25305c'], orb: '#e8ecff', far: '#111833', near: '#0a0f20', lights: 'rgba(120,210,255,.55)', solid: '#2f3749', line: '#252c3b', top: '#6b7ea3', topD: '#46546e', plat: '#3ad6c4', stripe: '#0d3f3a', haz: '#ff4fa3', hazBase: '#5a1d40', wall: '#171d2e', win: '#ffe28a', water: 'rgba(30,60,120,.65)', waterTop: '#7fd6ff', tree: 'round', leaf: '#1f4a3a', stars: true, music: 'night' },
    desert: { n: 'Poušť', sky: ['#f7d08a', '#f39a5a', '#d9653a'], orb: '#fff4d0', far: '#c4703f', near: '#a75a33', lights: 'rgba(255,240,200,0)', solid: '#b07a45', line: '#956335', top: '#e8b877', topD: '#c9945a', plat: '#7a4b2a', stripe: '#3d2414', haz: '#4f8a3a', hazBase: '#2f5a24', wall: '#c99a62', win: '#5a3a20', water: 'rgba(40,160,170,.65)', waterTop: '#bff6f0', tree: 'palm', leaf: '#3f8a3a', stars: false, cactus: true, music: 'desert' },
    ice:    { n: 'Ledovec', sky: ['#0b2540', '#2a6f9a', '#bfe6f5'], orb: '#ffffff', far: '#7fb0cc', near: '#5b8eae', lights: 'rgba(255,255,255,0)', solid: '#6f8fa8', line: '#5c7a91', top: '#eef9ff', topD: '#bcd9ea', plat: '#9fd8ef', stripe: '#3d7896', haz: '#d9f4ff', hazBase: '#4d7f9c', wall: '#4b6b85', win: '#cdeeff', water: 'rgba(90,170,220,.55)', waterTop: '#ffffff', tree: 'pine', leaf: '#2f5a4a', stars: false, slip: true, music: 'ice' },
    lava:   { n: 'Sopka', sky: ['#120505', '#3a0d0d', '#a2280f'], orb: '#ff7a2f', far: '#2a0c0c', near: '#1a0707', lights: 'rgba(255,120,40,.55)', solid: '#3b2b2b', line: '#2d2020', top: '#6b4a3c', topD: '#523629', plat: '#c9562b', stripe: '#4a1a0c', haz: '#ff6a1a', hazBase: '#ffb347', wall: '#241818', win: '#ff7a2f', water: 'rgba(80,60,60,.6)', waterTop: '#c9a090', tree: 'dead', leaf: '#000', lava: true, stars: false, music: 'lava' },
    harbor: { n: 'Přístav', sky: ['#5fb4e8', '#9fd4f0', '#f3e6c8'], orb: '#fff6d8', far: '#7fa7c4', near: '#5d8aa8', lights: 'rgba(255,255,255,0)', solid: '#6a6f78', line: '#575c64', top: '#9aa2ad', topD: '#7b828c', plat: '#8a5a36', stripe: '#4a2e18', haz: '#c9ccd2', hazBase: '#6b6f78', wall: '#a9563f', win: '#2a3a4a', water: 'rgba(20,110,170,.6)', waterTop: '#d8f3ff', tree: 'round', leaf: '#4a8a3a', stars: false, music: 'harbor' },
    forest: { n: 'Les', sky: ['#6fb8ee', '#bfe6ff', '#eaf8d8'], orb: '#fff6c8', far: '#86bf8e', near: '#5a9a62', lights: 'rgba(255,255,255,0)', solid: '#6b4a2e', line: '#5a3d25', top: '#6fc24a', topD: '#4f9a32', plat: '#a8743e', stripe: '#5a3a1c', haz: '#7a8a3a', hazBase: '#3f4a22', wall: '#7a5a3a', win: '#ffe9a8', water: 'rgba(50,140,200,.6)', waterTop: '#cfefff', tree: 'oak', leaf: '#3f9a3a', stars: false, grass: true, clouds: true, bg: 'hills', petals: 'rgba(120,190,70,.8)', music: 'forest' },
    jungle: { n: 'Džungle', sky: ['#2a5e44', '#6aa866', '#d9f0b0'], orb: '#fff3b0', far: '#3f7a4a', near: '#24553a', lights: 'rgba(255,255,255,0)', solid: '#4f5d44', line: '#3f4a36', top: '#7bd65a', topD: '#56a83c', plat: '#8a5a2b', stripe: '#3d2a14', haz: '#3f8a2a', hazBase: '#1f3a1a', wall: '#5a6a4a', win: '#2a3a22', water: 'rgba(40,140,120,.65)', waterTop: '#c8f5e0', tree: 'jungle', leaf: '#2f8a3a', stars: false, grass: true, bg: 'jungle', music: 'jungle' },
    sakura: { n: 'Třešňový sad', sky: ['#3a2a5a', '#c76a9a', '#ffd1c4'], orb: '#fff0e8', far: '#8a5a8a', near: '#5e3e6e', lights: 'rgba(255,255,255,0)', solid: '#5e5a6a', line: '#4c4858', top: '#ffb7d5', topD: '#e48ab2', plat: '#c9405a', stripe: '#6a1a2a', haz: '#c9ccd2', hazBase: '#6b6f78', wall: '#3a2a3a', win: '#ffd28a', water: 'rgba(90,120,200,.55)', waterTop: '#ffe0ef', tree: 'blossom', leaf: '#ff9ec9', stars: false, bg: 'fuji', petals: 'rgba(255,190,220,.9)', music: 'sakura' },
    castle: { n: 'Hrad', sky: ['#5ea8e6', '#a8d8f5', '#eaf6ff'], orb: '#fffbe0', far: '#9cc49a', near: '#6f9a6e', lights: 'rgba(255,255,255,0)', solid: '#8a8f99', line: '#727782', top: '#b5bac4', topD: '#959aa5', plat: '#8a5a36', stripe: '#4a2e18', haz: '#c9ccd2', hazBase: '#6b6f78', wall: '#5d5866', win: '#ffcf7a', water: 'rgba(40,110,170,.6)', waterTop: '#d8f3ff', tree: 'oak', leaf: '#4a9a3a', stars: false, clouds: true, bg: 'castle', music: 'castle' }
  };
})(window.FS);
