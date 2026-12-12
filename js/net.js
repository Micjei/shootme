// Online hra: přímé spojení mezi prohlížeči (WebRTC přes knihovnu PeerJS).
// Kdo zadá kód první, je hostitel. Ostatní posílají svůj stav hostiteli a ten ho rozesílá všem.
(function (FS) {
  const URLS = [
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js'
  ];
  const ctor = () => typeof window.Peer === 'function' ? window.Peer : (window.peerjs && typeof window.peerjs.Peer === 'function' ? window.peerjs.Peer : null);
  let libP = null;
  function load() {
    if (ctor()) return Promise.resolve(true);
    if (libP) return libP;
    libP = (async () => {
      for (const u of URLS) {
        const ok = await new Promise(r => { const s = document.createElement('script'); s.src = u; s.async = true; s.onload = () => r(!!ctor()); s.onerror = () => r(false); document.head.appendChild(s); });
        if (ok) return true;
      }
      libP = null; return false;
    })();
    return libP;
  }

  FS.Net = {
    load,
    ERR: {
      nolib: 'Nepodařilo se načíst síťovou knihovnu. Otevři hru z adresy na GitHub Pages (ne jako soubor z disku) a zkontroluj internet.',
      timeout: 'Hostitel neodpovídá. Zkus to znovu, nebo zadej jiný kód.',
      'browser-incompatible': 'Tenhle prohlížeč neumí přímé spojení. Zkus Chrome, Firefox nebo Safari.',
      network: 'Nejde se spojit se signalizačním serverem. Zkontroluj internet.',
      'server-error': 'Signalizační server teď nefunguje. Zkus to za chvíli.'
    },
    // Vrátí objekt sítě: presence(stav), peers(), hostPeer, tick(), leave(), onLost
    connect(code) {
      return load().then(ok => new Promise((resolve, reject) => {
        const Peer = ctor(); if (!ok || !Peer) { reject({ type: 'nolib' }); return; }
        const hid = 'prestrelka-v2-' + code;
        const net = { host: false, mine: null, others: new Map(), peer: null, conns: new Map(), hostConn: null, hostPeer: null, closed: false, last: 0, onLost: null, rate: 33 };
        net.presence = p => { net.mine = p; };
        net.peers = () => [...net.others].map(([k, v]) => ({ peer: k, presence: v || {} }));
        net.leave = () => { net.closed = true; try { net.peer && net.peer.destroy(); } catch (e) {} };
        net.tick = () => {
          const t = performance.now(); if (t - net.last < net.rate || !net.mine) return; net.last = t;
          if (net.host) {
            const ps = Object.fromEntries(net.others); ps[net.peer.id] = net.mine;
            const msg = { t: 'all', ps, host: net.peer.id };
            for (const cn of net.conns.values()) if (cn.open) try { cn.send(msg); } catch (e) {}
          } else if (net.hostConn && net.hostConn.open) try { net.hostConn.send({ t: 'me', p: net.mine }); } catch (e) {}
        };
        const lost = () => { if (net.closed) return; net.closed = true; try { net.peer && net.peer.destroy(); } catch (e) {} if (net.onLost) net.onLost(); };
        function asHost() {
          const p = new Peer(hid, { debug: 0 });
          p.on('open', () => { net.host = true; net.peer = p; net.hostPeer = p.id; resolve(net); });
          p.on('connection', cn => {
            cn.on('open', () => net.conns.set(cn.peer, cn));
            cn.on('data', d => { if (d && d.t === 'me' && d.p && typeof d.p === 'object') net.others.set(cn.peer, d.p); });
            const gone = () => { net.others.delete(cn.peer); net.conns.delete(cn.peer); };
            cn.on('close', gone); cn.on('error', gone);
          });
          p.on('disconnected', () => { if (!net.closed) try { p.reconnect(); } catch (e) {} });
          p.on('error', e => {
            if (e.type === 'unavailable-id' && !net.peer) { p.destroy(); asClient(); return; }
            if (!net.peer) { p.destroy(); reject(e); }
          });
        }
        function asClient() {
          const p = new Peer({ debug: 0 });
          let to = null;
          p.on('open', () => {
            const cn = p.connect(hid, { reliable: true, serialization: 'json' });
            to = setTimeout(() => { if (!net.peer) { p.destroy(); reject({ type: 'timeout' }); } }, 12000);
            cn.on('open', () => { clearTimeout(to); net.peer = p; net.hostConn = cn; resolve(net); });
            cn.on('data', d => {
              if (d && d.t === 'all' && d.ps && typeof d.ps === 'object') {
                net.hostPeer = typeof d.host === 'string' ? d.host : null;
                net.others = new Map(Object.entries(d.ps).filter(([k]) => k !== p.id));
              }
            });
            cn.on('close', lost); cn.on('error', lost);
          });
          p.on('error', e => {
            if (!net.peer) { clearTimeout(to); p.destroy(); reject(e); }
            else if (e.type === 'peer-unavailable' || e.type === 'network') lost();
          });
        }
        asHost();
      }));
    }
  };
})(window.FS);
