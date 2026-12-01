/* Chess Academy – app: screens, lessons, games and settings. */
(function () {
  'use strict';
  const { Chess, START_FEN, sqIndex } = window.ChessCore;
  const { OPENINGS, ENDGAMES } = window.Lessons;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const other = c => (c === 'w' ? 'b' : 'w');
  const colourName = c => (c === 'w' ? 'White' : 'Black');

  /* ================= storage ================= */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('ca.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ca.' + k, JSON.stringify(v)); } catch (e) { } }
  };
  const settings = Object.assign({ theme: 'walnut', sound: true, dots: true, coords: true, letters: false, animate: true, autoFlip: false, name: '', level: 2, cpuColour: 'w', hostColour: 'r' }, store.get('settings', {}));
  const progress = Object.assign({ lessons: {}, endgames: {} }, store.get('progress', {}));
  const saveSettings = () => store.set('settings', settings);
  const saveProgress = () => store.set('progress', progress);

  /* ================= sound (made live, no audio files) ================= */
  const Sound = {
    ctx: null,
    tone(freq, dur, type, vol, when, slideTo) {
      const c = this.ctx, t = c.currentTime + (when || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    },
    play(kind) {
      if (!settings.sound) return;
      try {
        if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC(); }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        if (kind === 'move') { this.tone(420, 0.07, 'triangle', 0.12, 0, 210); }
        else if (kind === 'capture') { this.tone(300, 0.06, 'square', 0.05, 0, 150); this.tone(220, 0.08, 'triangle', 0.1, 0.04, 120); }
        else if (kind === 'check') { this.tone(740, 0.09, 'triangle', 0.09); this.tone(988, 0.12, 'triangle', 0.07, 0.07); }
        else if (kind === 'good') { [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 'sine', 0.08, i * 0.08)); }
        else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.08, i * 0.1)); }
        else if (kind === 'bad') { this.tone(170, 0.16, 'sawtooth', 0.04, 0, 130); }
        else if (kind === 'notify') { this.tone(880, 0.1, 'sine', 0.07); this.tone(660, 0.14, 'sine', 0.06, 0.1); }
      } catch (e) { }
    },
    forMove(m, game) {
      if (game && game.inCheck()) this.play('check');
      else this.play(m.captured ? 'capture' : 'move');
    }
  };

  /* ================= engine (runs in a Web Worker) ================= */
  const Engine = {
    worker: null, seq: 0, pending: new Map(),
    ask(game, opts) {
      if (!this.worker) {
        this.worker = new Worker('js/engine.js');
        this.worker.onmessage = e => { const f = this.pending.get(e.data.id); if (f) { this.pending.delete(e.data.id); f(e.data); } };
      }
      const id = ++this.seq;
      // positions since the last capture or pawn move, so the engine can see repetitions
      const hist = [];
      const tmp = new Chess(game.startFen);
      for (const m of game.history()) { hist.push(tmp.fen()); tmp.move(m.uci); }
      return new Promise(res => { this.pending.set(id, res); this.worker.postMessage(Object.assign({ id, fen: game.fen(), history: hist.slice(-50) }, opts)); });
    },
    stop() { if (this.worker) { this.worker.terminate(); this.worker = null; } this.pending.clear(); }
  };
  const LEVELS = [
    { n: 1, name: 'Beginner', desc: 'Just learning the moves. Makes plenty of mistakes.' },
    { n: 2, name: 'Casual', desc: 'Knows the basics but misses tactics.' },
    { n: 3, name: 'Improver', desc: 'Spots simple tactics. A fair fight.' },
    { n: 4, name: 'Club player', desc: 'Thinks ahead. You’ll need a plan.' },
    { n: 5, name: 'Expert', desc: 'Takes its time and punishes errors.' }
  ];

  /* ================= board ================= */
  let current = null; // the active lesson, drill or game controller
  const board = new window.Board($('board'), {
    getDests: sq => (current && current.dests ? current.dests(sq) : []),
    canPick: (p, sq) => !!(current && current.canPick && current.canPick(p, sq)),
    onMove: (f, t, promo) => current && current.userMove && current.userMove(f, t, promo)
  });

  function legalDests(game, sq) { return game.moves({ square: sq }).map(m => m.toSq); }

  function syncBoard(game, opts) {
    board.setPosition(game.board, opts);
    const h = game.history(), last = h[h.length - 1];
    const ks = game.inCheck() ? window.ChessCore.sqName(game.kingSquare(game.turn)) : null;
    board.setMarks(last ? { from: last.fromSq, to: last.toSq } : null, ks);
    board.clearArrows();
  }

  function applySettings() {
    const b = $('board');
    b.className = 'board theme-' + settings.theme + (settings.animate ? ' animate' : '') + (settings.coords ? '' : ' no-coords') + (settings.letters ? ' letters' : '');
    document.querySelectorAll('.mini-board').forEach(m => { m.className = 'mini-board theme-' + settings.theme; });
    board.showDots = settings.dots;
    board.paintMarks();
  }

  /* ================= helpers ================= */
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }

  function modal(title, bodyHTML, buttons) {
    return new Promise(resolve => {
      $('modalTitle').textContent = title;
      $('modalBody').innerHTML = bodyHTML || '';
      const row = $('modalBtns'); row.innerHTML = '';
      (buttons || [{ label: 'OK', value: true, gold: true }]).forEach(b => {
        const el = document.createElement('button');
        el.className = 'btn' + (b.gold ? ' gold' : ''); el.textContent = b.label;
        el.onclick = () => { $('modal').hidden = true; resolve(b.value); };
        row.appendChild(el);
      });
      $('modal').hidden = false;
      modal.close = v => { if (!$('modal').hidden) { $('modal').hidden = true; resolve(v); } };
    });
  }

  function miniBoard(fen, orientation) {
    const g = new Chess(fen);
    let h = '';
    for (let c = 0; c < 64; c++) {
      const i = orientation === 'b' ? 63 - c : c, p = g.board[i];
      h += `<i class="${((i & 7) + (i >> 3)) % 2 ? 'd' : 'l'}">${p ? window.Pieces.pieceSVG(p) : ''}</i>`;
    }
    return `<span class="mini-board theme-${settings.theme}" aria-hidden="true">${h}</span>`;
  }

  function lessonEndFen(l) {
    const g = new Chess(l.fen);
    if (l.moves) for (const [san] of l.moves) g.move(san);
    return g.fen();
  }

  function capturedHTML(game, colour) {
    // pieces of the opposite colour that `colour` has captured
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, vals = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
    for (const p of game.board) if (p && p.toLowerCase() !== 'k') count[p === p.toUpperCase() ? 'w' : 'b'][p.toLowerCase()]++;
    const opp = other(colour);
    let html = '', mat = { w: 0, b: 0 };
    for (const t of 'qrbnp') { mat.w += count.w[t] * vals[t]; mat.b += count.b[t] * vals[t]; }
    for (const t of 'pnbrq') {
      const missing = Math.max(0, start[t] - count[opp][t]);
      for (let i = 0; i < missing; i++) html += window.Pieces.pieceSVG(opp === 'w' ? t.toUpperCase() : t);
    }
    const adv = mat[colour] - mat[opp];
    return `<span class="captured">${html}</span>${adv > 0 ? `<span class="adv">+${adv}</span>` : ''}`;
  }

  function renderBars(top, bottom) {
    const bar = (info) => info ? `<span class="avatar ${info.colour}">${esc((info.name || '?')[0].toUpperCase())}</span><span class="pname">${esc(info.name)}</span>${info.game ? capturedHTML(info.game, info.colour) : ''}${info.thinking ? '<span class="thinking">thinking…</span>' : info.turn ? '<span class="turn-dot" title="To move"></span>' : ''}` : '';
    $('pbarTop').innerHTML = bar(top);
    $('pbarBottom').innerHTML = bar(bottom);
  }

  function movesListHTML(game, curPly) {
    const h = game.history();
    if (!h.length) return '<div class="moves"><span class="empty">No moves yet.</span></div>';
    let n = Number(game.startFen.split(' ')[5] || 1), out = '';
    const blackFirst = game.startFen.split(' ')[1] === 'b';
    let i = 0;
    if (blackFirst) { out += `<span class="n">${n}.</span><span></span>`; }
    for (; i < h.length; i++) {
      const isWhite = h[i].color === 'w';
      if (isWhite) out += `<span class="n">${n}.</span>`;
      out += `<button data-ply="${i + 1}" class="${curPly === i + 1 ? 'cur' : ''}">${esc(h[i].san)}</button>`;
      if (!isWhite) n++;
    }
    return `<div class="moves" id="movesList">${out}</div>`;
  }
  function scrollMoves() { const m = $('movesList'); if (!m) return; const c = m.querySelector('.cur'); if (!c) { m.scrollTop = m.scrollHeight; return; } const top = c.offsetTop - m.offsetTop; if (top < m.scrollTop || top > m.scrollTop + m.clientHeight - c.offsetHeight) m.scrollTop = top - m.clientHeight / 2; }

  function coachIcon() { return `<span class="coach-icon">${window.Pieces.pieceSVG('N')}</span>`; }
  function plyLabel(game, m) {
    // "1. e4" or "1... e5" for move m just played (m is in game.history())
    const h = game.history(), idx = h.indexOf(m);
    const startFull = Number(game.startFen.split(' ')[5] || 1), blackFirst = game.startFen.split(' ')[1] === 'b';
    const plyFromStart = idx + (blackFirst ? 1 : 0);
    const num = startFull + Math.floor(plyFromStart / 2);
    return m.color === 'w' ? `${num}. ${m.san}` : `${num}… ${m.san}`;
  }

  /* ================= LESSON (openings + guided endgames) ================= */
  function LessonMode(lesson, kind) {
    const L = { kind, lesson, mode: 'learn', title: lesson.name };
    const total = lesson.moves.length;
    let timer = null;

    L.start = mode => {
      clearTimeout(timer);
      L.mode = mode || L.mode;
      L.game = new Chess(lesson.fen);
      L.ply = 0; L.mistakes = 0; L.wrong = 0; L.hinted = false; L.done = false; L.note = null; L.feedback = null;
      board.setOrientation(lesson.side);
      syncBoard(L.game, { animate: false });
      renderBars(null, null);
      L.step();
    };
    L.destroy = () => clearTimeout(timer);
    L.userTurn = () => !L.done && L.mode !== 'watch' && L.game.turn === lesson.side;
    L.canPick = p => L.userTurn() && (p === p.toUpperCase() ? 'w' : 'b') === lesson.side;
    L.dests = sq => legalDests(L.game, sq);

    L.step = () => {
      if (L.ply >= total) { L.finish(); return; }
      if (L.mode !== 'watch' && L.game.turn !== lesson.side) timer = setTimeout(() => L.playNext(), L.ply === 0 ? 700 : 750);
      L.render();
    };

    L.playNext = (silent) => {
      const [san, why] = lesson.moves[L.ply];
      const m = L.game.move(san);
      L.ply++; L.note = { m, why };
      if (!silent) Sound.forMove(m, L.game);
      syncBoard(L.game);
      L.step();
    };

    L.userMove = (from, to, promo) => {
      if (!L.userTurn()) return;
      const want = L.game.find(lesson.moves[L.ply][0]);
      const got = L.game.find({ from, to, promotion: promo });
      if (!got) { syncBoard(L.game); return; }
      if (want && got.from === want.from && got.to === want.to && (got.promo || '') === (want.promo || '')) {
        L.wrong = 0; L.feedback = null;
        L.playNext();
      } else {
        L.wrong++;
        if (L.mode === 'practice') L.mistakes++;
        const san = L.game.decorate(got).san;
        L.feedback = L.mode === 'learn'
          ? `${san} isn’t the move in this line. Follow the green arrow.`
          : (L.wrong >= 2 ? `${san} isn’t the main line. Here’s a clue – follow the arrow.` : `${san} is legal, but it isn’t the main line. Try again.`);
        Sound.play('bad'); board.shake();
        syncBoard(L.game);
        L.render();
      }
    };

    L.finish = () => {
      L.done = true;
      const rec = (kind === 'opening' ? progress.lessons : progress.endgames)[lesson.id] || {};
      if (L.mode === 'learn' || L.mode === 'watch') rec.learned = true;
      if (L.mode === 'practice') { rec.learned = true; rec.practised = true; if (L.mistakes === 0 && !L.hinted) rec.mastered = true; }
      (kind === 'opening' ? progress.lessons : progress.endgames)[lesson.id] = rec;
      saveProgress();
      if (L.mode !== 'watch') { Sound.play('good'); board.flash(L.mode === 'practice' && L.mistakes === 0 && !L.hinted ? 'Perfect!' : 'Well done!'); }
      L.render();
    };

    L.back = () => { if (L.ply > 0) { L.game.undo(); L.ply--; L.done = false; const h = L.game.history(); L.note = h.length ? { m: h[h.length - 1], why: lesson.moves[L.ply - 1][1] } : null; syncBoard(L.game); L.render(); } };
    L.forward = () => { if (L.ply < total) L.playNext(); };

    L.hint = () => { if (!L.userTurn()) return; L.hinted = true; L.wrong = Math.max(L.wrong, 2); L.render(); };

    L.render = () => {
      const g = L.game, yourTurn = L.userTurn();
      const nextMove = L.ply < total ? lesson.moves[L.ply] : null;
      // arrows
      board.clearArrows();
      if (yourTurn && nextMove && (L.mode === 'learn' || L.wrong >= 2)) { const w = g.find(nextMove[0]); if (w) board.arrow(window.ChessCore.sqName(w.from), window.ChessCore.sqName(w.to)); }

      let coach = '';
      if (L.note) {
        coach += `<p><span class="mv">${esc(plyLabel(g, L.note.m))}</span> ${L.note.m.color === lesson.side && L.mode !== 'watch' ? '<span class="ok">✓</span> ' : ''}${esc(L.note.why)}</p>`;
      } else {
        coach += `<p>${esc(lesson.summary)}</p>`;
      }
      if (L.feedback) coach += `<p class="err">${esc(L.feedback)}</p>`;
      if (!L.done && L.mode !== 'watch') {
        if (yourTurn && L.mode === 'learn' && nextMove) {
          const san = g.decorate(g.find(nextMove[0])).san;
          coach += `<p><span class="prompt">Your move: play <span class="mv">${esc(san)}</span>.</span> ${esc(nextMove[1])}</p>`;
        } else if (yourTurn) coach += `<p class="prompt">Your move – find the main-line move${L.ply === 0 ? ' for ' + colourName(lesson.side) : ''}.</p>`;
        else coach += `<p class="muted">${colourName(g.turn)} is thinking…</p>`;
      }
      if (L.mode === 'watch' && L.ply < total) coach += `<p class="muted">Press ▶ to see the next move.</p>`;

      const rec = (kind === 'opening' ? progress.lessons : progress.endgames)[lesson.id] || {};
      const tags = `<div class="tags">${lesson.eco ? `<span class="tag">${esc(lesson.eco)}</span>` : ''}<span class="tag ${lesson.side}">You play ${colourName(lesson.side)}</span><span class="tag">${esc(lesson.level)}</span>${rec.mastered ? '<span class="badge star">★ Mastered</span>' : rec.learned ? '<span class="badge done">✓ Learned</span>' : ''}</div>`;

      let doneCard = '';
      if (L.done) {
        const list = kind === 'opening' ? OPENINGS : ENDGAMES, idx = list.indexOf(lesson), nxt = list[idx + 1];
        const perfect = L.mode === 'practice' && L.mistakes === 0 && !L.hinted;
        const msg = L.mode === 'practice'
          ? (perfect ? 'No mistakes – you’ve mastered this line! ★' : `Finished with ${L.mistakes} mistake${L.mistakes === 1 ? '' : 's'}${L.hinted ? ' and a hint' : ''}. Try again for a perfect run.`)
          : 'You’ve played through the whole line. Now try it from memory.';
        doneCard = `<div class="card done-card c-done"><h3>${perfect ? 'Mastered!' : 'Line complete'}</h3><p class="sum">${esc(msg)}</p>${lesson.plan ? `<p><b>What next?</b> ${esc(lesson.plan)}</p>` : ''}
          <div class="btn-row">${L.mode !== 'practice' || !perfect ? `<button class="btn gold" data-do="practice">${L.mode === 'practice' ? 'Try again' : 'Practise from memory'}</button>` : ''}
          ${kind === 'opening' ? '<button class="btn" data-do="playon">Play on v computer</button>' : ''}
          ${nxt ? `<a class="btn" href="#/${kind === 'opening' ? 'lesson' : 'endgame'}/${nxt.id}">Next: ${esc(nxt.name)}</a>` : ''}</div></div>`;
      }

      $('side').innerHTML = `
        <div class="card c-info"><h3>${esc(lesson.name)}</h3>${tags}</div>
        <div class="seg c-mode" role="tablist" aria-label="Lesson mode">
          <button data-mode="learn" aria-pressed="${L.mode === 'learn'}">Learn</button><button data-mode="practice" aria-pressed="${L.mode === 'practice'}">Practise</button><button data-mode="watch" aria-pressed="${L.mode === 'watch'}">Watch</button>
        </div>
        ${doneCard}
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text">${coach}</div></div>
          <div class="progress"><span style="width:${Math.round(L.ply / total * 100)}%"></span></div><div class="muted small">Move ${L.ply} of ${total}${L.mode === 'practice' ? ` · Mistakes: ${L.mistakes}` : ''}</div></div>
        ${L.mode === 'watch'
          ? `<div class="nav-row c-tools"><button class="btn" data-do="first" aria-label="Start">«</button><button class="btn" data-do="back" aria-label="Back">◀</button><button class="btn gold" data-do="fwd" aria-label="Forward">▶</button></div>`
          : `<div class="tools c-tools">${L.mode === 'practice' ? '<button class="btn" data-do="hint">💡 Hint</button>' : ''}<button class="btn" data-do="restart">↺ Restart</button><button class="btn" data-do="flip">⇅ Flip</button></div>`}
        <div class="card c-moves">${movesListHTML(g, L.ply)}</div>`;
      scrollMoves();
    };

    L.onAction = a => {
      if (a === 'restart') L.start();
      else if (a === 'practice') L.start('practice');
      else if (a === 'hint') L.hint();
      else if (a === 'flip') board.setOrientation(other(board.orientation));
      else if (a === 'back') L.back();
      else if (a === 'fwd') L.forward();
      else if (a === 'first') L.start('watch');
      else if (a === 'playon') {
        startGame({ type: 'computer', userColour: lesson.side, level: settings.level, fen: L.game.startFen, moves: L.game.history().map(m => m.uci), from: location.hash });
      }
    };
    L.onMode = m => L.start(m);
    L.onPly = p => { if (L.mode === 'watch') { while (L.ply > p) L.back(); while (L.ply < p) L.playNext(true); } };
    L.keys = k => { if (L.mode === 'watch') { if (k === 'ArrowRight') L.forward(); if (k === 'ArrowLeft') L.back(); } };
    L.backRoute = kind === 'opening' ? '#/openings' : '#/endgames';
    return L;
  }

  /* ================= DRILL (play an endgame against the computer) ================= */
  function DrillMode(lesson) {
    const D = { lesson, title: lesson.name, backRoute: '#/endgames' };
    const side = lesson.side;
    let token = 0;
    const GOALS = {
      mate: 'Checkmate the black king.',
      capture: 'Catch the pawn before it becomes a queen.',
      promote: 'Promote your pawn to a queen.',
      hold: `Stop the pawn from queening for ${lesson.holdMoves || 25} moves.`
    };

    D.start = () => {
      token++;
      D.game = new Chess(lesson.fen);
      D.result = null; D.thinking = false; D.tips = 1; D.userMoves = 0; D.engineMoves = 0; D.msg = null;
      board.setOrientation(side);
      syncBoard(D.game, { animate: false });
      if (D.game.turn !== side) D.reply(); else D.render();
    };
    D.destroy = () => { token++; Engine.stop(); };
    D.canPick = p => !D.result && !D.thinking && D.game.turn === side && (p === p.toUpperCase() ? 'w' : 'b') === side;
    D.dests = sq => legalDests(D.game, sq);

    D.userMove = (from, to, promo) => {
      const m = D.game.move({ from, to, promotion: promo });
      if (!m) { syncBoard(D.game); return; }
      D.userMoves++; D.msg = null;
      Sound.forMove(m, D.game); syncBoard(D.game);
      if (!D.check()) D.reply(); else D.render();
    };

    D.reply = () => {
      const my = ++token; D.thinking = true; D.render();
      const t0 = Date.now();
      Engine.ask(D.game, { time: 700 }).then(r => {
        if (my !== token || !r.best) return;
        setTimeout(() => {
          if (my !== token) return;
          const m = D.game.move(r.best); D.engineMoves++;
          D.thinking = false; Sound.forMove(m, D.game); syncBoard(D.game);
          D.check(); D.render();
        }, Math.max(0, 450 - (Date.now() - t0)));
      });
    };

    D.check = () => {
      const g = D.game, st = g.status(), h = g.history();
      const promotedBy = c => h.some(m => m.promo && m.color === c);
      const pawns = c => g.board.filter(p => p === (c === 'w' ? 'P' : 'p')).length;
      let win = false, fail = null;
      if (lesson.goal === 'mate') {
        if (st.reason === 'checkmate' && st.winner === side) win = true;
        else if (st.over) fail = st.reason === 'stalemate' ? 'Stalemate! The king has no moves but isn’t in check, so it’s a draw.' : `Draw by ${st.reason}.`;
        else if (lesson.maxMoves && D.userMoves >= lesson.maxMoves) fail = 'That wasn’t checkmate. Try again!';
      } else if (lesson.goal === 'promote') {
        if (promotedBy(side)) win = true;
        else if (st.over) fail = `Draw by ${st.reason}. Keep your king in front of the pawn.`;
        else if (!pawns(side)) fail = 'Your pawn was captured. Try again!';
      } else if (lesson.goal === 'capture') {
        if (promotedBy(other(side))) fail = 'The pawn became a queen. Head straight for the square!';
        else if (!pawns(other(side))) win = true;
      } else if (lesson.goal === 'hold') {
        if (promotedBy(other(side))) fail = 'The pawn queened. Remember to keep the opposition.';
        else if (st.over || !pawns(other(side)) || D.engineMoves >= (lesson.holdMoves || 25)) win = true;
      }
      if (win) {
        D.result = 'win';
        progress.endgames[lesson.id] = Object.assign(progress.endgames[lesson.id] || {}, { learned: true, mastered: true });
        saveProgress(); Sound.play('win'); board.flash(lesson.goal === 'mate' ? 'Checkmate!' : 'Success!');
      } else if (fail) { D.result = 'fail'; D.msg = fail; Sound.play('bad'); }
      return !!(win || fail);
    };

    D.hint = () => {
      if (D.result || D.thinking || D.game.turn !== side) return;
      const my = token;
      D.msg = 'Thinking about a good move…'; D.render();
      Engine.ask(D.game, { time: 1200 }).then(r => {
        if (my !== token || !r.best) return;
        D.msg = 'Try the move shown by the arrow.'; D.render();
        board.arrow(r.best.slice(0, 2), r.best.slice(2, 4));
      });
    };

    D.undo = () => {
      if (D.thinking) { token++; Engine.stop(); D.thinking = false; }
      const g = D.game;
      if (!g.history().length) return;
      g.undo();
      while (g.history().length && g.turn !== side) g.undo();
      if (g.turn !== side) { D.start(); return; }
      D.result = null; D.msg = null; D.userMoves = Math.max(0, D.userMoves - 1);
      syncBoard(g); D.render();
    };

    D.render = () => {
      const g = D.game;
      const rec = progress.endgames[lesson.id] || {};
      const tips = lesson.tips.slice(0, D.tips).map(t => `<li>${esc(t)}</li>`).join('');
      let status;
      if (D.result === 'win') status = `<p class="ok">You did it! ${lesson.goal === 'mate' ? 'Checkmate.' : lesson.goal === 'hold' ? 'You held the draw.' : 'Goal complete.'}</p>`;
      else if (D.result === 'fail') status = `<p class="err">${esc(D.msg)}</p>`;
      else status = `<p class="prompt">${D.thinking ? 'The computer is thinking…' : 'Your move.'}</p>${D.msg ? `<p class="muted">${esc(D.msg)}</p>` : ''}`;
      const list = ENDGAMES, nxt = list[list.indexOf(lesson) + 1];
      renderBars({ name: 'Computer', colour: other(side), thinking: D.thinking }, { name: 'You', colour: side, turn: !D.result && g.turn === side && !D.thinking });
      $('side').innerHTML = `
        <div class="card c-info"><h3>${esc(lesson.name)}</h3><div class="tags"><span class="tag ${side}">You play ${colourName(side)}</span><span class="tag">${esc(lesson.level)}</span>${rec.mastered ? '<span class="badge done">✓ Done</span>' : ''}</div>
          <p class="sum" style="margin-top:8px">${esc(lesson.summary)}</p></div>
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text"><p><b>Goal:</b> ${esc(GOALS[lesson.goal])}${lesson.maxMoves ? ' (in one move)' : ''}</p>${status}</div></div></div>
        ${D.result ? `<div class="card c-done ${D.result === 'win' ? 'done-card' : ''}"><div class="btn-row" style="margin-top:0"><button class="btn gold" data-do="restart">${D.result === 'win' ? 'Play it again' : 'Try again'}</button>${D.result === 'fail' ? '<button class="btn" data-do="undo">↶ Take back</button>' : ''}${nxt ? `<a class="btn" href="#/endgame/${nxt.id}">Next: ${esc(nxt.name)}</a>` : ''}</div></div>` : ''}
        <div class="tools c-tools"><button class="btn" data-do="hint">💡 Hint</button><button class="btn" data-do="undo">↶ Undo</button><button class="btn" data-do="restart">↺ Restart</button></div>
        <div class="card c-tips"><b>Coach’s tips</b><ol class="tips">${tips}</ol>${D.tips < lesson.tips.length ? '<button class="btn small" data-do="tip">Another tip</button>' : ''}</div>
        <div class="card c-moves">${movesListHTML(g, g.history().length)}</div>`;
      scrollMoves();
    };

    D.onAction = a => {
      if (a === 'restart') D.start();
      else if (a === 'hint') D.hint();
      else if (a === 'undo') D.undo();
      else if (a === 'tip') { D.tips++; D.render(); }
    };
    return D;
  }

  /* ================= GAME (computer, pass-and-play, two phones) ================= */
  function GameMode(cfg) {
    const G = { cfg, title: cfg.type === 'computer' ? 'Play the computer' : cfg.type === 'local' ? 'Pass and play' : 'Two phones', backRoute: cfg.from || (cfg.type === 'computer' ? '#/computer' : '#/friend') };
    let token = 0;
    G.view = null; // ply being reviewed, or null when live

    G.start = () => {
      token++;
      G.game = new Chess(cfg.fen || START_FEN);
      for (const u of cfg.moves || []) G.game.move(u);
      G.over = null; G.thinking = false; G.view = null;
      G.my = cfg.userColour;
      board.setOrientation(cfg.type === 'local' ? (settings.autoFlip ? G.game.turn : 'w') : G.my);
      syncBoard(G.game, { animate: false });
      G.render();
      if (cfg.type === 'computer' && G.game.turn !== G.my) G.reply();
    };
    G.destroy = () => { token++; Engine.stop(); };

    G.live = () => G.view === null;
    G.canPick = p => {
      if (G.over || !G.live() || G.thinking) return false;
      const c = p === p.toUpperCase() ? 'w' : 'b';
      if (c !== G.game.turn) return false;
      if (cfg.type === 'local') return true;
      if (cfg.type === 'online') return c === G.my && Online.connected;
      return c === G.my;
    };
    G.dests = sq => legalDests(G.game, sq);

    G.userMove = (from, to, promo) => {
      const m = G.game.move({ from, to, promotion: promo });
      if (!m) { syncBoard(G.game); return; }
      G.afterMove(m);
      if (cfg.type === 'online') Online.send({ t: 'move', uci: m.uci, n: G.game.history().length - 1 });
      if (!G.over && cfg.type === 'computer') G.reply();
      if (!G.over && cfg.type === 'local' && settings.autoFlip) setTimeout(() => { if (G.live()) board.setOrientation(G.game.turn); }, 450);
    };

    G.remoteMove = (uci, n) => {
      if (n !== G.game.history().length) { Online.send({ t: 'need-sync' }); return; }
      const m = G.game.move(uci);
      if (!m) { Online.send({ t: 'need-sync' }); return; }
      if (!G.live()) G.view = null;
      G.afterMove(m);
    };

    G.afterMove = m => {
      Sound.forMove(m, G.game);
      if (G.live()) syncBoard(G.game);
      const st = G.game.status();
      if (st.over) G.finish(st); else G.render();
    };

    G.reply = () => {
      const my = ++token; G.thinking = true; G.render();
      const t0 = Date.now();
      Engine.ask(G.game, { level: cfg.level }).then(r => {
        if (my !== token || !r.best) return;
        setTimeout(() => {
          if (my !== token) return;
          G.thinking = false;
          const m = G.game.move(r.best);
          if (!G.live()) G.view = null;
          G.afterMove(m);
        }, Math.max(0, 500 - (Date.now() - t0)));
      });
    };

    G.finish = (st, extra) => {
      G.over = Object.assign({}, st, extra);
      G.thinking = false;
      const o = G.over;
      let title, body;
      if (o.reason === 'checkmate') title = `Checkmate – ${colourName(o.winner)} wins`;
      else if (o.reason === 'resigned') title = `${colourName(o.loser)} resigned`;
      else if (o.reason === 'agreed') title = 'Draw agreed';
      else title = 'Draw';
      if (o.reason === 'stalemate') body = 'Stalemate: the side to move has no legal moves but isn’t in check.';
      else if (['insufficient material', 'threefold repetition', '50-move rule'].includes(o.reason)) body = `Draw by ${o.reason}.`;
      else body = '';
      const youWon = cfg.type !== 'local' && o.winner === G.my;
      const youLost = cfg.type !== 'local' && o.winner && o.winner !== G.my;
      if (youWon) { body = (body ? body + ' ' : '') + 'Well played!'; Sound.play('win'); board.flash('You win!'); }
      else if (youLost) { Sound.play('bad'); }
      else Sound.play('good');
      G.render();
      setTimeout(() => {
        if (current !== G || !G.over) return;
        const btns = [{ label: 'Review game', value: 'review' }];
        if (cfg.type === 'online') btns.push({ label: 'Rematch', value: 'rematch', gold: true });
        else btns.push({ label: 'New game', value: 'new', gold: true });
        modal(title, body ? `<p>${esc(body)}</p>` : '', btns).then(v => G.onAction(v));
      }, 900);
    };

    G.undo = () => {
      if (cfg.type === 'online') { G.requestTakeback(); return; }
      if (G.thinking) { token++; Engine.stop(); G.thinking = false; }
      const g = G.game;
      if (!g.history().length) return;
      g.undo();
      if (cfg.type === 'computer') while (g.history().length && g.turn !== G.my) g.undo();
      G.over = null; G.view = null;
      syncBoard(g);
      if (cfg.type === 'local' && settings.autoFlip) board.setOrientation(g.turn);
      G.render();
      if (cfg.type === 'computer' && g.turn !== G.my) G.reply();
    };

    G.requestTakeback = () => {
      const h = G.game.history();
      if (G.over || !h.length) return;
      if (!h.some(m => m.color === G.my)) { toast('You haven’t made a move yet.'); return; }
      Online.send({ t: 'undo-req', n: h.length });
      toast('Takeback request sent…');
    };
    G.applyTakeback = (requester, n) => {
      const g = G.game;
      if (g.history().length !== n) return;
      const last = g.history()[n - 1];
      g.undo();
      if (last.color !== requester && g.history().length) g.undo();
      G.view = null; syncBoard(g); G.render();
    };

    G.hint = () => {
      if (G.over || G.thinking || G.game.turn !== G.my || !G.live()) return;
      const my = token;
      toast('Looking for a good move…', 1500);
      Engine.ask(G.game, { time: 1000 }).then(r => { if (my === token && r.best && G.live()) board.arrow(r.best.slice(0, 2), r.best.slice(2, 4)); });
    };

    G.resign = async () => {
      if (G.over) return;
      const loser = cfg.type === 'local' ? G.game.turn : G.my;
      const ok = await modal('Resign?', `<p>${cfg.type === 'local' ? colourName(loser) + ' will' : 'You will'} lose this game.</p>`, [{ label: 'Keep playing', value: false }, { label: 'Resign', value: true, gold: true }]);
      if (!ok) return;
      token++; Engine.stop();
      if (cfg.type === 'online') Online.send({ t: 'resign' });
      G.finish({ over: true, result: loser === 'w' ? '0-1' : '1-0' }, { reason: 'resigned', loser, winner: other(loser) });
    };

    G.setView = p => {
      const n = G.game.history().length;
      if (p === null || p >= n) { G.view = null; syncBoard(G.game); G.render(); return; }
      G.view = Math.max(0, p);
      const tmp = new Chess(G.game.startFen);
      G.game.history().slice(0, G.view).forEach(m => tmp.move(m.uci));
      syncBoard(tmp);
      G.render();
    };

    G.render = () => {
      const g = G.game, n = g.history().length;
      const youName = settings.name || 'You';
      let top, bottom;
      if (cfg.type === 'computer') {
        const lv = LEVELS[cfg.level - 1];
        top = { name: `Computer · ${lv.name}`, colour: other(G.my), game: g, thinking: G.thinking, turn: !G.over && g.turn !== G.my };
        bottom = { name: youName, colour: G.my, game: g, turn: !G.over && g.turn === G.my && !G.thinking };
      } else if (cfg.type === 'online') {
        top = { name: Online.oppName || 'Opponent', colour: other(G.my), game: g, turn: !G.over && g.turn !== G.my };
        bottom = { name: youName, colour: G.my, game: g, turn: !G.over && g.turn === G.my };
      } else {
        const o = board.orientation;
        top = { name: colourName(other(o)), colour: other(o), game: g, turn: !G.over && g.turn !== o };
        bottom = { name: colourName(o), colour: o, game: g, turn: !G.over && g.turn === o };
      }
      renderBars(top, bottom);

      let status;
      if (G.over) {
        const o = G.over;
        status = o.reason === 'checkmate' ? `Checkmate – ${colourName(o.winner)} wins.` : o.reason === 'resigned' ? `${colourName(o.loser)} resigned – ${colourName(o.winner)} wins.` : o.reason === 'agreed' ? 'Draw agreed.' : `Draw by ${o.reason}.`;
      } else if (cfg.type === 'computer') status = G.thinking ? 'The computer is thinking…' : `Your move (${colourName(G.my)}).`;
      else if (cfg.type === 'online') status = !Online.connected ? 'Reconnecting to your opponent…' : g.turn === G.my ? `Your move (${colourName(G.my)}).` : `Waiting for ${esc(Online.oppName || 'your opponent')}…`;
      else status = `${colourName(g.turn)} to move.`;
      if (!G.over && g.inCheck()) status += ' Check!';

      const conn = cfg.type === 'online' ? `<span class="conn ${Online.connected ? '' : 'off'}">${Online.connected ? '● Connected' : '● Reconnecting'}</span> <span class="muted small">Code ${esc(Online.code)}</span>` : '';
      const tools = [];
      if (cfg.type === 'computer') tools.push('<button class="btn" data-do="undo">↶ Undo</button>', '<button class="btn" data-do="hint">💡 Hint</button>');
      if (cfg.type === 'local') tools.push('<button class="btn" data-do="undo">↶ Undo</button>');
      if (cfg.type === 'online') tools.push('<button class="btn" data-do="undo">↶ Takeback</button>', '<button class="btn" data-do="draw">½ Offer draw</button>');
      tools.push('<button class="btn" data-do="flip">⇅ Flip</button>');
      if (!G.over) tools.push('<button class="btn" data-do="resign">⚑ Resign</button>');
      else tools.push(cfg.type === 'online' ? '<button class="btn gold" data-do="rematch">Rematch</button>' : '<button class="btn gold" data-do="new">New game</button>');

      $('side').innerHTML = `
        <div class="card c-coach"><div class="status">${status}</div>${conn ? `<div style="margin-top:8px">${conn}</div>` : ''}
          ${!G.live() ? `<p class="muted small" style="margin:8px 0 0">Reviewing move ${G.view} of ${n}. <button class="link" data-do="live">Back to the game</button></p>` : ''}</div>
        <div class="tools c-tools">${tools.join('')}</div>
        <div class="card c-moves">${movesListHTML(g, G.live() ? n : G.view)}
          <div class="nav-row" style="margin-top:10px"><button class="btn small" data-do="v-first" aria-label="First move">«</button><button class="btn small" data-do="v-back" aria-label="Previous move">◀</button><button class="btn small" data-do="v-fwd" aria-label="Next move">▶</button><button class="btn small" data-do="live" aria-label="Latest move">»</button></div></div>`;
      scrollMoves();
    };

    G.onPly = p => G.setView(p);
    G.keys = k => { const n = G.game.history().length, v = G.live() ? n : G.view; if (k === 'ArrowLeft') G.setView(v - 1); if (k === 'ArrowRight') G.setView(v + 1); };
    G.onAction = a => {
      const n = G.game.history().length, v = G.live() ? n : G.view;
      if (a === 'undo') G.undo();
      else if (a === 'hint') G.hint();
      else if (a === 'flip') board.setOrientation(other(board.orientation));
      else if (a === 'resign') G.resign();
      else if (a === 'draw') { if (!G.over) { Online.send({ t: 'draw-offer' }); toast('Draw offer sent.'); } }
      else if (a === 'rematch') Online.requestRematch();
      else if (a === 'new') {
        if (cfg.type === 'computer' && settings.cpuColour === 'r' && !cfg.from) cfg.userColour = Math.random() < 0.5 ? 'w' : 'b';
        cfg.moves = []; G.start();
      }
      else if (a === 'live') G.setView(null);
      else if (a === 'v-first') G.setView(0);
      else if (a === 'v-back') G.setView(v - 1);
      else if (a === 'v-fwd') G.setView(v + 1);
    };
    return G;
  }

  /* ================= ONLINE (host / join with a code) ================= */
  const Online = {
    link: null, code: '', host: false, connected: false, oppName: '', hostColour: 'w', game: null, rematchAsked: false,

    async hostGame() {
      if (!window.Net.available) { $('netNote').textContent = 'This browser can’t do two-phone games.'; return; }
      this.reset();
      settings.name = $('nameIn').value.trim().slice(0, 16); saveSettings();
      $('hostBtn').disabled = true; $('netNote').textContent = 'Setting up a game…';
      let link = null, code = '';
      for (let k = 0; k < 3 && !link; k++) {
        code = window.Net.genCode();
        try { link = await window.Net.connect(code, true); }
        catch (e) { if (e.message !== 'code-taken') break; }
      }
      $('hostBtn').disabled = false;
      if (!link) { $('netNote').textContent = 'Couldn’t set up a game just now. Check your internet connection and try again.'; return; }
      $('netNote').textContent = '';
      this.attach(link, code, true);
      showFriendPanel('lobby');
      $('lobbyTitle').textContent = 'Your game';
      $('lobbyCode').textContent = code;
      $('lobbyNote').textContent = 'On the other phone, open Chess Academy, tap Play a friend → Join a game and type this code.';
    },

    async joinGame() {
      const code = $('codeIn').value.toUpperCase().replace(/[^A-Z]/g, '');
      if (code.length !== 4) { $('joinNote').textContent = 'The code is 4 letters.'; return; }
      this.reset();
      settings.name = $('nameIn').value.trim().slice(0, 16); saveSettings();
      $('joinGo').disabled = true; $('joinNote').textContent = 'Connecting…';
      let link = null;
      try { link = await window.Net.connect(code, false); } catch (e) { link = null; }
      $('joinGo').disabled = false;
      if (!link) { $('joinNote').textContent = 'Couldn’t connect. Check the code and your internet connection.'; return; }
      $('joinNote').textContent = '';
      this.attach(link, code, false);
      showFriendPanel('lobby');
      $('lobbyTitle').textContent = 'Joining…';
      $('lobbyCode').textContent = code;
      $('lobbyNote').textContent = 'Looking for the host’s phone…';
      this.joinTimer = setTimeout(() => { if (!this.game && this.link) $('lobbyNote').textContent = 'Still looking… Make sure the host’s phone is showing this code.'; }, 9000);
    },

    attach(link, code, host) {
      this.link = link; this.code = code; this.host = host;
      link.onStatus(s => {
        const was = this.connected;
        this.connected = s === 'connected';
        if (this.connected && !host) this.send({ t: 'hello', name: settings.name || 'Player' });
        if (this.game && current === this.game) {
          if (!this.connected && was) toast('Connection lost – trying to reconnect…');
          if (this.connected && !was) toast('Reconnected.');
          this.game.render();
        }
      });
      link.onMessage(m => this.onMessage(m));
    },

    send(obj) { return this.link ? this.link.send(obj) : false; },

    startAsHost(fresh) {
      if (fresh || !this.game) {
        const pick = settings.hostColour;
        this.hostColour = fresh === 'swap' ? other(this.hostColour) : pick === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : pick;
        this.game = null;
      }
      const moves = this.game ? this.game.game.history().map(m => m.uci) : [];
      this.send({ t: 'start', hostColour: this.hostColour, name: settings.name || 'Host', moves, over: this.game ? this.game.over : null });
      if (!this.game || fresh) this.launch(this.hostColour, []);
    },

    launch(myColour, moves, over) {
      clearTimeout(this.joinTimer);
      this.rematchAsked = false;
      const cfg = { type: 'online', userColour: myColour, moves };
      this.game = GameMode(cfg);
      startController(this.game);
      if (over) { this.game.over = over; this.game.render(); }
      location.hash = '#/game';
      toast(`You’re playing ${colourName(myColour)}.`);
      Sound.play('notify');
    },

    onMessage(m) {
      if (!m || typeof m !== 'object') return;
      const G = this.game;
      switch (m.t) {
        case 'hello':
          if (!this.host) return;
          this.oppName = String(m.name || 'Guest').slice(0, 16);
          this.startAsHost(false);
          break;
        case 'start':
          if (this.host) return;
          this.oppName = String(m.name || 'Host').slice(0, 16);
          this.hostColour = m.hostColour;
          if (G && !m.moves.length && G.game.history().length === 0 && G.my === other(m.hostColour)) return; // already set up
          if (G && m.moves.length && current === G) { // reconnect: catch up
            const g = new Chess(); for (const u of m.moves) g.move(u);
            G.game = g; G.over = m.over || null; G.view = null; syncBoard(g); G.render();
            return;
          }
          this.launch(other(m.hostColour), m.moves || [], m.over);
          break;
        case 'need-sync':
          if (this.host) this.startAsHost(false);
          break;
        case 'move':
          if (G) G.remoteMove(m.uci, m.n);
          break;
        case 'undo-req':
          if (!G) return;
          Sound.play('notify');
          modal('Takeback?', `<p>${esc(this.oppName || 'Your opponent')} would like to take back their last move.</p>`, [{ label: 'No', value: false }, { label: 'Allow', value: true, gold: true }]).then(ok => {
            this.send({ t: ok ? 'undo-ok' : 'undo-no', n: m.n });
            if (ok) G.applyTakeback(other(G.my), m.n);
          });
          break;
        case 'undo-ok': if (G) { G.applyTakeback(G.my, m.n); toast('Takeback accepted.'); } break;
        case 'undo-no': toast('Takeback declined.'); break;
        case 'draw-offer':
          if (!G || G.over) return;
          Sound.play('notify');
          modal('Draw offered', `<p>${esc(this.oppName || 'Your opponent')} offers a draw.</p>`, [{ label: 'Keep playing', value: false }, { label: 'Accept draw', value: true, gold: true }]).then(ok => {
            this.send({ t: ok ? 'draw-ok' : 'draw-no' });
            if (ok) G.finish({ over: true, result: '1/2-1/2' }, { reason: 'agreed' });
          });
          break;
        case 'draw-ok': if (G && !G.over) G.finish({ over: true, result: '1/2-1/2' }, { reason: 'agreed' }); break;
        case 'draw-no': toast('Draw offer declined.'); break;
        case 'resign': if (G && !G.over) G.finish({ over: true }, { reason: 'resigned', loser: other(G.my), winner: G.my }); break;
        case 'rematch':
          if (this.rematchAsked) { this.beginRematch(); return; }
          Sound.play('notify');
          modal('Rematch?', `<p>${esc(this.oppName || 'Your opponent')} wants a rematch. You’ll swap colours.</p>`, [{ label: 'No thanks', value: false }, { label: 'Play again', value: true, gold: true }]).then(ok => {
            if (!ok) { this.send({ t: 'rematch-no' }); return; }
            this.send({ t: 'rematch-ok' });
            if (this.host) this.startAsHost('swap');
          });
          break;
        case 'rematch-ok': this.beginRematch(); break;
        case 'rematch-no': this.rematchAsked = false; toast('Rematch declined.'); break;
        case 'bye':
          toast(`${this.oppName || 'Your opponent'} left the game.`, 4000);
          break;
      }
    },

    requestRematch() {
      if (modal.close) modal.close(null);
      this.rematchAsked = true;
      this.send({ t: 'rematch' });
      toast('Rematch request sent…');
    },
    beginRematch() { if (this.host) this.startAsHost('swap'); },

    reset() {
      clearTimeout(this.joinTimer);
      if (this.link) { this.send({ t: 'bye' }); this.link.close(); }
      this.link = null; this.game = null; this.connected = false; this.oppName = ''; this.rematchAsked = false;
    },
    get active() { return !!this.link; }
  };

  /* ================= screens & routing ================= */
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; });
    window.scrollTo(0, 0);
  }

  function startController(ctrl) {
    if (current && current !== ctrl && current.destroy) current.destroy();
    current = ctrl;
    $('playTitle').textContent = ctrl.title;
    ctrl.start();
  }

  function startGame(cfg) {
    const g = GameMode(cfg);
    startController(g);
    location.hash = '#/game';
  }

  function renderHome() {
    const lp = OPENINGS.filter(l => (progress.lessons[l.id] || {}).learned).length;
    const lm = OPENINGS.filter(l => (progress.lessons[l.id] || {}).mastered).length;
    const ep = ENDGAMES.filter(l => (progress.endgames[l.id] || {}).learned).length;
    $('openMeter').style.width = (lp / OPENINGS.length * 100) + '%';
    $('endMeter').style.width = (ep / ENDGAMES.length * 100) + '%';
    $('openProgress').textContent = lp ? `${lp} of ${OPENINGS.length} learned${lm ? ` · ${lm} mastered` : ''}` : 'Not started yet';
    $('endProgress').textContent = ep ? `${ep} of ${ENDGAMES.length} completed` : 'Not started yet';
    const last = store.get('last', null);
    const cb = $('continueBtn');
    if (last && last.route && last.name) { cb.hidden = false; cb.textContent = `Continue: ${last.name} →`; cb.onclick = () => { location.hash = last.route; }; }
    else cb.hidden = true;
  }

  let listFilter = 'all';
  function renderList(kind) {
    const isOpen = kind === 'openings';
    $('listTitle').textContent = isOpen ? 'Openings' : 'Endgames';
    $('listIntro').textContent = isOpen
      ? 'Pick an opening. Learn it with the coach’s arrows, then practise it from memory until it’s mastered.'
      : 'Finish the game. Practise checkmates and pawn endings against the computer, and learn the classic rook-ending techniques.';
    const items = isOpen ? OPENINGS : ENDGAMES;
    const prog = isOpen ? progress.lessons : progress.endgames;
    const filters = isOpen ? [['all', 'All'], ['w', 'As White'], ['b', 'As Black'], ['traps', 'Traps'], ['todo', 'Not learned']] : [['all', 'All'], ['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']];
    if (!filters.some(f => f[0] === listFilter)) listFilter = 'all';
    $('listFilters').innerHTML = filters.map(([v, l]) => `<button class="chip" data-filter="${v}" aria-pressed="${listFilter === v}">${l}</button>`).join('');
    const show = l => {
      if (listFilter === 'all') return true;
      if (listFilter === 'w' || listFilter === 'b') return l.side === listFilter && l.group !== 'Traps and tricks';
      if (listFilter === 'traps') return l.group === 'Traps and tricks';
      if (listFilter === 'todo') return !(prog[l.id] || {}).learned;
      return l.level === listFilter;
    };
    const groups = [];
    for (const l of items) {
      if (!show(l)) continue;
      const g = isOpen ? l.group : ({ drill: 'Play it out against the computer', guided: 'Rook endgame techniques' }[l.type]);
      let grp = groups.find(x => x.name === g);
      if (!grp) { grp = { name: g, items: [] }; groups.push(grp); }
      grp.items.push(l);
    }
    $('listBody').innerHTML = groups.map(gr => `<h3 class="group-title">${esc(gr.name)}</h3><div class="cards">${gr.items.map(l => {
      const rec = prog[l.id] || {};
      const fen = isOpen ? lessonEndFen(l) : l.fen;
      const badge = rec.mastered ? `<span class="badge ${isOpen ? 'star' : 'done'}">${isOpen ? '★' : '✓'}</span>` : rec.learned ? '<span class="badge done">✓</span>' : '';
      return `<a class="lesson-card" href="#/${isOpen ? 'lesson' : 'endgame'}/${l.id}">${miniBoard(fen, l.side)}<span class="lc-body"><span class="lc-title">${esc(l.name)} ${badge}</span><span class="lc-sub">${esc(l.summary)}</span><span class="tags"><span class="tag ${l.side}">${colourName(l.side)}</span><span class="tag">${esc(l.level)}</span>${l.eco ? `<span class="tag">${l.eco}</span>` : ''}</span></span></a>`;
    }).join('')}</div>`).join('') || '<p class="muted">Nothing here yet – try another filter.</p>';
  }

  function renderLevels() {
    $('levels').innerHTML = LEVELS.map(l => `<button class="level" data-level="${l.n}" aria-pressed="${settings.level === l.n}"><span class="num">${l.n}</span><span><b>${l.name}</b><span>${l.desc}</span></span></button>`).join('');
    document.querySelectorAll('#cpuColour button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === settings.cpuColour)));
  }

  function showFriendPanel(which) {
    $('friendHome').hidden = which !== 'home';
    $('joinPanel').hidden = which !== 'join';
    $('lobbyPanel').hidden = which !== 'lobby';
  }

  let lastRoute = '';
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [page, id] = h.split('/');
    // leaving a two-phone game?
    if (lastRoute === 'game' && page !== 'game' && Online.active && Online.game && current === Online.game) {
      if (!confirm('Leave this two-phone game? Your opponent will be told you left.')) { history.replaceState(null, '', '#/game'); return; }
      Online.reset();
    }
    if (page !== 'game' && !(page === 'lesson' || page === 'endgame') && current) { if (current.destroy) current.destroy(); current = null; }
    lastRoute = page || '';
    $('modal').hidden = true;

    if (!page) { renderHome(); showScreen('home'); return; }
    if (page === 'openings' || page === 'endgames') { renderList(page); showScreen('list'); return; }
    if (page === 'friend') {
      $('nameIn').value = settings.name || '';
      $('autoFlipIn').checked = settings.autoFlip;
      document.querySelectorAll('#hostColour button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === settings.hostColour)));
      if (!Online.active) showFriendPanel('home');
      $('netNote').textContent = window.Net.available ? '' : 'This browser can’t do two-phone games, but pass-and-play works.';
      showScreen('friend'); return;
    }
    if (page === 'computer') { renderLevels(); showScreen('computer'); return; }
    if (page === 'lesson' || page === 'endgame') {
      const list = page === 'lesson' ? OPENINGS : ENDGAMES;
      const lesson = list.find(l => l.id === id);
      if (!lesson) { location.hash = '#/'; return; }
      const ctrl = page === 'lesson' ? LessonMode(lesson, 'opening') : lesson.type === 'drill' ? DrillMode(lesson) : LessonMode(lesson, 'endgame');
      store.set('last', { route: location.hash, name: lesson.name });
      showScreen('play');
      startController(ctrl);
      return;
    }
    if (page === 'game') {
      if (!current || !current.cfg) { location.hash = '#/'; return; }
      showScreen('play'); return;
    }
    location.hash = '#/';
  }

  /* ================= events ================= */
  $('side').addEventListener('click', e => {
    const a = e.target.closest('[data-do]'); if (a && current && current.onAction) { current.onAction(a.dataset.do); return; }
    const m = e.target.closest('[data-mode]'); if (m && current && current.onMode) { current.onMode(m.dataset.mode); return; }
    const p = e.target.closest('[data-ply]'); if (p && current && current.onPly) current.onPly(Number(p.dataset.ply));
  });
  $('playBack').onclick = () => { location.hash = (current && current.backRoute) || '#/'; };
  document.addEventListener('keydown', e => {
    if (!$('play').hidden && current && current.keys && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) current.keys(e.key);
    if (e.key === 'Escape') { if (!$('settings').hidden) $('settings').hidden = true; }
  });
  $('listFilters').addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (!b) return; listFilter = b.dataset.filter; renderList(location.hash.includes('endgames') ? 'endgames' : 'openings'); });

  // computer setup
  $('levels').addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (!b) return; settings.level = Number(b.dataset.level); saveSettings(); renderLevels(); });
  $('cpuColour').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; settings.cpuColour = b.dataset.v; saveSettings(); renderLevels(); });
  $('cpuStart').onclick = () => {
    const c = settings.cpuColour === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.cpuColour;
    startGame({ type: 'computer', userColour: c, level: settings.level });
  };

  // friend setup
  $('hostColour').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; settings.hostColour = b.dataset.v; saveSettings(); document.querySelectorAll('#hostColour button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('autoFlipIn').onchange = e => { settings.autoFlip = e.target.checked; saveSettings(); };
  $('nameIn').onchange = e => { settings.name = e.target.value.trim().slice(0, 16); saveSettings(); };
  $('localBtn').onclick = () => startGame({ type: 'local', userColour: 'w' });
  $('hostBtn').onclick = () => Online.hostGame();
  $('joinBtn').onclick = () => { $('joinNote').textContent = ''; showFriendPanel('join'); setTimeout(() => $('codeIn').focus(), 50); };
  $('joinBack').onclick = () => showFriendPanel('home');
  $('joinGo').onclick = () => Online.joinGame();
  $('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') Online.joinGame(); });
  $('codeIn').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  $('lobbyCancel').onclick = () => { Online.reset(); showFriendPanel('home'); };
  $('shareCode').onclick = async () => {
    const text = `Play chess with me! Open ${location.origin + location.pathname}, tap “Play a friend” → “Join a game” and type ${Online.code}`;
    try { if (navigator.share) await navigator.share({ title: 'Chess Academy', text }); else { await navigator.clipboard.writeText(text); toast('Invite copied.'); } } catch (e) { }
  };

  // settings
  const THEMES = [['walnut', 'Walnut'], ['green', 'Tournament'], ['blue', 'Ice'], ['slate', 'Slate'], ['contrast', 'High contrast']];
  function openSettings() {
    $('themeSwatches').innerHTML = THEMES.map(([v, l]) => `<button class="swatch theme-${v}" data-theme="${v}" aria-pressed="${settings.theme === v}" aria-label="${l}" title="${l}"><i></i><i></i><i></i><i></i></button>`).join('');
    document.querySelectorAll('[data-set]').forEach(i => { i.checked = !!settings[i.dataset.set]; });
    $('aboutText').innerHTML = `Chess Academy ${esc(appVersion.version || '')}. Pieces by Colin M.L. Burnett (CC BY-SA 3.0 / GPL / BSD). Two-phone games connect with PeerJS.`;
    $('settings').hidden = false;
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-action]');
    if (a && a.dataset.action === 'settings') openSettings();
    if (a && a.dataset.action === 'whatsnew') showWhatsNew();
    if (e.target.closest('[data-close]') || e.target === $('settings')) $('settings').hidden = true;
  });
  $('themeSwatches').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (!b) return; settings.theme = b.dataset.theme; saveSettings(); applySettings(); document.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  document.querySelectorAll('[data-set]').forEach(i => i.addEventListener('change', () => { settings[i.dataset.set] = i.checked; saveSettings(); applySettings(); }));
  $('resetProgress').onclick = async () => {
    $('settings').hidden = true;
    const ok = await modal('Reset progress?', '<p>This clears every learned, mastered and completed mark on this device.</p>', [{ label: 'Cancel', value: false }, { label: 'Reset', value: true, gold: true }]);
    if (ok) { progress.lessons = {}; progress.endgames = {}; saveProgress(); store.set('last', null); toast('Progress reset.'); route(); }
  };

  /* ================= versions & updates ================= */
  let appVersion = {};
  function showWhatsNew() {
    $('settings').hidden = true;
    const notes = (appVersion.notes || []).map(n => `<li>${esc(n)}</li>`).join('');
    modal(`What’s new in ${appVersion.version || 'this version'}`, `<div class="whatsnew"><ul>${notes || '<li>Improvements and fixes.</li>'}</ul></div>`);
  }
  async function fetchVersion() {
    try { const r = await fetch('version.json', { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) { }
    return null;
  }
  async function checkForUpdate() {
    const v = await fetchVersion();
    if (!v) return;
    if (!appVersion.version) {
      appVersion = v;
      $('versionLabel').textContent = `Chess Academy ${v.version} · What’s new`;
      const seen = store.get('seenVersion', null);
      if (seen && seen !== v.version) setTimeout(showWhatsNew, 600);
      store.set('seenVersion', v.version);
    } else if (v.version !== appVersion.version) {
      $('updateBar').hidden = false;
    }
  }
  $('updateBtn').onclick = () => {
    $('updateBar').hidden = true;
    if (Online.active && Online.game && current === Online.game && !Online.game.over) { toast('Finish your game first – then update.'); return; }
    location.reload();
  };
  $('updateLater').onclick = () => { $('updateBar').hidden = true; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
  setInterval(checkForUpdate, 30 * 60 * 1000);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { });
  }

  /* ================= start ================= */
  document.querySelectorAll('[data-piece]').forEach(el => { el.innerHTML = window.Pieces.pieceSVG(el.dataset.piece); });
  applySettings();
  window.addEventListener('hashchange', route);
  checkForUpdate();
  route();
  window.ChessAcademy = { get current() { return current; }, Online, Engine, settings }; // handy for debugging
})();
