/* Chess Academy – computer opponent.
   Alpha-beta search with iterative deepening, quiescence, a transposition table,
   piece-square evaluation and "mop-up" knowledge so it can finish endgames.
   Runs as a Web Worker (postMessage {id, fen, history, level|time}) or in Node for tests. */
(function (root) {
  'use strict';
  const Core = typeof module !== 'undefined' && module.exports ? require('./chess.js') : (importScripts('chess.js'), root.ChessCore);
  const { Chess } = Core;

  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
    ke: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50]
  };
  const MATE = 100000;
  const PASSED = [0, 120, 80, 50, 30, 15, 10, 0]; // by rank index from promotion side (index 1 = 7th rank)

  // Zobrist hashing (32-bit)
  let seed = 0x9e3779b9;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
  const PIECES = 'PNBRQKpnbrqk';
  const Z = []; for (let i = 0; i < 12; i++) { Z.push([]); for (let s = 0; s < 64; s++) Z[i].push(rnd()); }
  const ZT = rnd(), ZC = {}; for (const ch of 'KQkq') ZC[ch] = rnd();
  const ZE = []; for (let f = 0; f < 8; f++) ZE.push(rnd());
  function hash(c) {
    let h = 0; const b = c.board;
    for (let s = 0; s < 64; s++) if (b[s]) h ^= Z[PIECES.indexOf(b[s])][s];
    if (c.turn === 'b') h ^= ZT;
    for (const ch of c.castling) h ^= ZC[ch];
    if (c.ep >= 0) h ^= ZE[c.ep & 7];
    return h >>> 0;
  }

  function evaluate(c) {
    const b = c.board;
    let mg = 0, phase = 0, wMat = 0, bMat = 0, wPawns = 0, bPawns = 0, wk = -1, bk = -1;
    const wpf = new Array(8).fill(0), bpf = new Array(8).fill(0);
    const wPawnSq = [], bPawnSq = [];
    for (let s = 0; s < 64; s++) {
      const p = b[s]; if (!p) continue;
      const t = p.toLowerCase(), white = p !== t;
      if (t === 'k') { if (white) wk = s; else bk = s; continue; }
      if (t === 'p') { if (white) { wPawns++; wpf[s & 7]++; wPawnSq.push(s); } else { bPawns++; bpf[s & 7]++; bPawnSq.push(s); } }
      else phase += t === 'q' ? 4 : t === 'r' ? 2 : 1;
      const v = VAL[t] + PST[t][white ? s : s ^ 56];
      if (white) { mg += v; wMat += VAL[t]; } else { mg -= v; bMat += VAL[t]; }
    }
    if (phase > 24) phase = 24;
    const egW = 1 - phase / 24; // 0 opening … 1 bare endgame
    // King: blend middlegame safety and endgame activity
    if (wk >= 0) mg += Math.round(PST.k[wk] * (1 - egW) + PST.ke[wk] * egW);
    if (bk >= 0) mg -= Math.round(PST.k[bk ^ 56] * (1 - egW) + PST.ke[bk ^ 56] * egW);
    // Pawn structure: passed pawns grow in value towards the endgame
    for (const s of wPawnSq) {
      const f = s & 7, r = s >> 3;
      let passed = true;
      for (let rr = r - 1; rr >= 0 && passed; rr--) for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) if (b[rr * 8 + ff] === 'p') { passed = false; break; }
      if (passed) {
        mg += Math.round(PASSED[r] * (0.4 + egW));
        if (egW > 0.5 && bk >= 0) { // rule of the square, roughly: enemy king distance to promotion square
          const prom = f, dist = Math.max(Math.abs((bk & 7) - f), (bk >> 3)) - (c.turn === 'b' ? 1 : 0);
          if (dist > r && phase === 0) mg += 400;
          mg += 6 * Math.max(Math.abs((bk & 7) - prom), Math.abs((bk >> 3) - (r - 1))) - 4 * Math.max(Math.abs((wk & 7) - f), Math.abs((wk >> 3) - (r - 1)));
        }
      }
      if (wpf[f] > 1) mg -= 12;
    }
    for (const s of bPawnSq) {
      const f = s & 7, r = s >> 3;
      let passed = true;
      for (let rr = r + 1; rr < 8 && passed; rr++) for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) if (b[rr * 8 + ff] === 'P') { passed = false; break; }
      if (passed) {
        mg -= Math.round(PASSED[7 - r] * (0.4 + egW));
        if (egW > 0.5 && wk >= 0) {
          const dist = Math.max(Math.abs((wk & 7) - f), 7 - (wk >> 3)) - (c.turn === 'w' ? 1 : 0);
          if (dist > 7 - r && phase === 0) mg -= 400;
          mg -= 6 * Math.max(Math.abs((wk & 7) - f), Math.abs((wk >> 3) - (r + 1))) - 4 * Math.max(Math.abs((bk & 7) - f), Math.abs((bk >> 3) - (r + 1)));
        }
      }
      if (bpf[f] > 1) mg += 12;
    }
    // Mop-up: help the stronger side drive a bare king to the edge
    if (wk >= 0 && bk >= 0) {
      const diff = (wMat + wPawns * 0) - (bMat + bPawns * 0);
      const cd = s => { const f = s & 7, r = s >> 3; return Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4); };
      const kd = Math.abs((wk & 7) - (bk & 7)) + Math.abs((wk >> 3) - (bk >> 3));
      if (diff >= 400 && bMat === 0 && bPawns === 0) mg += 12 * cd(bk) + 5 * (14 - kd);
      if (-diff >= 400 && wMat === 0 && wPawns === 0) mg -= 12 * cd(wk) + 5 * (14 - kd);
    }
    return c.turn === 'w' ? mg : -mg;
  }

  function orderScore(m, ttBest, killers, ply) {
    if (ttBest && m.from === ttBest.from && m.to === ttBest.to && (m.promo || '') === (ttBest.promo || '')) return 1e6;
    let s = 0;
    if (m.captured) s += 10000 + 10 * VAL[m.captured.toLowerCase()] - VAL[m.piece.toLowerCase()] / 10;
    if (m.promo) s += 9000 + VAL[m.promo];
    const k = killers[ply];
    if (k && k.some(x => x && x.from === m.from && x.to === m.to)) s += 5000;
    return s;
  }

  function search(fen, opts) {
    opts = opts || {};
    const c = new Chess(fen);
    const tt = new Map();
    const killers = [];
    const deadline = Date.now() + (opts.time || 1000);
    const maxDepth = opts.depth || 64;
    const pathHashes = (opts.history || []).map(f => { try { return hash(new Chess(f)); } catch (e) { return -1; } });
    let nodes = 0, aborted = false;

    function quiesce(alpha, beta, ply) {
      nodes++;
      if ((nodes & 2047) === 0 && Date.now() > deadline) aborted = true;
      if (aborted) return 0;
      const stand = evaluate(c);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (ply > 40) return stand;
      const moves = c.legalMoves({ capturesOnly: true });
      moves.sort((a, b) => orderScore(b, null, killers, ply) - orderScore(a, null, killers, ply));
      for (const m of moves) {
        c.makeMove(m);
        const sc = -quiesce(-beta, -alpha, ply + 1);
        c.unmakeMove();
        if (aborted) return 0;
        if (sc >= beta) return sc;
        if (sc > alpha) alpha = sc;
      }
      return alpha;
    }

    function negamax(depth, alpha, beta, ply, stack) {
      nodes++;
      if ((nodes & 2047) === 0 && Date.now() > deadline) aborted = true;
      if (aborted) return 0;
      const h = hash(c);
      if (ply > 0) {
        if (c.half >= 100) return 0;
        // repetition along the search path or with the game history
        for (let i = stack.length - 2; i >= 0; i -= 2) if (stack[i] === h) return 0;
        if (pathHashes.includes(h)) return 0;
      }
      const inCheck = c.inCheck();
      if (inCheck && ply < 30) depth++;
      if (depth <= 0) return quiesce(alpha, beta, ply);
      const alpha0 = alpha;
      const e = tt.get(h);
      if (e && e.depth >= depth && ply > 0) {
        if (e.flag === 0) return e.score;
        if (e.flag === 1 && e.score >= beta) return e.score;
        if (e.flag === 2 && e.score <= alpha) return e.score;
      }
      const moves = c.legalMoves();
      if (!moves.length) return inCheck ? -MATE + ply : 0;
      // insufficient material: bare kings or a single minor
      const ttBest = e && e.best;
      moves.sort((a, b) => orderScore(b, ttBest, killers, ply) - orderScore(a, ttBest, killers, ply));
      let best = -Infinity, bestMove = null;
      stack.push(h);
      for (const m of moves) {
        c.makeMove(m);
        const sc = -negamax(depth - 1, -beta, -alpha, ply + 1, stack);
        c.unmakeMove();
        if (aborted) { stack.pop(); return 0; }
        if (sc > best) { best = sc; bestMove = m; }
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) {
          if (!m.captured) { killers[ply] = killers[ply] || []; killers[ply].unshift(m); killers[ply].length = 2; }
          break;
        }
      }
      stack.pop();
      if (tt.size > 800000) tt.clear();
      tt.set(h, { depth, score: best, flag: best <= alpha0 ? 2 : best >= beta ? 1 : 0, best: bestMove });
      return best;
    }

    const excl = opts.exclude || [];
    const rootMoves = c.legalMoves().filter(m => !excl.includes(Core.sqName(m.from) + Core.sqName(m.to) + (m.promo || '')));
    if (!rootMoves.length) return { best: null };
    const toUci = m => Core.sqName(m.from) + Core.sqName(m.to) + (m.promo || '');

    // Weaker levels: score every root move at a fixed depth, then pick with noise
    if (opts.noise) {
      const scored = [];
      for (const m of rootMoves) {
        c.makeMove(m);
        const sc = -negamax((opts.depth || 1) - 1, -MATE - 1, MATE + 1, 1, [hash(c)]);
        c.unmakeMove();
        scored.push({ m, sc: sc + (Math.random() * 2 - 1) * opts.noise });
      }
      scored.sort((a, b) => b.sc - a.sc);
      return { best: toUci(scored[0].m), score: Math.round(scored[0].sc), depth: opts.depth || 1, nodes };
    }

    let bestMove = rootMoves[0], bestScore = 0, reached = 0;
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -MATE - 1, beta = MATE + 1, localBest = null, localScore = -Infinity;
      const e = tt.get(hash(c));
      const ordered = rootMoves.slice().sort((a, b) => orderScore(b, (e && e.best) || bestMove, killers, 0) - orderScore(a, (e && e.best) || bestMove, killers, 0));
      for (const m of ordered) {
        c.makeMove(m);
        const sc = -negamax(d - 1, -beta, -alpha, 1, [hash(c)]);
        c.unmakeMove();
        if (aborted) break;
        if (sc > localScore) { localScore = sc; localBest = m; }
        if (sc > alpha) alpha = sc;
      }
      if (aborted && !localBest) break;
      if (localBest) { bestMove = localBest; bestScore = localScore; reached = d; }
      tt.set(hash(c), { depth: d, score: bestScore, flag: 0, best: bestMove });
      if (aborted) break;
      if (Math.abs(bestScore) > MATE - 200) break; // mate found
      if (Date.now() > deadline - (opts.time || 1000) * 0.45 && d >= 2) break; // next depth would not finish
    }
    // principal variation from the transposition table
    const pv = [toUci(bestMove)];
    c.makeMove(bestMove);
    let made = 1;
    for (let i = 0; i < 10; i++) {
      const e = tt.get(hash(c));
      if (!e || !e.best) break;
      const legal = c.legalMoves().find(m => m.from === e.best.from && m.to === e.best.to && (m.promo || '') === (e.best.promo || ''));
      if (!legal) break;
      pv.push(toUci(legal)); c.makeMove(legal); made++;
    }
    while (made--) c.unmakeMove();
    const mate = Math.abs(bestScore) > MATE - 500 ? Math.sign(bestScore) * Math.ceil((MATE - Math.abs(bestScore)) / 2) : 0;
    return { best: toUci(bestMove), score: bestScore, mate, depth: reached, nodes, pv };
  }

  const LEVELS = {
    1: { depth: 1, noise: 220 },
    2: { depth: 2, noise: 90 },
    3: { depth: 3, noise: 30 },
    4: { time: 900 },
    5: { time: 2500 }
  };

  const api = { search, evaluate, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.onmessage = e => {
      const { id, fen, history, level, time, depth, exclude } = e.data;
      const opts = level ? Object.assign({}, LEVELS[level]) : { time: time || 1000, depth };
      opts.history = history; if (exclude) opts.exclude = exclude;
      let res;
      try { res = search(fen, opts); } catch (err) { res = { best: null, error: String(err) }; }
      root.postMessage(Object.assign({ id }, res));
    };
  }
})(typeof self !== 'undefined' ? self : this);
