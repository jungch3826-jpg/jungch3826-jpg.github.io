// 공개 주소에서 쓰는 연결: 로그인 없이 기기끼리 바로 잇는다 (PeerJS).
// 방장 기기가 가운데에서 모두의 소식을 나눠 준다. 방장이 나가면 방이 닫힌다.
window.SM = window.SM || {};
(function () {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';

  function join(code, host) {
    return new Promise((ok, no) => {
      const hub = 'solmaru-gt-' + code, peer = host ? new window.Peer(hub) : new window.Peer();
      const all = new Map(), links = new Map(), fs = new Set(), bads = new Set();
      let mine = {}, off = false, ready = false, iv = 0;
      const tell = () => fs.forEach(f => f());
      const out = (m, but) => { for (const [k, l] of links) if (k !== but && l.c.open) try { l.c.send(m); } catch (e) { } };
      const stop = () => { if (off) return; off = true; clearInterval(iv); out({ id: peer.id, bye: 1 }); setTimeout(() => peer.destroy(), 150); };
      const fail = () => { const was = ready; stop(); if (was) [...bads].forEach(f => f()); else no(new Error('join')); };
      const gone = k => { if (!links.delete(k) || off) return; if (!host) { fail(); return; } if (all.delete(k)) { out({ id: k, bye: 1 }); tell(); } };
      const api = {
        set(p) { mine = Object.assign({}, mine, p); for (const k in mine) if (mine[k] === null) delete mine[k]; out({ id: peer.id, p: mine }); tell(); },
        peers: () => [{ id: peer.id, me: true, p: mine }, ...[...all].map(([k, p]) => ({ id: k, me: false, p }))],
        on(f, bad) { fs.add(f); if (bad) bads.add(bad); setTimeout(f, 0); return () => { fs.delete(f); bads.delete(bad); }; },
        leave: stop
      };
      const done = () => {
        if (ready || off) return; ready = true; ok(api);
        iv = setInterval(() => { out({ hi: 1 }); const now = Date.now(); for (const [k, l] of [...links]) if (now - l.t > 10000) { l.c.close(); gone(k); } }, 1000);
      };
      const hear = (l, m) => {
        l.t = Date.now(); if (off || !m || typeof m !== 'object' || m.hi) return;
        const id = host ? l.c.peer : m.id; if (typeof id !== 'string' || id === peer.id) return;
        if (m.bye) { if (host || id === hub) { l.c.close(); gone(l.c.peer); } else if (all.delete(id)) tell(); return; }
        let p = m.p; if (!p || typeof p !== 'object' || JSON.stringify(p).length > 4000 || (!all.has(id) && all.size > 20)) return;
        if (host) { p = Object.assign({}, p); delete p.h; delete p.g; delete p.l; } // 손님은 방장 행세를 할 수 없다
        all.set(id, p); if (host) out({ id, p }, id); tell();
      };
      const link = c => {
        const l = { c, t: Date.now() }; links.set(c.peer, l);
        c.on('close', () => { if (links.get(c.peer) === l) gone(c.peer); });
        c.on('data', m => hear(l, m));
        c.on('open', () => { l.t = Date.now(); if (host) { c.send({ id: peer.id, p: mine }); for (const [k, p] of all) c.send({ id: k, p }); } else { c.send({ id: peer.id, p: mine }); done(); } });
      };
      peer.on('open', () => { if (host) done(); else if (!links.size) link(peer.connect(hub, { reliable: true, serialization: 'json' })); });
      if (host) peer.on('connection', c => links.size < 10 ? link(c) : c.close());
      peer.on('disconnected', () => { if (!off) setTimeout(() => { if (!off && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500); });
      peer.on('error', e => { if (!ready && !off) { off = true; peer.destroy(); no(new Error(e.type)); } });
      setTimeout(() => { if (!ready && !off) fail(); }, 15000);
      addEventListener('pagehide', stop);
    });
  }

  SM.viaPeer = async function () {
    if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => no(new Error('peerjs')); document.head.append(s); });
    return { direct: true, lobby: { set() { }, peers: () => [], on() { } }, join };
  };
})();
