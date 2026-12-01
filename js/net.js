/* Chess Academy – two-phone connection.
   Same idea as Paper Penalties: the host gets a 4-letter code, other phones join with it.
   The first phone to join plays; any more phones can watch.
   Phones talk directly with PeerJS (WebRTC); the free PeerJS server only introduces them.
   For testing on one computer, add ?net=local to the address to use browser tabs instead. */
(function (root) {
  'use strict';
  const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIX = 'chess-academy-v2-';

  function genCode() {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ';
    let c = ''; for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)];
    return c;
  }

  function loadPeerJS() {
    if (root.Peer) return Promise.resolve();
    return new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = PEERJS_URL; sc.onload = () => res(); sc.onerror = () => rej(new Error('peerjs-load'));
      document.head.appendChild(sc);
    });
  }

  /* A link:
       send(obj, to)   guest: to the host. host: to one phone (to = id) or everyone (no id)
       onMessage(fn(msg, fromId)), onPeer(fn(id, 'open' | 'close')), isOpen(id), close() */
  function makeLink() {
    const msgFns = [], peerFns = [];
    return {
      msgFns, peerFns,
      onMessage(f) { msgFns.push(f); },
      onPeer(f) { peerFns.push(f); },
      emitMsg(m, from) { msgFns.forEach(f => f(m, from)); },
      emitPeer(id, s) { peerFns.forEach(f => f(id, s)); }
    };
  }

  function peerLink(code, isHost) {
    const id = PREFIX + code.toLowerCase();
    const L = makeLink();
    const conns = new Map(); // remote id -> DataConnection
    let peer = null, retry = null, closed = false;
    const attach = (c, rid) => {
      c.on('open', () => { conns.set(rid, c); clearInterval(retry); L.emitPeer(rid, 'open'); });
      c.on('data', d => L.emitMsg(d, rid));
      c.on('close', () => { if (conns.get(rid) === c) { conns.delete(rid); L.emitPeer(rid, 'close'); if (!isHost && !closed) startRetry(); } });
      c.on('error', () => { });
    };
    const startRetry = () => {
      clearInterval(retry);
      retry = setInterval(() => {
        const c = conns.get('host'); if (c && c.open) return;
        if (peer && !peer.destroyed && !peer.disconnected) attach(peer.connect(id, { reliable: true }), 'host');
      }, 2500);
    };
    L.send = (obj, to) => {
      const targets = to ? [conns.get(to)] : [...conns.values()];
      let ok = false;
      for (const c of targets) if (c && c.open) { try { c.send(obj); ok = true; } catch (e) { } }
      return ok;
    };
    L.isOpen = rid => { const c = conns.get(rid); return !!(c && c.open); };
    L.close = () => { closed = true; clearInterval(retry); try { peer && peer.destroy(); } catch (e) { } };
    return loadPeerJS().then(() => new Promise((resolve, reject) => {
      let ready = false;
      peer = isHost ? new root.Peer(id) : new root.Peer();
      peer.on('open', () => {
        ready = true;
        if (isHost) peer.on('connection', c => attach(c, c.peer));
        else { attach(peer.connect(id, { reliable: true }), 'host'); startRetry(); }
        resolve(L);
      });
      peer.on('error', e => {
        const t = e && e.type;
        if (!ready) { try { peer.destroy(); } catch (_) { } reject(new Error(t === 'unavailable-id' ? 'code-taken' : 'peer-error')); }
      });
      peer.on('disconnected', () => { if (!closed) setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (_) { } }, 1000); });
      setTimeout(() => { if (!ready) { try { peer.destroy(); } catch (_) { } reject(new Error('timeout')); } }, 12000);
    }));
  }

  // Test transport: several tabs of the same browser
  function localLink(code, isHost) {
    const L = makeLink();
    const bc = new BroadcastChannel('chess-academy-' + code);
    const me = isHost ? 'host' : 'g' + Math.random().toString(36).slice(2, 8);
    const open = new Set();
    bc.onmessage = e => {
      const d = e.data;
      if (d.to !== me && d.to !== '*') return;
      if (isHost ? d.from === 'host' : d.from !== 'host') return;
      if (d.hello) { if (!open.has(d.from)) { open.add(d.from); L.emitPeer(d.from, 'open'); } if (d.hello === 1) bc.postMessage({ from: me, to: d.from, hello: 2 }); return; }
      if (d.bye) { open.delete(d.from); L.emitPeer(d.from, 'close'); return; }
      L.emitMsg(d.m, d.from);
    };
    setTimeout(() => { if (!isHost) bc.postMessage({ from: me, to: 'host', hello: 1 }); }, 50);
    L.send = (obj, to) => { bc.postMessage({ from: me, to: isHost ? (to || '*') : 'host', m: obj }); return true; };
    L.isOpen = rid => open.has(rid);
    L.close = () => { bc.postMessage({ from: me, to: isHost ? '*' : 'host', bye: 1 }); bc.close(); };
    return Promise.resolve(L);
  }

  const useLocal = /[?&]net=local/.test(location.search);
  const available = useLocal ? 'BroadcastChannel' in root : 'RTCPeerConnection' in root;

  root.Net = {
    genCode,
    available,
    connect(code, isHost) { return useLocal ? localLink(code, isHost) : peerLink(code, isHost); }
  };
})(window);
