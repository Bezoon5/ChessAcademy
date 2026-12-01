/* Chess Academy – two-phone connection.
   Same idea as Paper Penalties: the host gets a 4-letter code, the other phone joins with it.
   Phones talk directly with PeerJS (WebRTC); the free PeerJS server only introduces them.
   For testing on one computer, add ?net=local to the address to use two browser tabs instead. */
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

  // A link has: send(obj), onMessage(fn), onStatus(fn: 'connected'|'waiting'|'lost'), close()
  function makeEmitter() {
    const msgFns = [], statusFns = [];
    return {
      msgFns, statusFns,
      emitMsg: m => msgFns.forEach(f => f(m)),
      emitStatus: s => statusFns.forEach(f => f(s))
    };
  }

  function peerLink(code, isHost) {
    const id = PREFIX + code.toLowerCase();
    const em = makeEmitter();
    let peer = null, conn = null, retry = null, closed = false;
    const attach = c => {
      conn = c;
      c.on('open', () => { clearInterval(retry); em.emitStatus('connected'); });
      c.on('data', d => em.emitMsg(d));
      c.on('close', () => { if (conn === c) { conn = null; em.emitStatus('lost'); if (!isHost && !closed) startRetry(); } });
      c.on('error', () => {});
    };
    const startRetry = () => {
      clearInterval(retry);
      retry = setInterval(() => {
        if (conn && conn.open) return;
        if (peer && !peer.destroyed && !peer.disconnected) attach(peer.connect(id, { reliable: true }));
      }, 2500);
    };
    const link = {
      send(obj) { if (conn && conn.open) { try { conn.send(obj); return true; } catch (e) { } } return false; },
      onMessage(f) { em.msgFns.push(f); },
      onStatus(f) { em.statusFns.push(f); },
      close() { closed = true; clearInterval(retry); try { peer && peer.destroy(); } catch (e) { } },
      get connected() { return !!(conn && conn.open); }
    };
    return loadPeerJS().then(() => new Promise((resolve, reject) => {
      let ready = false;
      peer = isHost ? new root.Peer(id) : new root.Peer();
      peer.on('open', () => {
        ready = true;
        if (isHost) {
          peer.on('connection', c => { if (conn && conn.open) { c.close(); return; } attach(c); });
          em.emitStatus('waiting');
        } else { attach(peer.connect(id, { reliable: true })); startRetry(); }
        resolve(link);
      });
      peer.on('error', e => {
        const t = e && e.type;
        if (!ready) { try { peer.destroy(); } catch (_) { } reject(new Error(t === 'unavailable-id' ? 'code-taken' : 'peer-error')); return; }
        if (t === 'peer-unavailable') return; // host not there (yet) – retry loop keeps trying
      });
      peer.on('disconnected', () => { if (!closed) setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (_) { } }, 1000); });
      setTimeout(() => { if (!ready) { try { peer.destroy(); } catch (_) { } reject(new Error('timeout')); } }, 12000);
    }));
  }

  // Test transport: two tabs of the same browser
  function localLink(code, isHost) {
    const em = makeEmitter();
    const bc = new BroadcastChannel('chess-academy-' + code);
    const me = isHost ? 'host' : 'guest', them = isHost ? 'guest' : 'host';
    let connected = false;
    bc.onmessage = e => {
      const d = e.data; if (d.to !== me) return;
      if (d.hello) { if (!connected) { connected = true; em.emitStatus('connected'); } if (d.hello === 1) bc.postMessage({ to: them, hello: 2 }); return; }
      if (d.bye) { connected = false; em.emitStatus('lost'); return; }
      em.emitMsg(d.m);
    };
    setTimeout(() => { em.emitStatus(isHost ? 'waiting' : 'lost'); bc.postMessage({ to: them, hello: 1 }); }, 50);
    return Promise.resolve({
      send(obj) { bc.postMessage({ to: them, m: obj }); return connected; },
      onMessage(f) { em.msgFns.push(f); },
      onStatus(f) { em.statusFns.push(f); },
      close() { bc.postMessage({ to: them, bye: 1 }); bc.close(); },
      get connected() { return connected; }
    });
  }

  const useLocal = /[?&]net=local/.test(location.search);
  const available = useLocal ? 'BroadcastChannel' in root : 'RTCPeerConnection' in root;

  root.Net = {
    genCode,
    available,
    connect(code, isHost) { return useLocal ? localLink(code, isHost) : peerLink(code, isHost); }
  };
})(window);
