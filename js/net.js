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
      timeout: 'Hostitel neodpovídá. Zkus to znovu, nebo zadej jiný kód. Když to nepomůže, klikni na Test připojení.',
      ice: 'Našli jste se, ale počítače se nedokázaly propojit napřímo – síť to blokuje. Pomůže jiná síť (třeba data z mobilu) nebo TURN server, viz README. Klikni na Test připojení.',
      'browser-incompatible': 'Tenhle prohlížeč neumí přímé spojení. Zkus Chrome, Firefox nebo Safari.',
      network: 'Nejde se spojit se signalizačním serverem. Zkontroluj internet.',
      'server-error': 'Signalizační server teď nefunguje. Zkus to za chvíli.'
    },
    // Test připojení: knihovna, signalizační server a jaké cesty spojení síť dovolí
    async diagnose(say) {
      const out = [];
      const line = (ok, t) => { out.push((ok ? '✔ ' : '✖ ') + t); say(out.join('\n')); };
      say('Testuji…');
      const lib = await load();
      line(lib, lib ? 'Síťová knihovna se načetla.' : 'Síťová knihovna se nenačetla (blokovač reklam? soubor z disku?).');
      if (lib) {
        const Peer = ctor();
        const sig = await new Promise(res => {
          let p; const t = setTimeout(() => { try { p.destroy(); } catch (e) {} res(false); }, 8000);
          try { p = new Peer({ debug: 0 }); p.on('open', () => { clearTimeout(t); p.destroy(); res(true); }); p.on('error', () => { clearTimeout(t); try { p.destroy(); } catch (e) {} res(false); }); } catch (e) { res(false); }
        });
        line(sig, sig ? 'Signalizační server PeerJS je dosažitelný.' : 'Signalizační server PeerJS není dosažitelný (síť nebo blokovač ho blokuje).');
      }
      const kinds = new Set();
      try {
        const pc = new RTCPeerConnection({ iceServers: FS.ICE_SERVERS });
        pc.createDataChannel('t');
        var turnErr = '';
        pc.onicecandidate = e => { if (e.candidate && e.candidate.candidate) { const m = / typ (\w+)/.exec(e.candidate.candidate); if (m) kinds.add(m[1]); } };
        pc.onicecandidateerror = e => { if (/^turns?:/.test(e.url || '')) turnErr = (e.errorCode || '') + ' ' + (e.errorText || ''); };
        await pc.setLocalDescription(await pc.createOffer());
        // počkej, než prohlížeč posbírá všechny cesty (TURN může trvat déle), nejvýš 10 s
        await new Promise(r => { const t = setTimeout(r, 10000); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); setTimeout(r, 300); } }; });
        pc.close();
      } catch (e) { line(false, 'Prohlížeč neumí WebRTC.'); return; }
      line(kinds.has('srflx'), kinds.has('srflx') ? 'STUN funguje: přímé spojení je možné, pokud ho nezablokuje síť druhého hráče.' : 'STUN nefunguje: síť blokuje UDP, přímé spojení skoro jistě neprojde.');
      if (FS.TURN.length) line(kinds.has('relay'), kinds.has('relay') ? 'TURN server funguje: spojení projde i přes přísnou síť.'
        : /401/.test(turnErr) ? 'TURN server odmítl jméno nebo heslo (chyba 401).'
        : turnErr ? 'TURN server je nedostupný (' + turnErr.trim() + '). Síť ho možná blokuje.'
        : 'TURN server se neozval (síť ho blokuje, nebo špatné jméno/heslo).');
      else out.push('ℹ TURN server není nastavený (viz README). Bez něj se přes přísné sítě nespojíte.'), say(out.join('\n'));
    },
    // Vrátí objekt sítě: presence(stav), peers(), hostPeer, tick(), leave(), onLost
    connect(code) {
      return load().then(ok => new Promise((resolve, reject) => {
        const Peer = ctor(); if (!ok || !Peer) { reject({ type: 'nolib' }); return; }
        const hid = 'prestrelka-v2-' + code;
        const opts = { debug: 0, config: { iceServers: FS.ICE_SERVERS } };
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
          const p = new Peer(hid, opts);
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
          const p = new Peer(opts);
          let to = null;
          p.on('open', () => {
            const cn = p.connect(hid, { reliable: true, serialization: 'json' });
            to = setTimeout(() => { if (!net.peer) { p.destroy(); reject({ type: 'timeout' }); } }, 15000);
            cn.on('open', () => { clearTimeout(to); net.peer = p; net.hostConn = cn; resolve(net); });
            // když selže přímé propojení, ohlas to hned a přesně
            const watch = setInterval(() => {
              const pc = cn.peerConnection; if (!pc) return;
              if (net.peer) { clearInterval(watch); return; }
              if (pc.iceConnectionState === 'failed') { clearInterval(watch); clearTimeout(to); p.destroy(); reject({ type: 'ice' }); }
            }, 300);
            setTimeout(() => clearInterval(watch), 13000);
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
