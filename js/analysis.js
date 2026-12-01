/* Chess Academy – game review, analysis board, position editor and coordinate trainer. */
(function () {
  'use strict';
  const CA = window.CA;
  const { Chess, START_FEN, sqName, sqIndex } = window.ChessCore;
  const { $, esc, board, Sound, Engine, syncBoard, legalDests, renderBars, coachIcon, toast, other, colourName, store } = CA;

  /* ---------- evaluation helpers ---------- */
  const MATE = 100000;
  // engine result (side to move) -> centipawns from White's point of view
  function toWhite(r, turn) {
    let cp = r.mate ? Math.sign(r.mate) * (10000 - Math.abs(r.mate) * 10) : r.score;
    if (Math.abs(r.score) > MATE - 1000 && !r.mate) cp = Math.sign(r.score) * 9900;
    return turn === 'w' ? cp : -cp;
  }
  const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-3000, Math.min(3000, cp)))) - 1);
  function evalText(cp, mate) {
    if (mate) return (mate > 0 ? '#' : '#-') + Math.abs(mate);
    if (Math.abs(cp) >= 9000) return cp > 0 ? '#' : '#-';
    return (cp > 0 ? '+' : '') + (cp / 100).toFixed(1);
  }
  function setEvalBar(cp, mateTxt) {
    const bar = $('evalbar'); bar.hidden = false;
    const p = winPct(cp);
    const flip = board.orientation === 'b';
    bar.classList.toggle('flip', flip);
    $('evalFill').style.height = (flip ? 100 - p : p) + '%';
    bar.classList.toggle('neg', cp < 0);
    $('evalText').textContent = mateTxt || evalText(cp);
  }
  function pvToSan(fen, pv, max) {
    const c = new Chess(fen), out = [];
    for (const u of (pv || []).slice(0, max || 6)) { const m = c.move(u); if (!m) break; out.push(m.san); }
    return out.join(' ');
  }

  /* ================= GAME REVIEW ================= */
  function ReviewMode(rec) {
    const R = { title: 'Game review', backRoute: '#/history', rec };
    let token = 0;
    R.start = () => {
      token++;
      R.game = new Chess(rec.startFen || START_FEN);
      R.fens = [R.game.fen()];
      for (const u of rec.moves) { if (!R.game.move(u)) break; R.fens.push(R.game.fen()); }
      R.n = R.game.history().length;
      R.evals = (rec.analysis && rec.analysis.length === R.n + 1) ? rec.analysis : new Array(R.n + 1).fill(null);
      R.ply = R.n; R.retry = null;
      const H = CA.History;
      // whose mistakes matter: humans only
      R.humans = ['w', 'b'].filter(c => { const p = c === 'w' ? rec.white : rec.black; return !p.computer; });
      board.setOrientation(rec.mode === 'computer' ? (rec.white.computer ? 'b' : 'w') : (rec.mode === 'online' && rec.black.name === CA.settings.name ? 'b' : 'w'));
      R.show(R.ply, false);
      renderBars({ name: rec.black.name, colour: 'b' }, { name: rec.white.name, colour: 'w' });
      if (board.orientation === 'b') renderBars({ name: rec.white.name, colour: 'w' }, { name: rec.black.name, colour: 'b' });
      R.analyse();
    };
    R.destroy = () => { token++; Engine.stop(); $('evalbar').hidden = true; };
    R.analyse = async () => {
      const my = token;
      for (let i = 0; i <= R.n; i++) {
        if (R.evals[i]) continue;
        const c = new Chess(R.fens[i]);
        const st = c.status();
        let e;
        if (st.over) e = { cp: st.reason === 'checkmate' ? (c.turn === 'w' ? -10000 : 10000) : 0, best: null, pv: [], mate: 0, over: st.reason };
        else {
          const r = await Engine.ask(R.fens[i], { time: R.n > 80 ? 200 : 300 });
          if (my !== token || !r.best) return;
          e = { cp: toWhite(r, c.turn), best: r.best, pv: r.pv || [], mate: r.mate ? (c.turn === 'w' ? r.mate : -r.mate) : 0 };
        }
        R.evals[i] = e;
        if (my !== token) return;
        if (i % 4 === 0 || i === R.n) R.render();
      }
      if (rec.id && CA.History) CA.History.Games.update(rec.id, { analysis: R.evals });
      R.render();
    };
    R.done = () => R.evals.every(Boolean);
    R.classify = i => { // move i (0-based) from position i to i+1
      const a = R.evals[i], b = R.evals[i + 1]; if (!a || !b) return null;
      const mover = new Chess(R.fens[i]).turn;
      const sgn = mover === 'w' ? 1 : -1;
      const before = winPct(sgn * a.cp), after = winPct(sgn * b.cp), loss = Math.max(0, before - after);
      const uci = rec.moves[i];
      let cls = null, sym = '';
      if (a.best && uci === a.best) cls = 'best';
      else if (loss >= 30) { cls = 'blunder'; sym = '??'; }
      else if (loss >= 20) { cls = 'mistake'; sym = '?'; }
      else if (loss >= 10) { cls = 'inacc'; sym = '?!'; }
      const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
      return { cls, sym, loss, acc, mover };
    };
    R.summary = () => {
      const s = { w: { acc: [], blunder: 0, mistake: 0, inacc: 0 }, b: { acc: [], blunder: 0, mistake: 0, inacc: 0 } };
      for (let i = 0; i < R.n; i++) { const c = R.classify(i); if (!c) continue; s[c.mover].acc.push(c.acc); if (s[c.mover][c.cls] !== undefined) s[c.mover][c.cls]++; }
      for (const k of ['w', 'b']) s[k].accuracy = s[k].acc.length ? Math.round(s[k].acc.reduce((x, y) => x + y, 0) / s[k].acc.length) : null;
      return s;
    };
    R.show = (ply, animate) => {
      R.ply = Math.max(0, Math.min(R.n, ply));
      const c = new Chess(R.game.startFen);
      R.game.history().slice(0, R.ply).forEach(m => c.move(m.uci));
      R.view = c;
      syncBoard(c, { animate: animate !== false });
      R.render();
    };
    R.graph = () => {
      const W = 300, Hh = 90, pts = [];
      for (let i = 0; i <= R.n; i++) { const e = R.evals[i]; if (!e) break; pts.push([i / Math.max(1, R.n) * W, Hh - winPct(e.cp) / 100 * Hh]); }
      const line = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
      const area = pts.length ? `0,${Hh} ${line} ${pts[pts.length - 1][0].toFixed(1)},${Hh}` : '';
      const x = R.ply / Math.max(1, R.n) * W;
      const dots = [];
      for (let i = 0; i < R.n; i++) { const c = R.classify(i); if (c && (c.cls === 'blunder' || c.cls === 'mistake')) { const p = pts[i + 1]; if (p) dots.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${c.cls === 'blunder' ? '#ff6b57' : '#f2a65a'}"/>`); } }
      return `<svg class="graph" id="evalGraph" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-label="Evaluation graph"><line x1="0" y1="${Hh / 2}" x2="${W}" y2="${Hh / 2}" stroke="#555" stroke-width=".6"/><polygon points="${area}" fill="#f2efe8" opacity=".9"/>${dots.join('')}<line x1="${x}" y1="0" x2="${x}" y2="${Hh}" stroke="#d9a650" stroke-width="1.5"/></svg>`;
    };
    R.canPick = p => !!R.retry && R.retry.state === 'try' && (p === p.toUpperCase() ? 'w' : 'b') === R.view.turn;
    R.dests = sq => legalDests(R.view, sq);
    R.mistakes = () => { const out = []; for (let i = 0; i < R.n; i++) { const c = R.classify(i); if (c && (c.cls === 'blunder' || c.cls === 'mistake') && R.humans.includes(c.mover)) out.push(i); } return out; };
    R.startRetry = () => {
      const list = R.mistakes();
      if (!list.length) { toast('No mistakes to retry – nice game!'); return; }
      R.retry = { list, k: 0, state: 'try', tries: 0, msg: null };
      R.loadRetry();
    };
    R.loadRetry = () => { const i = R.retry.list[R.retry.k]; R.retry.state = 'try'; R.retry.tries = 0; R.retry.msg = null; board.setOrientation(new Chess(R.fens[i]).turn); R.show(i, false); };
    R.userMove = async (from, to, promo) => {
      if (!R.retry || R.retry.state !== 'try') return;
      const i = R.retry.list[R.retry.k], e = R.evals[i];
      const c = new Chess(R.fens[i]);
      const m = c.move({ from, to, promotion: promo });
      if (!m) { syncBoard(R.view); return; }
      syncBoard(c); Sound.forMove(m, c);
      if (m.uci === e.best) { R.retry.state = 'ok'; R.retry.msg = 'Best move! ✓'; Sound.play('good'); R.render(); return; }
      R.retry.state = 'checking'; R.retry.msg = 'Checking your move…'; R.render();
      const r = c.status().over ? null : await Engine.ask(c.fen(), { time: 500 });
      const cp = r ? toWhite(r, c.turn) : (c.isCheckmate() ? (c.turn === 'w' ? -10000 : 10000) : 0);
      const sgn = m.color === 'w' ? 1 : -1;
      const loss = winPct(sgn * e.cp) - winPct(sgn * cp);
      if (loss < 6) { R.retry.state = 'ok'; R.retry.msg = 'Good move! That keeps the advantage. ✓'; Sound.play('good'); }
      else {
        R.retry.tries++;
        if (R.retry.tries >= 3) { R.retry.state = 'shown'; R.retry.msg = `The best move was ${new Chess(R.fens[i]).decorate(new Chess(R.fens[i]).find(e.best)).san}.`; board.arrow(e.best.slice(0, 2), e.best.slice(2, 4)); }
        else { R.retry.state = 'try'; R.retry.msg = 'Not quite – that still loses ground. Try again.'; Sound.play('bad'); setTimeout(() => { if (R.retry && R.retry.state === 'try') syncBoard(R.view); }, 600); }
      }
      R.render();
      if (R.retry.state === 'shown') board.arrow(e.best.slice(0, 2), e.best.slice(2, 4));
    };
    R.render = () => {
      const s = R.summary(), done = R.done(), e = R.evals[R.ply];
      if (e) setEvalBar(e.cp, e.mate ? evalText(0, e.mate) : null);
      const marks = []; for (let i = 0; i < R.n; i++) { const c = R.classify(i); if (c && c.cls) marks[i] = { cls: c.cls, sym: c.sym }; }
      const progressN = R.evals.filter(Boolean).length;
      let moveInfo = '';
      if (R.retry) {
        const i = R.retry.list[R.retry.k], played = R.game.history()[i];
        moveInfo = `<p><b>Retry ${R.retry.k + 1} of ${R.retry.list.length}.</b> In the game, ${colourName(played.color)} played <span class="mv">${esc(played.san)}</span>. Find a better move.</p>${R.retry.msg ? `<p class="${R.retry.state === 'ok' ? 'ok' : R.retry.state === 'try' ? 'err' : 'muted'}">${esc(R.retry.msg)}</p>` : ''}`;
      } else if (R.ply > 0) {
        const m = R.game.history()[R.ply - 1], c = R.classify(R.ply - 1), prev = R.evals[R.ply - 1];
        const label = c && c.cls ? { best: 'Best move', blunder: 'Blunder', mistake: 'Mistake', inacc: 'Inaccuracy' }[c.cls] : c ? 'Good move' : '';
        let better = '';
        if (c && ['blunder', 'mistake', 'inacc'].includes(c.cls) && prev && prev.best) {
          const pos = new Chess(R.fens[R.ply - 1]);
          better = ` Better was <span class="mv">${esc(pos.decorate(pos.find(prev.best)).san)}</span> <span class="muted">(${esc(pvToSan(R.fens[R.ply - 1], prev.pv, 5))})</span>.`;
        }
        moveInfo = `<p><span class="mv">${esc(CA.plyLabel(R.game, m))}</span> ${label ? `<span class="cls ${c.cls || 'good'}">${label}</span>` : '<span class="muted">analysing…</span>'}${better}</p>`;
        if (e && e.best && !R.retry) moveInfo += `<p class="muted small">Engine: ${esc(evalText(e.cp, e.mate))} · best line <span class="line-san">${esc(pvToSan(R.fens[R.ply], e.pv, 6))}</span></p>`;
      } else moveInfo = '<p class="muted">Use ◀ ▶ or tap a move to step through the game.</p>';
      const sideCard = k => `<div class="acc"><span>${esc((k === 'w' ? rec.white : rec.black).name)} (${colourName(k)})</span><b>${s[k].accuracy == null ? '–' : s[k].accuracy + '%'}</b><span>${s[k].blunder} blunder${s[k].blunder === 1 ? '' : 's'} · ${s[k].mistake} mistake${s[k].mistake === 1 ? '' : 's'} · ${s[k].inacc} inaccurac${s[k].inacc === 1 ? 'y' : 'ies'}</span></div>`;
      $('side').innerHTML = `
        <div class="card c-info"><h3>${esc(rec.white.name)} v ${esc(rec.black.name)}</h3><div class="tags"><span class="tag">${esc(rec.result)}</span>${rec.opening ? `<span class="tag">${esc(rec.opening)}</span>` : ''}<span class="tag">${rec.fullMoves} moves</span></div>
          ${done ? '' : `<div class="progress"><span style="width:${Math.round(progressN / (R.n + 1) * 100)}%"></span></div><p class="muted small" style="margin:4px 0 0">The coach is analysing the game… ${progressN} of ${R.n + 1}</p>`}
          ${R.graph()}<div class="acc-row">${sideCard('w')}${sideCard('b')}</div></div>
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text">${moveInfo}</div></div></div>
        <div class="${R.retry ? 'tools' : 'nav-row'} c-tools">${R.retry
          ? `<button class="btn" data-do="r-stop">Stop</button>${R.retry.state !== 'try' && R.retry.state !== 'checking' ? `<button class="btn gold" data-do="r-next">${R.retry.k + 1 < R.retry.list.length ? 'Next mistake →' : 'Finish'}</button>` : '<button class="btn" data-do="r-show">Show me</button>'}`
          : '<button class="btn" data-do="first" aria-label="Start">«</button><button class="btn" data-do="back" aria-label="Back">◀</button><button class="btn" data-do="fwd" aria-label="Forward">▶</button><button class="btn" data-do="last" aria-label="End">»</button>'}</div>
        ${R.retry ? '' : `<div class="tools c-tools"><button class="btn gold" data-do="retry" ${done ? '' : 'disabled'}>🎯 Retry mistakes</button><button class="btn" data-do="analyse">🔍 Analyse here</button><button class="btn" data-do="flip">⇅ Flip</button><button class="btn" data-do="pgn">PGN</button></div>`}
        <div class="card c-moves">${CA.movesListHTML(R.game, R.ply, marks)}</div>`;
      CA.scrollMoves();
      const gr = $('evalGraph'); if (gr) gr.onclick = ev => { const r = gr.getBoundingClientRect(); R.retry = null; R.show(Math.round((ev.clientX - r.left) / r.width * R.n)); };
      if (!R.retry && e && e.best && R.ply < R.n) { board.clearArrows(); board.arrow(e.best.slice(0, 2), e.best.slice(2, 4)); }
    };
    R.onPly = p => { R.retry = null; R.show(p); };
    R.keys = k => { if (R.retry) return; if (k === 'ArrowLeft') R.show(R.ply - 1); if (k === 'ArrowRight') R.show(R.ply + 1); };
    R.onAction = a => {
      if (a === 'first') R.show(0); else if (a === 'back') R.show(R.ply - 1); else if (a === 'fwd') R.show(R.ply + 1); else if (a === 'last') R.show(R.n);
      else if (a === 'flip') { board.setOrientation(other(board.orientation)); R.render(); }
      else if (a === 'retry') R.startRetry();
      else if (a === 'r-stop') { R.retry = null; R.show(R.ply, false); }
      else if (a === 'r-show') { const i = R.retry.list[R.retry.k], b = R.evals[i].best; R.retry.state = 'shown'; const pos = new Chess(R.fens[i]); R.retry.msg = `The best move was ${pos.decorate(pos.find(b)).san}.`; R.render(); board.arrow(b.slice(0, 2), b.slice(2, 4)); }
      else if (a === 'r-next') { if (R.retry.k + 1 < R.retry.list.length) { R.retry.k++; R.loadRetry(); } else { R.retry = null; toast('All mistakes reviewed!'); R.show(R.n, false); } }
      else if (a === 'analyse') { CA.analysisStart = { fen: R.game.startFen, moves: rec.moves.slice(0, R.ply) }; location.hash = '#/analysis'; }
      else if (a === 'pgn') { const p = CA.History.toPGN(rec); CA.modal('PGN', `<textarea class="pgn-box" readonly>${esc(p)}</textarea>`, [{ label: 'Close', value: null }, { label: 'Copy', value: 'c', gold: true }]).then(v => { if (v === 'c') navigator.clipboard.writeText(p).then(() => toast('PGN copied.'), () => { }); }); }
    };
    return R;
  }

  /* ================= ANALYSIS BOARD ================= */
  function AnalysisMode(start) {
    const A = { title: 'Analysis board', backRoute: '#/' };
    let token = 0, debounce = null;
    A.start = () => {
      A.root = start.fen || START_FEN;
      A.line = (start.moves || []).slice();
      A.cur = A.line.length;
      A.engineOn = store.get('analysisEngine', true);
      A.info = null;
      A.rebuild();
      board.setOrientation(start.orientation || (new Chess(A.root).turn === 'b' && !A.line.length ? 'b' : 'w'));
      A.update(false);
    };
    A.destroy = () => { token++; clearTimeout(debounce); Engine.stop(); $('evalbar').hidden = true; };
    A.rebuild = () => { A.game = new Chess(A.root); for (const u of A.line.slice(0, A.cur)) A.game.move(u); A.full = new Chess(A.root); for (const u of A.line) if (!A.full.move(u)) break; };
    A.canPick = p => (p === p.toUpperCase() ? 'w' : 'b') === A.game.turn;
    A.dests = sq => legalDests(A.game, sq);
    A.userMove = (from, to, promo) => {
      const m = A.game.find({ from, to, promotion: promo });
      if (!m) { syncBoard(A.game); return; }
      const uci = sqName(m.from) + sqName(m.to) + (m.promo || '');
      if (A.line[A.cur] !== uci) A.line = A.line.slice(0, A.cur).concat(uci);
      A.cur++; A.rebuild();
      Sound.forMove(A.game.history()[A.game.history().length - 1], A.game);
      A.update();
    };
    A.goto = i => { A.cur = Math.max(0, Math.min(A.line.length, i)); A.rebuild(); A.update(); };
    A.update = animate => {
      syncBoard(A.game, { animate: animate !== false });
      A.info = null; A.render();
      token++; clearTimeout(debounce);
      if (!A.engineOn) { $('evalbar').hidden = true; return; }
      const st = A.game.status();
      if (st.over) { A.info = { over: st }; setEvalBar(st.reason === 'checkmate' ? (A.game.turn === 'w' ? -10000 : 10000) : 0, st.reason === 'checkmate' ? '#' : '½'); A.render(); return; }
      const my = token, fen = A.game.fen(), turn = A.game.turn;
      debounce = setTimeout(async () => {
        Engine.stop();
        // quick look first, then a deeper one
        for (const time of [250, 1500]) {
          const r = await Engine.ask(fen, { time });
          if (my !== token || !r.best) return;
          A.info = { cp: toWhite(r, turn), mate: r.mate ? (turn === 'w' ? r.mate : -r.mate) : 0, best: r.best, pv: r.pv, depth: r.depth };
          setEvalBar(A.info.cp, A.info.mate ? evalText(0, A.info.mate) : null);
          A.render();
        }
      }, 120);
    };
    A.render = () => {
      const i = A.info;
      board.clearArrows();
      if (i && i.best && A.engineOn) board.arrow(i.best.slice(0, 2), i.best.slice(2, 4));
      const engine = !A.engineOn ? '<p class="muted">Engine is off.</p>'
        : i && i.over ? `<p><b>${i.over.reason === 'checkmate' ? 'Checkmate' : 'Draw by ' + i.over.reason}</b></p>`
          : i ? `<p><b style="font-size:20px">${esc(evalText(i.cp, i.mate))}</b> <span class="muted small">depth ${i.depth}</span></p><p>Best line: <span class="line-san">${esc(pvToSan(A.game.fen(), i.pv, 8))}</span></p>`
            : '<p class="muted">Thinking…</p>';
      $('side').innerHTML = `
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text"><p class="prompt">${colourName(A.game.turn)} to move.</p>${engine}</div></div></div>
        <div class="nav-row c-tools"><button class="btn" data-do="first" aria-label="Start">«</button><button class="btn" data-do="back" aria-label="Back">◀</button><button class="btn" data-do="fwd" aria-label="Forward">▶</button><button class="btn" data-do="last" aria-label="End">»</button></div>
        <div class="tools c-mode"><button class="btn" data-do="engine" aria-pressed="${A.engineOn}">${A.engineOn ? '🧠 Engine on' : '🧠 Engine off'}</button><button class="btn" data-do="flip">⇅ Flip</button><button class="btn" data-do="edit">✎ Set up position</button><button class="btn" data-do="play">▶ Play v computer</button><button class="btn" data-do="save">💾 Save as my line</button><button class="btn" data-do="fen">FEN / PGN</button><button class="btn" data-do="reset">↺ Start position</button></div>
        <div class="card c-moves">${A.full.history().length ? CA.movesListHTML(A.full, A.cur) : '<div class="moves"><span class="empty">Make moves for either side to explore.</span></div>'}</div>`;
      CA.scrollMoves();
    };
    A.onPly = p => A.goto(p);
    A.keys = k => { if (k === 'ArrowLeft') A.goto(A.cur - 1); if (k === 'ArrowRight') A.goto(A.cur + 1); };
    A.onAction = async a => {
      if (a === 'first') A.goto(0); else if (a === 'back') A.goto(A.cur - 1); else if (a === 'fwd') A.goto(A.cur + 1); else if (a === 'last') A.goto(A.line.length);
      else if (a === 'flip') { board.setOrientation(other(board.orientation)); A.update(false); }
      else if (a === 'engine') { A.engineOn = !A.engineOn; store.set('analysisEngine', A.engineOn); if (!A.engineOn) Engine.stop(); A.update(false); }
      else if (a === 'reset') { A.root = START_FEN; A.line = []; A.cur = 0; A.rebuild(); board.setOrientation('w'); A.update(false); }
      else if (a === 'edit') { CA.editorStart = A.game.fen(); location.hash = '#/editor'; }
      else if (a === 'play') {
        const side = A.game.turn;
        CA.startGame({ type: 'computer', userColour: side, level: CA.settings.level, fen: A.root, moves: A.line.slice(0, A.cur), from: '#/analysis', playerName: CA.settings.cpuName || CA.settings.name || 'You' });
      }
      else if (a === 'save') {
        const moves = A.line.slice(0, Math.max(A.cur, A.line.length));
        if (moves.length < 2) { toast('Play at least two moves first.'); return; }
        const v = await CA.modal('Save as my line', `<label class="field"><span>Name</span><input id="lineName" maxlength="40" placeholder="My Italian"></label><div class="field"><span>I play</span><div class="seg"><label style="padding:10px 16px"><input type="radio" name="ls" id="lsW" checked> White</label><label style="padding:10px 16px"><input type="radio" name="ls" id="lsB"> Black</label></div></div><p class="muted small">It will appear in Openings under “My lines”, with Learn, Practise and review.</p>`, [{ label: 'Cancel', value: null }, { label: 'Save', value: 'ok', gold: true }], () => setTimeout(() => $('lineName').focus(), 50));
        if (v !== 'ok') return;
        const name = (CA.lastModalValues.lineName || '').trim() || 'My line';
        const c = new Chess(A.root), sanMoves = [];
        for (const u of moves) { const m = c.move(u); if (!m) break; sanMoves.push([m.san, '']); }
        const lesson = { id: 'my-' + Date.now().toString(36), group: 'My lines', name, side: CA.lastModalValues.lsB ? 'b' : 'w', level: 'My line', custom: true, summary: `Your own line: ${pvToSan(A.root, moves, 6)}${moves.length > 6 ? '…' : ''}`, moves: sanMoves };
        if (A.root !== START_FEN) lesson.fen = A.root;
        CA.saveMyLine(lesson); toast('Saved to Openings → My lines.');
      }
      else if (a === 'fen') {
        const fen = A.game.fen();
        const pgn = A.full.pgn();
        const v = await CA.modal('FEN and PGN', `<label class="field"><span>Position (FEN)</span><input class="fen-in" id="fenBox" value="${esc(fen)}"></label><label class="field"><span>Moves (PGN)</span><textarea class="pgn-box" id="pgnBox" style="min-height:90px">${esc(pgn)}</textarea></label><p class="muted small">Paste a FEN or PGN and tap Load to explore it.</p>`, [{ label: 'Copy FEN', value: 'copy' }, { label: 'Close', value: null }, { label: 'Load', value: 'load', gold: true }]);
        if (v === 'copy') navigator.clipboard.writeText(fen).then(() => toast('FEN copied.'), () => toast('Couldn’t copy.'));
        if (v === 'load') {
          const f = (CA.lastModalValues.fenBox || '').trim(), p = (CA.lastModalValues.pgnBox || '').trim();
          if (p && p !== pgn) {
            const games = CA.History.parsePGN(p.includes('[') ? p : '[Event "x"]\n' + p);
            const g = games[0];
            if (g && g.moves && g.moves.length) { A.root = g.startFen; A.line = g.moves; A.cur = g.moves.length; A.rebuild(); A.update(false); return; }
            toast((g && g.error) || 'Couldn’t read those moves.'); return;
          }
          if (f && f !== fen) { try { new Chess(f); A.root = f; A.line = []; A.cur = 0; A.rebuild(); A.update(false); } catch (e) { toast('That FEN isn’t valid.'); } }
        }
      }
    };
    return A;
  }

  /* ================= POSITION EDITOR ================= */
  function EditorMode(fen) {
    const E = { title: 'Set up a position', backRoute: '#/analysis' };
    E.start = () => {
      const c = new Chess(fen || START_FEN);
      E.arr = c.board.slice(); E.turn = c.turn; E.castling = c.castling; E.sel = 'P';
      board.setOrientation('w'); E.draw(); E.render();
    };
    E.canPick = () => false;
    E.onEmptyClick = sq => {
      const i = sqIndex(sq);
      E.arr[i] = E.sel === 'x' || E.arr[i] === E.sel ? '' : E.sel;
      E.draw();
    };
    E.draw = () => { board.setPosition(E.arr, { animate: false }); board.setMarks(null, null); board.clearArrows(); };
    E.fen = () => {
      let s = '';
      for (let r = 0; r < 8; r++) { let e = 0; for (let f = 0; f < 8; f++) { const p = E.arr[r * 8 + f]; if (!p) e++; else { if (e) s += e; e = 0; s += p; } } if (e) s += e; if (r < 7) s += '/'; }
      let cr = '';
      if (E.arr[60] === 'K' && E.arr[63] === 'R' && E.castling.includes('K')) cr += 'K';
      if (E.arr[60] === 'K' && E.arr[56] === 'R' && E.castling.includes('Q')) cr += 'Q';
      if (E.arr[4] === 'k' && E.arr[7] === 'r' && E.castling.includes('k')) cr += 'k';
      if (E.arr[4] === 'k' && E.arr[0] === 'r' && E.castling.includes('q')) cr += 'q';
      return `${s} ${E.turn} ${cr || '-'} - 0 1`;
    };
    E.validate = () => {
      const count = p => E.arr.filter(x => x === p).length;
      if (count('K') !== 1 || count('k') !== 1) return 'Each side needs exactly one king.';
      for (let f = 0; f < 8; f++) if ('Pp'.includes(E.arr[f] || '-') || 'Pp'.includes(E.arr[56 + f] || '-')) return 'Pawns can’t stand on the first or last rank.';
      const c = new Chess(E.fen());
      if (c.inCheck(other(E.turn))) return `${colourName(other(E.turn))} is in check but it’s ${colourName(E.turn)}’s move – that can’t happen.`;
      return null;
    };
    E.render = () => {
      const pieces = 'KQRBNPkqrbnp'.split('');
      $('side').innerHTML = `
        <div class="card c-coach"><p class="muted" style="margin-top:0">Pick a piece, then tap squares to place it. Tap a square again (or use 🧽) to clear it.</p>
          <div class="palette">${pieces.map(p => `<button data-piece-pick="${p}" aria-pressed="${E.sel === p}" aria-label="${p}">${window.Pieces.pieceSVG(p)}</button>`).join('')}<button class="erase" data-piece-pick="x" aria-pressed="${E.sel === 'x'}" aria-label="Eraser">🧽</button></div></div>
        <div class="card c-tools"><div class="field" style="margin-top:0"><span>To move</span><div class="seg"><button data-turn="w" aria-pressed="${E.turn === 'w'}">White</button><button data-turn="b" aria-pressed="${E.turn === 'b'}">Black</button></div></div>
          <div class="field"><span>Castling allowed</span><div class="check-row">${[['K', 'White O-O'], ['Q', 'White O-O-O'], ['k', 'Black O-O'], ['q', 'Black O-O-O']].map(([k, l]) => `<label><input type="checkbox" data-cr="${k}" ${E.castling.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
          <div class="field"><span>FEN</span><input class="fen-in" id="edFen" value="${esc(E.fen())}"></div></div>
        <div class="tools c-mode"><button class="btn" data-do="startpos">Start position</button><button class="btn" data-do="clear">Clear board</button><button class="btn" data-do="flip">⇅ Flip</button><button class="btn" data-do="loadfen">Load FEN</button><button class="btn gold" data-do="done">✓ Analyse this position</button></div>`;
    };
    E.onAction = a => {
      if (a === 'startpos') { const c = new Chess(); E.arr = c.board.slice(); E.turn = 'w'; E.castling = 'KQkq'; }
      if (a === 'clear') { E.arr = new Array(64).fill(''); E.castling = ''; }
      if (a === 'flip') board.setOrientation(other(board.orientation));
      if (a === 'loadfen') { try { const c = new Chess($('edFen').value); E.arr = c.board.slice(); E.turn = c.turn; E.castling = c.castling; } catch (e) { toast('That FEN isn’t valid.'); return; } }
      if (a === 'done') { const err = E.validate(); if (err) { toast(err, 3500); return; } CA.analysisStart = { fen: E.fen(), moves: [] }; location.hash = '#/analysis'; return; }
      E.draw(); E.render();
    };
    E.side = e => {
      const p = e.target.closest('[data-piece-pick]'); if (p) { E.sel = p.dataset.piecePick; E.render(); return true; }
      const t = e.target.closest('[data-turn]'); if (t) { E.turn = t.dataset.turn; E.render(); return true; }
      return false;
    };
    return E;
  }
  $('side').addEventListener('click', e => { const c = CA.current; if (c && c.side) c.side(e); });
  $('side').addEventListener('change', e => {
    const c = CA.current; if (!c || !c.arr) return;
    const cr = e.target.dataset.cr; if (cr) { c.castling = e.target.checked ? c.castling + cr : c.castling.replace(cr, ''); c.render(); }
  });

  /* ================= COORDINATE TRAINER ================= */
  function CoordsMode() {
    const T = { title: 'Coordinates', backRoute: '#/' };
    let timer = null;
    T.start = () => {
      T.running = false; T.score = 0; T.misses = 0; T.target = null; T.orient = store.get('coordsOrient', 'w'); T.showPieces = false;
      board.setOrientation(T.orient === 'b' ? 'b' : 'w');
      T.draw(); T.render();
    };
    T.destroy = () => { clearInterval(timer); const o = document.querySelector('.coord-prompt'); if (o) o.remove(); $('board').classList.remove('no-coords-tmp'); };
    T.draw = () => { const c = new Chess(); board.setPosition(T.showPieces ? c.board : new Array(64).fill(''), { animate: false }); board.setMarks(null, null); board.clearArrows(); };
    T.canPick = () => false;
    T.newTarget = () => {
      let s; do { s = 'abcdefgh'[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8)); } while (s === T.target);
      T.target = s;
      let o = document.querySelector('.coord-prompt');
      if (!o) { o = document.createElement('div'); o.className = 'coord-prompt'; $('board').appendChild(o); }
      o.innerHTML = `<span>${s}</span>`;
    };
    T.onEmptyClick = sq => {
      if (!T.running) return;
      const el = document.querySelector(`.sq[data-sq="${sq}"]`);
      const ok = sq === T.target;
      if (ok) { T.score++; Sound.play('move'); } else { T.misses++; Sound.play('bad'); }
      if (el) { el.classList.add(ok ? 'flash-ok' : 'flash-bad'); setTimeout(() => el.classList.remove('flash-ok', 'flash-bad'), 250); }
      T.newTarget(); T.renderHud();
    };
    T.go = () => {
      const pick = T.orient === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : T.orient;
      board.setOrientation(pick);
      $('board').classList.add('no-coords');
      T.running = true; T.score = 0; T.misses = 0; T.end = Date.now() + 30000;
      T.newTarget(); T.render();
      clearInterval(timer);
      timer = setInterval(() => {
        const left = T.end - Date.now();
        const el = $('coordTime'); if (el) el.textContent = Math.max(0, Math.ceil(left / 1000));
        if (left <= 0) T.stop();
      }, 200);
    };
    T.stop = () => {
      clearInterval(timer); T.running = false;
      const o = document.querySelector('.coord-prompt'); if (o) o.remove();
      CA.applySettings();
      const best = store.get('coordsBest', 0);
      if (T.score > best) store.set('coordsBest', T.score);
      Sound.play(T.score > best ? 'win' : 'good');
      T.render();
      CA.modal('Time’s up!', `<p>You found <b>${T.score}</b> square${T.score === 1 ? '' : 's'}${T.misses ? ` (${T.misses} miss${T.misses === 1 ? '' : 'es'})` : ''}.${T.score > best ? ' New best score!' : ` Your best is ${best}.`}</p>`, [{ label: 'Close', value: null }, { label: 'Again', value: 'again', gold: true }]).then(v => { if (v === 'again') T.go(); });
    };
    T.renderHud = () => { const s = $('coordScore'); if (s) s.textContent = T.score; };
    T.render = () => {
      const best = store.get('coordsBest', 0);
      $('side').innerHTML = `
        <div class="card c-coach"><div class="rush-hud"><div><span class="muted small">Score</span><div class="big-num" id="coordScore">${T.score}</div></div><div style="text-align:right"><span class="muted small">Seconds</span><div class="big-num" id="coordTime">${T.running ? 30 : '30'}</div></div></div>
          <p class="muted small" style="margin:8px 0 0">Best: ${best}. A square name appears on the board – tap that square as fast as you can.</p></div>
        <div class="card c-tools"><div class="field" style="margin-top:0"><span>Board from</span><div class="seg"><button data-orient="w" aria-pressed="${T.orient === 'w'}">White</button><button data-orient="b" aria-pressed="${T.orient === 'b'}">Black</button><button data-orient="r" aria-pressed="${T.orient === 'r'}">Random</button></div></div>
          <label class="toggle"><input type="checkbox" id="coordPieces" ${T.showPieces ? 'checked' : ''}> <span>Show the pieces</span></label>
          <div class="btn-row">${T.running ? '<button class="btn" data-do="stop">Stop</button>' : '<button class="btn gold big" data-do="go">Start (30 seconds)</button>'}</div></div>`;
      const cp = $('coordPieces'); if (cp) cp.onchange = () => { T.showPieces = cp.checked; T.draw(); };
    };
    T.onAction = a => { if (a === 'go') T.go(); if (a === 'stop') T.stop(); };
    T.side = e => { const o = e.target.closest('[data-orient]'); if (o && !T.running) { T.orient = o.dataset.orient; store.set('coordsOrient', T.orient); board.setOrientation(T.orient === 'b' ? 'b' : 'w'); T.render(); return true; } return false; };
    return T;
  }

  /* ---------- routes ---------- */
  CA.routes.review = id => {
    const rec = CA.History && CA.History.Games.get(id);
    if (!rec) { location.hash = '#/history'; return; }
    CA.showScreen('play'); CA.startController(ReviewMode(rec));
  };
  CA.routes.analysis = () => {
    const start = CA.analysisStart || { fen: START_FEN, moves: [] }; CA.analysisStart = null;
    CA.showScreen('play'); CA.startController(AnalysisMode(start));
  };
  CA.routes.editor = () => { const f = CA.editorStart; CA.editorStart = null; CA.showScreen('play'); CA.startController(EditorMode(f)); };
  CA.routes.coords = () => { CA.showScreen('play'); CA.startController(CoordsMode()); };
})();
