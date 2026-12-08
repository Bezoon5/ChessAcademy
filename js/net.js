/* Chess Academy – two-phone connection.
   Same idea as Paper Penalties: the host gets a 4-letter code, other phones join with it.
   The first phone to join plays; any more phones can watch.
   Phones talk directly with PeerJS (WebRTC); the free PeerJS server only introduces them.
   For testing on one computer, add ?net=local to the address to use browser tabs instead. */
(function (root) {
  'use strict';
  const PEERJS_LOCAL = 'js/peerjs.min.js';
  const PEERJS_CDN = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIX = 'chess-academy-v2-';
  // Several free STUN servers, so a phone on mobile data has more than one way to find its public address.
  const ICE = { iceServers: [
    { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:global.stun.twilio.com:3478' }
  ], iceCandidatePoolSize: 4 };
  // For testing only: ?peer=localhost:9000 uses your own PeerJS server instead of the free public one.
  function peerOptions() {
    const m = /[?&]peer=([^&:]+):(\d+)/.exec(location.search);
    const o = { config: ICE, debug: 0 };
    if (m) Object.assign(o, { host: m[1], port: +m[2], path: '/', secure: false });
    return o;
  }

  function genCode() {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ';
    let c = ''; for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)];
    return c;
  }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = src; sc.onload = () => res(); sc.onerror = () => { sc.remove(); rej(new Error('peerjs-load')); };
      document.head.appendChild(sc);
    });
  }
  // The copy that ships with the app first (works even when the CDN is blocked), the CDN as a back-up.
  function loadPeerJS() {
    if (root.Peer) return Promise.resolve();
    return loadScript(PEERJS_LOCAL).catch(() => loadScript(PEERJS_CDN));
  }

  /* A link:
       send(obj, to)   guest: to the host. host: to one phone (to = id) or everyone (no id)
       onMessage(fn(msg, fromId)), onPeer(fn(id, 'open' | 'close')), onStatus(fn(status)), isOpen(id), close()
       status (guest only): 'searching' | 'not-found' | 'connected' | 'offline' */
  function makeLink() {
    const msgFns = [], peerFns = [], statusFns = [];
    return {
      msgFns, peerFns, statusFns, status: '',
      onMessage(f) { msgFns.push(f); },
      onPeer(f) { peerFns.push(f); },
      onStatus(f) { statusFns.push(f); },
      emitMsg(m, from) { msgFns.forEach(f => f(m, from)); },
      emitPeer(id, s) { peerFns.forEach(f => f(id, s)); },
      emitStatus(s) { if (this.status === s) return; this.status = s; statusFns.forEach(f => f(s)); }
    };
  }

  function peerLink(code, isHost) {
    const id = PREFIX + code.toLowerCase();
    const L = makeLink();
    const conns = new Map(); // remote id -> DataConnection
    let peer = null, retry = null, closed = false, everReady = false, reviving = false;

    const attach = (c, rid) => {
      c.on('open', () => { conns.set(rid, c); L.emitPeer(rid, 'open'); L.emitStatus('connected'); });
      c.on('data', d => L.emitMsg(d, rid));
      c.on('close', () => { if (conns.get(rid) === c) { conns.delete(rid); L.emitPeer(rid, 'close'); } });
      c.on('error', () => { });
    };
    // Guest: keep knocking on the host's door until the connection is open.
    const knock = () => {
      if (closed || isHost || !peer || peer.destroyed) return;
      const c = conns.get('host'); if (c && c.open) return;
      if (peer.disconnected) { try { peer.reconnect(); } catch (_) { } return; }
      attach(peer.connect(id, { reliable: true }), 'host');
    };
    const startRetry = () => { clearInterval(retry); retry = setInterval(knock, 3000); };

    // (Re)create the peer. The host asks for its code as its id; the guest takes any id.
    const makePeer = () => {
      const p = isHost ? new root.Peer(id, peerOptions()) : new root.Peer(peerOptions());
      peer = p;
      p.on('disconnected', () => { if (!closed && peer === p) setTimeout(() => { try { if (!p.destroyed) p.reconnect(); } catch (_) { } }, 1000); });
      p.on('close', () => { if (!closed && peer === p && everReady) setTimeout(revive, 1500); });
      return p;
    };
    // Called when the phone wakes up, comes back online or the app returns to the front.
    const revive = () => {
      if (closed || !everReady || reviving) return;
      const open = [...conns.values()].some(c => c.open);
      const signalling = peer && !peer.destroyed && !peer.disconnected;
      if (signalling && (isHost || open)) return;
      reviving = true;
      const done = () => { reviving = false; };
      if (peer && !peer.destroyed && peer.disconnected) {
        try { peer.reconnect(); } catch (_) { }
        setTimeout(() => { done(); if (!closed && peer && (peer.destroyed || peer.disconnected)) revive(); else if (!isHost) knock(); }, 2500);
        return;
      }
      // The peer was destroyed (the browser can do this while the app sleeps). Make a fresh one with the same id.
      try { peer && peer.destroy(); } catch (_) { }
      let tries = 0;
      const again = () => {
        if (closed) return done();
        const p = makePeer();
        p.on('open', () => { if (isHost) p.on('connection', c => attach(c, c.peer)); else { knock(); } done(); });
        p.on('error', e => {
          if (peer !== p) return;
          if (isHost && e && e.type === 'unavailable-id' && ++tries < 8) { try { p.destroy(); } catch (_) { } setTimeout(again, 2500); } // the server still thinks the old one is there
        });
      };
      again();
    };
    const onWake = () => { if (document.visibilityState === 'visible') setTimeout(revive, 300); };
    document.addEventListener('visibilitychange', onWake);
    root.addEventListener('online', revive);
    root.addEventListener('pageshow', revive);

    L.send = (obj, to) => {
      const targets = to ? [conns.get(to)] : [...conns.values()];
      let ok = false;
      for (const c of targets) if (c && c.open) { try { c.send(obj); ok = true; } catch (e) { } }
      return ok;
    };
    L.isOpen = rid => { const c = conns.get(rid); return !!(c && c.open); };
    L.debugPeer = () => peer; // for tests
    L.close = () => {
      closed = true; clearInterval(retry);
      document.removeEventListener('visibilitychange', onWake); root.removeEventListener('online', revive); root.removeEventListener('pageshow', revive);
      try { peer && peer.destroy(); } catch (e) { }
    };
    return loadPeerJS().then(() => new Promise((resolve, reject) => {
      let ready = false;
      const p = makePeer();
      p.on('open', () => {
        ready = true; everReady = true;
        if (isHost) p.on('connection', c => attach(c, c.peer));
        else { L.emitStatus('searching'); knock(); startRetry(); }
        resolve(L);
      });
      p.on('error', e => {
        const t = e && e.type;
        if (!ready) { try { p.destroy(); } catch (_) { } reject(new Error(t === 'unavailable-id' ? 'code-taken' : 'peer-error')); return; }
        if (!isHost && t === 'peer-unavailable') L.emitStatus('not-found');      // nobody is hosting that code (yet)
        else if (t === 'network' || t === 'server-error' || t === 'socket-error') L.emitStatus('offline');
      });
      setTimeout(() => { if (!ready) { try { p.destroy(); } catch (_) { } reject(new Error('timeout')); } }, 12000);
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
      if (d.hello) { if (!open.has(d.from)) { open.add(d.from); L.emitPeer(d.from, 'open'); L.emitStatus('connected'); } if (d.hello === 1) bc.postMessage({ from: me, to: d.from, hello: 2 }); return; }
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
