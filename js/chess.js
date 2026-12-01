/* Chess Academy – rules core.
   Full legal chess: castling, en passant, promotion, check, checkmate, stalemate,
   threefold repetition, 50-move rule and insufficient material. SAN in and out.
   Works in the page and in the engine worker (no DOM use). */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // Square index: 0 = a8 … 7 = h8 … 56 = a1 … 63 = h1 (same order as FEN)
  const sqName = i => FILES[i & 7] + (8 - (i >> 3));
  const sqIndex = s => (8 - Number(s[1])) * 8 + FILES.indexOf(s[0]);
  const fileOf = i => i & 7, rankOf = i => i >> 3; // rankOf: 0 = 8th rank
  const colorOf = p => (p === p.toUpperCase() ? 'w' : 'b');
  const other = c => (c === 'w' ? 'b' : 'w');

  // Precomputed attack tables
  const KNIGHT = [], KING = [], RAYS = [];
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]; // [df, dr]; 0-3 rook, 4-7 bishop
  for (let s = 0; s < 64; s++) {
    const f = fileOf(s), r = rankOf(s);
    KNIGHT[s] = []; KING[s] = []; RAYS[s] = [];
    for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) KNIGHT[s].push(nr * 8 + nf);
    }
    for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
      if (!df && !dr) continue;
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) KING[s].push(nr * 8 + nf);
    }
    for (const [df, dr] of DIRS) {
      const ray = []; let nf = f + df, nr = r + dr;
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) { ray.push(nr * 8 + nf); nf += df; nr += dr; }
      RAYS[s].push(ray);
    }
  }

  class Chess {
    constructor(fen) { this.load(fen || START_FEN); }

    load(fen) {
      const parts = fen.trim().split(/\s+/);
      if (parts.length < 2) throw new Error('Bad FEN');
      const b = new Array(64).fill('');
      let i = 0;
      for (const ch of parts[0]) {
        if (ch === '/') continue;
        if (/[1-8]/.test(ch)) i += Number(ch);
        else if (/[prnbqkPRNBQK]/.test(ch)) b[i++] = ch;
        else throw new Error('Bad FEN');
      }
      if (i !== 64) throw new Error('Bad FEN');
      this.board = b;
      this.turn = parts[1] === 'b' ? 'b' : 'w';
      this.castling = parts[2] && parts[2] !== '-' ? parts[2] : '';
      this.ep = parts[3] && parts[3] !== '-' ? sqIndex(parts[3]) : -1;
      this.half = Number(parts[4] || 0);
      this.full = Number(parts[5] || 1);
      this.stack = [];
      this.played = []; // move objects with san, for history
      this.startFen = this.fen();
      this.keys = [this.posKey()];
      return this;
    }

    clone() { const c = new Chess(this.startFen); for (const m of this.played) c.move(m.uci); return c; }

    fen() {
      let s = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.board[r * 8 + f];
          if (!p) empty++; else { if (empty) s += empty; empty = 0; s += p; }
        }
        if (empty) s += empty;
        if (r < 7) s += '/';
      }
      return `${s} ${this.turn} ${this.castling || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
    }

    posKey() { return this.fen().split(' ').slice(0, 4).join(' '); }
    get(sq) { return this.board[typeof sq === 'string' ? sqIndex(sq) : sq] || ''; }
    kingSquare(c) { return this.board.indexOf(c === 'w' ? 'K' : 'k'); }

    attacked(sq, by) {
      const b = this.board, f = fileOf(sq);
      if (by === 'w') {
        if (f > 0 && b[sq + 7] === 'P') return true;
        if (f < 7 && b[sq + 9] === 'P') return true;
      } else {
        if (f > 0 && b[sq - 9] === 'p') return true;
        if (f < 7 && b[sq - 7] === 'p') return true;
      }
      const N = by === 'w' ? 'N' : 'n', K = by === 'w' ? 'K' : 'k';
      for (const t of KNIGHT[sq]) if (b[t] === N) return true;
      for (const t of KING[sq]) if (b[t] === K) return true;
      const R = by === 'w' ? 'R' : 'r', B = by === 'w' ? 'B' : 'b', Q = by === 'w' ? 'Q' : 'q';
      for (let d = 0; d < 8; d++) {
        for (const t of RAYS[sq][d]) {
          const p = b[t];
          if (!p) continue;
          if (p === Q || (d < 4 ? p === R : p === B)) return true;
          break;
        }
      }
      return false;
    }

    inCheck(c) { const k = this.kingSquare(c || this.turn); return k >= 0 && this.attacked(k, other(c || this.turn)); }

    pseudoMoves(capturesOnly) {
      const out = [], b = this.board, c = this.turn, them = other(c);
      const add = (from, to, flags, promo) => out.push({ from, to, piece: b[from], captured: flags.includes('e') ? (c === 'w' ? 'p' : 'P') : b[to], flags, promo });
      for (let s = 0; s < 64; s++) {
        const p = b[s];
        if (!p || colorOf(p) !== c) continue;
        const t = p.toLowerCase();
        if (t === 'p') {
          const dir = c === 'w' ? -8 : 8, startRank = c === 'w' ? 6 : 1, lastRank = c === 'w' ? 0 : 7;
          const one = s + dir, f = fileOf(s);
          const pushPawn = (to, flags) => {
            if (rankOf(to) === lastRank) for (const pr of 'qrbn') add(s, to, flags + 'p', pr);
            else add(s, to, flags);
          };
          if (!capturesOnly || rankOf(one) === lastRank) {
            if (!b[one]) {
              pushPawn(one, 'n');
              if (!capturesOnly && rankOf(s) === startRank && !b[one + dir]) add(s, one + dir, 'b');
            }
          }
          for (const df of [-1, 1]) {
            if (f + df < 0 || f + df > 7) continue;
            const to = one + df;
            if (b[to] && colorOf(b[to]) === them) pushPawn(to, 'c');
            else if (to === this.ep) add(s, to, 'e');
          }
        } else if (t === 'n' || t === 'k') {
          for (const to of (t === 'n' ? KNIGHT : KING)[s]) {
            if (!b[to]) { if (!capturesOnly) add(s, to, 'n'); }
            else if (colorOf(b[to]) === them) add(s, to, 'c');
          }
          if (t === 'k' && !capturesOnly) {
            const home = c === 'w' ? 60 : 4;
            if (s === home && !this.attacked(s, them)) {
              const K = c === 'w' ? 'K' : 'k', Q = c === 'w' ? 'Q' : 'q', R = c === 'w' ? 'R' : 'r';
              if (this.castling.includes(K) && b[s + 3] === R && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, them) && !this.attacked(s + 2, them)) add(s, s + 2, 'k');
              if (this.castling.includes(Q) && b[s - 4] === R && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, them) && !this.attacked(s - 2, them)) add(s, s - 2, 'q');
            }
          }
        } else {
          const d0 = t === 'b' ? 4 : 0, d1 = t === 'r' ? 4 : 8;
          for (let d = d0; d < d1; d++) {
            for (const to of RAYS[s][d]) {
              if (!b[to]) { if (!capturesOnly) add(s, to, 'n'); continue; }
              if (colorOf(b[to]) === them) add(s, to, 'c');
              break;
            }
          }
        }
      }
      return out;
    }

    // Low-level make/unmake used by both the game and the engine
    makeMove(m) {
      const b = this.board, c = this.turn;
      this.stack.push({ m, castling: this.castling, ep: this.ep, half: this.half, full: this.full });
      b[m.to] = m.promo ? (c === 'w' ? m.promo.toUpperCase() : m.promo) : b[m.from];
      b[m.from] = '';
      if (m.flags.includes('e')) b[m.to + (c === 'w' ? 8 : -8)] = '';
      if (m.flags === 'k') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = ''; }
      if (m.flags === 'q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = ''; }
      // castling rights
      if (this.castling) {
        let cr = this.castling;
        if (m.piece === 'K') cr = cr.replace(/[KQ]/g, '');
        if (m.piece === 'k') cr = cr.replace(/[kq]/g, '');
        for (const [sq, flag] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) cr = cr.replace(flag, '');
        this.castling = cr;
      }
      this.ep = m.flags === 'b' ? (m.from + m.to) / 2 : -1;
      this.half = (m.piece.toLowerCase() === 'p' || m.captured) ? 0 : this.half + 1;
      if (c === 'b') this.full++;
      this.turn = other(c);
    }

    unmakeMove() {
      const u = this.stack.pop(); if (!u) return null;
      const m = u.m, b = this.board;
      this.turn = other(this.turn);
      const c = this.turn;
      b[m.from] = m.piece;
      b[m.to] = m.flags.includes('e') ? '' : (m.captured || '');
      if (m.flags.includes('e')) b[m.to + (c === 'w' ? 8 : -8)] = m.captured;
      if (m.flags === 'k') { b[m.to + 1] = b[m.to - 1]; b[m.to - 1] = ''; }
      if (m.flags === 'q') { b[m.to - 2] = b[m.to + 1]; b[m.to + 1] = ''; }
      this.castling = u.castling; this.ep = u.ep; this.half = u.half; this.full = u.full;
      return m;
    }

    legalMoves(opts) {
      const c = this.turn, out = [];
      for (const m of this.pseudoMoves(opts && opts.capturesOnly)) {
        this.makeMove(m);
        if (!this.inCheck(c)) out.push(m);
        this.unmakeMove();
      }
      return out;
    }

    // Public move list with SAN and square names
    moves(opts) {
      let list = this.legalMoves();
      if (opts && opts.square) { const s = sqIndex(opts.square); list = list.filter(m => m.from === s); }
      return list.map(m => this.decorate(m, list));
    }

    decorate(m, all) {
      all = all || this.legalMoves();
      return Object.assign({}, m, { fromSq: sqName(m.from), toSq: sqName(m.to), uci: sqName(m.from) + sqName(m.to) + (m.promo || ''), color: this.turn, san: this.san(m, all) });
    }

    san(m, all) {
      let s;
      const t = m.piece.toLowerCase();
      if (m.flags === 'k') s = 'O-O';
      else if (m.flags === 'q') s = 'O-O-O';
      else {
        const cap = !!m.captured;
        if (t === 'p') s = (cap ? FILES[fileOf(m.from)] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
        else {
          const rivals = all.filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from);
          let dis = '';
          if (rivals.length) {
            const sameFile = rivals.some(o => fileOf(o.from) === fileOf(m.from));
            const sameRank = rivals.some(o => rankOf(o.from) === rankOf(m.from));
            if (!sameFile) dis = FILES[fileOf(m.from)];
            else if (!sameRank) dis = String(8 - rankOf(m.from));
            else dis = sqName(m.from);
          }
          s = t.toUpperCase() + dis + (cap ? 'x' : '') + sqName(m.to);
        }
      }
      this.makeMove(m);
      if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
      this.unmakeMove();
      return s;
    }

    // Find a legal move from 'e2e4', 'e7e8q', SAN ('Nf3', 'O-O', 'exd5') or {from,to,promotion}
    find(input) {
      const all = this.legalMoves();
      if (typeof input === 'object') {
        const from = sqIndex(input.from), to = sqIndex(input.to), pr = (input.promotion || 'q').toLowerCase();
        const cand = all.filter(m => m.from === from && m.to === to);
        return cand.find(m => !m.promo || m.promo === pr) || null;
      }
      const str = String(input).trim();
      if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(str)) {
        const from = sqIndex(str.slice(0, 2)), to = sqIndex(str.slice(2, 4)), pr = str[4];
        return all.find(m => m.from === from && m.to === to && (m.promo || '') === (pr || (m.promo ? 'q' : ''))) || null;
      }
      const clean = x => x.replace(/[+#!?]/g, '').replace(/0/g, 'O');
      const want = clean(str);
      return all.find(m => clean(this.san(m, all)) === want) || null;
    }

    move(input) {
      const m = this.find(input);
      if (!m) return null;
      const d = this.decorate(m);
      this.makeMove(m);
      this.played.push(d);
      this.keys.push(this.posKey());
      return d;
    }

    undo() {
      if (!this.played.length) return null;
      this.unmakeMove();
      this.keys.pop();
      return this.played.pop();
    }

    history() { return this.played.slice(); }

    isCheckmate() { return this.inCheck() && this.legalMoves().length === 0; }
    isStalemate() { return !this.inCheck() && this.legalMoves().length === 0; }
    isThreefold() { const k = this.keys[this.keys.length - 1]; return this.keys.filter(x => x === k).length >= 3; }
    isFifty() { return this.half >= 100; }
    isInsufficient() {
      const pcs = []; const bishops = [];
      for (let s = 0; s < 64; s++) {
        const p = this.board[s]; if (!p || p.toLowerCase() === 'k') continue;
        pcs.push(p.toLowerCase());
        if (p.toLowerCase() === 'b') bishops.push((fileOf(s) + rankOf(s)) % 2);
      }
      if (!pcs.length) return true;
      if (pcs.length === 1 && (pcs[0] === 'n' || pcs[0] === 'b')) return true;
      if (pcs.every(p => p === 'b') && bishops.every(x => x === bishops[0])) return true;
      return false;
    }

    // { over, result: '1-0' | '0-1' | '1/2-1/2', reason }
    status() {
      const noMoves = this.legalMoves().length === 0;
      if (noMoves && this.inCheck()) return { over: true, result: this.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate', winner: other(this.turn) };
      if (noMoves) return { over: true, result: '1/2-1/2', reason: 'stalemate' };
      if (this.isInsufficient()) return { over: true, result: '1/2-1/2', reason: 'insufficient material' };
      if (this.isThreefold()) return { over: true, result: '1/2-1/2', reason: 'threefold repetition' };
      if (this.isFifty()) return { over: true, result: '1/2-1/2', reason: '50-move rule' };
      return { over: false };
    }

    pgn() {
      let out = '', n = Number(this.startFen.split(' ')[5] || 1), white = this.startFen.split(' ')[1] !== 'b';
      this.played.forEach((m, i) => {
        if (white) out += n + '. ';
        else if (i === 0) out += n + '... ';
        out += m.san + ' ';
        if (!white) n++;
        white = !white;
      });
      return out.trim();
    }
  }

  const api = { Chess, START_FEN, sqName, sqIndex, colorOf, other, KNIGHT, KING, RAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChessCore = api;
})(typeof self !== 'undefined' ? self : this);
