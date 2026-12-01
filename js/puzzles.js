/* Chess Academy – puzzles: daily puzzle, rated puzzles, Puzzle Rush and themes. */
(function () {
  'use strict';
  const CA = window.CA;
  const { Chess, sqName } = window.ChessCore;
  const { $, esc, store, board, Sound, syncBoard, legalDests, renderBars, coachIcon, toast, other, colourName } = CA;
  const ALL = (window.PUZZLES || []).map(p => Object.assign({}, p, { line: p.moves.split(' '), themes: p.t.split(' ') }));
  const THEMES = { mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', fork: 'Forks', sacrifice: 'Sacrifices', promotion: 'Promotion', endgame: 'Endgames', material: 'Win material' };
  const stats = () => Object.assign({ rating: 800, solved: 0, attempts: 0, streak: 0, bestStreak: 0, rushBest: 0, seen: {} }, store.get('puzzleStats', {}));
  const saveStats = s => store.set('puzzleStats', s);
  const hashStr = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  function pick(target, avoid) {
    const s = stats();
    let pool = ALL.filter(p => !s.seen[p.id] && !(avoid && avoid.has(p.id)));
    if (!pool.length) pool = ALL.filter(p => !(avoid && avoid.has(p.id)));
    if (!pool.length) pool = ALL;
    pool.sort((a, b) => Math.abs(a.r - target) - Math.abs(b.r - target));
    const near = pool.slice(0, 8);
    return near[Math.floor(Math.random() * near.length)];
  }
  function daily() {
    if (!ALL.length) return null;
    const key = new Date().toDateString();
    const mid = ALL.filter(p => p.r >= 800 && p.r <= 1600);
    const pool = mid.length ? mid : ALL;
    return pool[hashStr(key) % pool.length];
  }

  /* ---------- one puzzle on the board ---------- */
  function PuzzleMode(cfg) {
    const P = { cfg, title: { daily: 'Daily puzzle', rated: 'Puzzles', rush: 'Puzzle Rush', theme: THEMES[cfg.theme] || 'Puzzles', single: 'Puzzle' }[cfg.mode], backRoute: '#/puzzles' };
    let timer = null, rushTimer = null;
    P.rush = cfg.mode === 'rush' ? { score: 0, strikes: 0, target: 600, end: 0, used: new Set(), over: false } : null;

    P.start = () => {
      if (P.rush) { P.rush.end = Date.now() + 180000; rushTimer = setInterval(P.rushTick, 250); }
      P.load(cfg.puzzle || P.next());
    };
    P.destroy = () => { clearTimeout(timer); clearInterval(rushTimer); };
    P.next = () => {
      if (cfg.mode === 'daily') return daily();
      if (cfg.mode === 'rush') return pick(P.rush.target, P.rush.used);
      if (cfg.mode === 'theme') {
        const s = stats(), list = ALL.filter(p => p.themes.includes(cfg.theme)).sort((a, b) => a.r - b.r);
        return list.find(p => !s.seen[p.id] && p.id !== (P.p && P.p.id)) || list[Math.floor(Math.random() * list.length)];
      }
      return pick(stats().rating, P.p ? new Set([P.p.id]) : null);
    };
    P.load = p => {
      clearTimeout(timer);
      if (!p) { toast('No puzzles found.'); return; }
      P.p = p; P.game = new Chess(p.fen); P.step = 0; P.failed = false; P.state = 'intro'; P.msg = null; P.hinted = false; P.result = null;
      P.solver = other(P.game.turn);
      if (P.rush) P.rush.used.add(p.id);
      board.setOrientation(P.solver);
      syncBoard(P.game, { animate: false });
      renderBars(null, null);
      P.render();
      timer = setTimeout(() => { P.play(); P.state = 'solve'; P.render(); }, 650);
    };
    P.play = () => { const m = P.game.move(P.p.line[P.step++]); Sound.forMove(m, P.game); syncBoard(P.game); return m; };
    P.canPick = pc => P.state === 'solve' && (pc === pc.toUpperCase() ? 'w' : 'b') === P.solver && P.game.turn === P.solver;
    P.dests = sq => legalDests(P.game, sq);
    P.userMove = (from, to, promo) => {
      if (P.state !== 'solve') return;
      const want = P.p.line[P.step];
      const got = P.game.find({ from, to, promotion: promo });
      if (!got) { syncBoard(P.game); return; }
      const uci = sqName(got.from) + sqName(got.to) + (got.promo || '');
      const isLast = P.step === P.p.line.length - 1;
      let ok = uci === want;
      if (!ok && P.p.themes.includes('mate')) { P.game.makeMove(got); ok = P.game.isCheckmate(); P.game.unmakeMove(); } // any mate is fine
      if (!ok) {
        Sound.play('bad'); board.shake(); syncBoard(P.game);
        if (!P.failed) { P.failed = true; P.record(false); }
        if (P.rush) { P.rush.strikes++; P.msg = 'Not that one!'; P.render(); if (P.rush.strikes >= 3) P.endRush(); else timer = setTimeout(() => P.load(P.next()), 700); return; }
        P.msg = 'That’s not it. Try again, or tap Solution.'; P.render(); return;
      }
      P.msg = null;
      const m = P.game.move(uci); P.step++; Sound.forMove(m, P.game); syncBoard(P.game);
      if (isLast || P.step >= P.p.line.length || (ok && uci !== want)) { P.solved(); return; }
      P.state = 'wait'; P.msg = 'Good move! Keep going…'; P.render();
      timer = setTimeout(() => { P.play(); P.state = 'solve'; P.render(); }, 500);
    };
    P.solved = () => {
      P.state = 'done'; P.result = P.failed ? 'retried' : 'solved';
      if (!P.failed) P.record(true);
      Sound.play('good'); board.flash(P.failed ? 'Solved' : 'Correct!');
      if (cfg.mode === 'daily') store.set('dailySolved', new Date().toDateString());
      if (P.rush) { P.rush.score++; P.rush.target += 60; P.render(); timer = setTimeout(() => P.load(P.next()), 600); return; }
      P.render();
    };
    // rating update on the first result only
    P.record = ok => {
      if (P.p.counted) return; P.p.counted = true;
      const s = stats();
      s.attempts++; s.seen[P.p.id] = ok ? 1 : 0;
      if (ok) { s.solved++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); } else s.streak = 0;
      if (cfg.mode !== 'rush') {
        const k = s.attempts < 20 ? 48 : 24, exp = 1 / (1 + Math.pow(10, (P.p.r - s.rating) / 400));
        P.delta = Math.round(k * ((ok ? 1 : 0) - exp)); s.rating = Math.max(400, s.rating + P.delta);
      }
      saveStats(s);
    };
    P.hint = () => {
      if (P.state !== 'solve') return;
      if (!P.failed) { P.failed = true; P.record(false); }
      const want = P.p.line[P.step]; board.clearArrows(); board.select(want.slice(0, 2));
      P.msg = 'Hint: move the highlighted piece.'; P.render();
    };
    P.solution = () => {
      if (P.state === 'done') return;
      if (!P.failed) { P.failed = true; P.record(false); }
      P.state = 'show'; P.render();
      const stepOn = () => {
        if (P.step >= P.p.line.length) { P.state = 'done'; P.result = 'shown'; P.render(); return; }
        const u = P.p.line[P.step]; if (P.game.turn === P.solver) board.arrow(u.slice(0, 2), u.slice(2, 4));
        timer = setTimeout(() => { P.play(); stepOn(); }, 700);
      };
      stepOn();
    };
    P.rushTick = () => {
      if (!P.rush || P.rush.over) return;
      const left = P.rush.end - Date.now();
      const el = $('rushTime'); if (el) el.textContent = CA.fmtClock(left);
      if (left <= 0) P.endRush();
    };
    P.endRush = () => {
      if (P.rush.over) return;
      P.rush.over = true; clearInterval(rushTimer); clearTimeout(timer); P.state = 'done';
      const s = stats(); const best = s.rushBest || 0; if (P.rush.score > best) { s.rushBest = P.rush.score; saveStats(s); }
      Sound.play(P.rush.score > best ? 'win' : 'good');
      P.render();
      CA.modal('Puzzle Rush over', `<p>You solved <b>${P.rush.score}</b> puzzle${P.rush.score === 1 ? '' : 's'}.${P.rush.score > best ? ' That’s a new best score!' : ` Your best is ${best}.`}</p>`, [{ label: 'Puzzles', value: 'hub' }, { label: 'Play again', value: 'again', gold: true }])
        .then(v => { if (v === 'again') { CA.startController(PuzzleMode({ mode: 'rush' })); } else if (v === 'hub') location.hash = '#/puzzles'; });
    };
    P.render = () => {
      const s = stats(), p = P.p;
      const who = colourName(P.solver);
      let status;
      if (P.state === 'intro') status = `<p class="muted">Watch your opponent’s move…</p>`;
      else if (P.state === 'solve') status = `<p class="prompt">Find the best move for ${who}.</p>`;
      else if (P.state === 'wait') status = `<p class="ok">Good move! Keep going…</p>`;
      else if (P.state === 'show') status = '<p class="muted">Here’s the solution…</p>';
      else status = P.result === 'solved' ? `<p class="ok">Correct!${P.delta ? ` Rating ${P.delta > 0 ? '+' : ''}${P.delta}` : ''}</p>` : P.result === 'retried' ? '<p class="ok">Solved – but not first time.</p>' : '<p class="muted">That was the solution.</p>';
      if (P.msg && P.state !== 'wait') status += `<p class="${P.msg.startsWith('Hint') ? 'muted' : 'err'}">${esc(P.msg)}</p>`;
      const themes = P.state === 'done' ? `<div class="tags">${p.themes.filter(t => THEMES[t]).map(t => `<a class="tag" href="#/puzzles/theme/${t}">${THEMES[t]}</a>`).join('')}</div>` : '';
      const hud = P.rush ? `<div class="card c-coach"><div class="rush-hud"><div><span class="muted small">Score</span><div class="big-num">${P.rush.score}</div></div><div class="strikes" aria-label="${P.rush.strikes} strikes">${'✕'.repeat(P.rush.strikes)}<span class="muted">${'○'.repeat(3 - P.rush.strikes)}</span></div><div style="text-align:right"><span class="muted small">Time</span><div class="big-num" id="rushTime">3:00</div></div></div></div>` : '';
      $('side').innerHTML = `${hud}
        <div class="card c-info"><h3>${P.rush ? 'Puzzle Rush' : cfg.mode === 'daily' ? 'Daily puzzle' : 'Puzzle'} <span class="muted small">#${p.id}</span></h3>
          <div class="tags"><span class="tag ${P.solver}">You play ${who}</span><span class="tag">Rating ${p.r}</span>${!P.rush ? `<span class="tag">Your rating ${s.rating}</span>` : ''}</div>${themes}</div>
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text">${status}</div></div></div>
        <div class="tools c-tools">
          ${P.rush ? `<button class="btn" data-do="end">Finish</button>` : `<button class="btn" data-do="hint" ${P.state !== 'solve' ? 'disabled' : ''}>💡 Hint</button><button class="btn" data-do="solution" ${P.state === 'done' || P.state === 'show' ? 'disabled' : ''}>Solution</button>`}
          ${!P.rush && P.state === 'done' ? `${cfg.mode !== 'daily' ? '<button class="btn gold" data-do="next">Next puzzle →</button>' : '<a class="btn gold" href="#/puzzles/rated">More puzzles →</a>'}<button class="btn" data-do="analyse">Analyse</button>` : ''}
          <button class="btn" data-do="flip">⇅ Flip</button>
        </div>
        ${!P.rush ? `<div class="card c-tips"><div class="stats-grid" style="grid-template-columns:repeat(3,1fr);margin:0"><div class="stat"><span class="stat-v">${s.rating}</span><span class="stat-l">Rating</span></div><div class="stat"><span class="stat-v">${s.solved}</span><span class="stat-l">Solved</span></div><div class="stat"><span class="stat-v">${s.streak}</span><span class="stat-l">Streak</span></div></div></div>` : ''}`;
      if (P.rush) P.rushTick();
    };
    P.onAction = a => {
      if (a === 'hint') P.hint();
      else if (a === 'solution') P.solution();
      else if (a === 'next') P.load(P.next());
      else if (a === 'flip') CA.board.setOrientation(other(CA.board.orientation));
      else if (a === 'end') P.endRush();
      else if (a === 'analyse') { CA.analysisStart = { fen: P.p.fen, moves: P.p.line.slice(0, P.step) }; location.hash = '#/analysis'; }
    };
    return P;
  }

  /* ---------- hub ---------- */
  function renderHub() {
    const s = stats(), d = daily();
    const dailyDone = store.get('dailySolved', '') === new Date().toDateString();
    const counts = {}; for (const p of ALL) for (const t of p.themes) counts[t] = (counts[t] || 0) + 1;
    CA.setPage('Puzzles', ALL.length ? `
      <p class="list-intro">${ALL.length} puzzles, each with one clear winning idea. Every puzzle was found and checked by Chess Academy’s own engine.</p>
      <div class="pz-grid">
        <a class="pz-card" href="#/puzzles/daily"><span>🧩 Today</span><b>Daily puzzle</b><span>${dailyDone ? 'Solved ✓ – come back tomorrow' : d ? `Rating ${d.r}` : ''}</span></a>
        <a class="pz-card" href="#/puzzles/rated"><span>📈 Rated</span><b>Puzzles</b><span>Your rating: <b style="font-size:inherit;color:var(--gold2)">${s.rating}</b> · ${s.solved} solved · best streak ${s.bestStreak}</span></a>
        <a class="pz-card" href="#/puzzles/rush"><span>⏱️ 3 minutes · 3 strikes</span><b>Puzzle Rush</b><span>${s.rushBest ? `Best score: ${s.rushBest}` : 'Solve as many as you can'}</span></a>
      </div>
      <h3 class="group-title">Practise a theme</h3>
      <div class="chips">${Object.keys(THEMES).filter(t => counts[t]).map(t => `<a class="chip" href="#/puzzles/theme/${t}">${THEMES[t]} <span class="muted">${counts[t]}</span></a>`).join('')}</div>`
      : '<p class="muted">No puzzles are installed.</p>', '#/');
  }

  CA.routes.puzzles = (mode, extra) => {
    if (!mode) { renderHub(); return; }
    if (!ALL.length) { location.hash = '#/'; return; }
    const cfg = { mode };
    if (mode === 'theme') cfg.theme = extra;
    if (mode === 'id') { cfg.mode = 'single'; cfg.puzzle = ALL.find(p => String(p.id) === extra); }
    CA.store.set('last', mode === 'rush' ? CA.store.get('last', null) : { route: '#/puzzles/' + (mode === 'daily' ? 'rated' : mode) + (extra ? '/' + extra : ''), name: 'Puzzles' });
    CA.showScreen('play');
    CA.startController(PuzzleMode(cfg));
  };
  CA.Puzzles = { ALL, THEMES, stats };
})();
