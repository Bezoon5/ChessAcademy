/* Chess Academy – app core: screens, lessons, games, settings.
   Feature modules (history.js, puzzles.js, analysis.js) plug in through window.CA. */
(function () {
  'use strict';
  const { Chess, START_FEN, sqName } = window.ChessCore;
  const { OPENINGS, ENDGAMES } = window.Lessons;
  const COURSE = window.Lessons.COURSE || [], TACTICS = window.Lessons.TACTICS || [];
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const other = c => (c === 'w' ? 'b' : 'w');
  const colourName = c => (c === 'w' ? 'White' : 'Black');
  const DAY = 86400000;

  /* ================= storage ================= */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('ca.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ca.' + k, JSON.stringify(v)); } catch (e) { } }
  };
  const settings = Object.assign({
    theme: 'walnut', pieces: 'classic', sound: true, haptics: true, dots: true, coords: true, letters: false, animate: true,
    premove: true, confirm: false, autoFlip: false, name: '', level: 2, cpuColour: 'w', hostColour: 'r',
    tcLocal: 'none', tcOnline: 'none', tcCpu: 'none', whiteName: '', blackName: '', cpuName: ''
  }, store.get('settings', {}));
  const progress = Object.assign({ lessons: {}, endgames: {}, tactics: {}, course: {} }, store.get('progress', {}));
  for (const k of ['lessons', 'endgames', 'tactics', 'course']) progress[k] = progress[k] || {};
  const saveSettings = () => store.set('settings', settings);
  const saveProgress = () => store.set('progress', progress);
  window.Pieces.style = settings.pieces;

  /* ================= sound & haptics ================= */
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
        if (kind === 'move') this.tone(420, 0.07, 'triangle', 0.12, 0, 210);
        else if (kind === 'capture') { this.tone(300, 0.06, 'square', 0.05, 0, 150); this.tone(220, 0.08, 'triangle', 0.1, 0.04, 120); }
        else if (kind === 'check') { this.tone(740, 0.09, 'triangle', 0.09); this.tone(988, 0.12, 'triangle', 0.07, 0.07); }
        else if (kind === 'good') [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 'sine', 0.08, i * 0.08));
        else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.08, i * 0.1));
        else if (kind === 'bad') this.tone(170, 0.16, 'sawtooth', 0.04, 0, 130);
        else if (kind === 'notify') { this.tone(880, 0.1, 'sine', 0.07); this.tone(660, 0.14, 'sine', 0.06, 0.1); }
        else if (kind === 'tick') this.tone(1200, 0.03, 'square', 0.02);
      } catch (e) { }
    },
    forMove(m, game) {
      if (game && game.inCheck()) this.play('check'); else this.play(m.captured ? 'capture' : 'move');
      if (settings.haptics && navigator.vibrate) { try { navigator.vibrate(m.captured ? 22 : 12); } catch (e) { } }
      announce(m, game);
    }
  };

  // screen-reader announcements
  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  function announce(m, game) {
    const el = $('announcer'); if (!el || !m) return;
    let t;
    if (m.flags === 'k') t = `${colourName(m.color)} castles kingside`;
    else if (m.flags === 'q') t = `${colourName(m.color)} castles queenside`;
    else t = `${colourName(m.color)} ${PIECE_NAMES[m.piece.toLowerCase()]} ${m.captured ? 'takes ' + PIECE_NAMES[m.captured.toLowerCase()] + ' on' : 'to'} ${m.toSq}${m.promo ? ', promotes to ' + PIECE_NAMES[m.promo] : ''}`;
    if (game && game.isCheckmate()) t += ', checkmate'; else if (game && game.inCheck()) t += ', check';
    el.textContent = t;
  }

  /* ================= engine (runs in a Web Worker) ================= */
  const Engine = {
    worker: null, seq: 0, pending: new Map(),
    ask(game, opts) {
      if (!this.worker) {
        this.worker = new Worker('js/engine.js');
        this.worker.onmessage = e => { const f = this.pending.get(e.data.id); if (f) { this.pending.delete(e.data.id); f(e.data); } };
      }
      const id = ++this.seq;
      const hist = [];
      if (game.history) {
        const tmp = new Chess(game.startFen);
        for (const m of game.history()) { hist.push(tmp.fen()); tmp.move(m.uci); }
      }
      const fen = typeof game === 'string' ? game : game.fen();
      return new Promise(res => { this.pending.set(id, res); this.worker.postMessage(Object.assign({ id, fen, history: hist.slice(-50) }, opts)); });
    },
    stop() { if (this.worker) { this.worker.terminate(); this.worker = null; } for (const f of this.pending.values()) f({ best: null, stopped: true }); this.pending.clear(); }
  };
  const LEVELS = [
    { n: 1, name: 'Beginner', desc: 'Just learning the moves. Makes plenty of mistakes.', elo: 600 },
    { n: 2, name: 'Casual', desc: 'Knows the basics but misses tactics.', elo: 900 },
    { n: 3, name: 'Improver', desc: 'Spots simple tactics. A fair fight.', elo: 1200 },
    { n: 4, name: 'Club player', desc: 'Thinks ahead. You’ll need a plan.', elo: 1500 },
    { n: 5, name: 'Expert', desc: 'Takes its time and punishes errors.', elo: 1800 }
  ];
  const TCS = [['none', 'No clock'], ['1+0', '1 min'], ['3+0', '3 min'], ['3+2', '3 min + 2s'], ['5+0', '5 min'], ['5+3', '5 min + 3s'], ['10+0', '10 min'], ['15+10', '15 min + 10s'], ['30+0', '30 min']];
  const parseTC = v => { if (!v || v === 'none') return null; const [b, i] = v.split('+').map(Number); return { base: b * 60, inc: i || 0, label: v }; };

  /* ================= board ================= */
  let current = null; // the active controller
  const board = new window.Board($('board'), {
    getDests: sq => (current && current.dests ? current.dests(sq) : []),
    canPick: (p, sq) => !!(current && current.canPick && current.canPick(p, sq)),
    onMove: (f, t, promo) => current && current.userMove && current.userMove(f, t, promo),
    onEmpty: sq => current && current.onEmptyClick && current.onEmptyClick(sq)
  });
  function legalDests(game, sq) { return game.moves({ square: sq }).map(m => m.toSq); }
  function syncBoard(game, opts) {
    board.setPosition(game.board, opts);
    const h = game.history ? game.history() : [], last = h[h.length - 1];
    const ks = game.inCheck() ? sqName(game.kingSquare(game.turn)) : null;
    board.setMarks(last ? { from: last.fromSq, to: last.toSq } : null, ks);
    board.clearArrows();
  }
  function applySettings() {
    window.Pieces.style = settings.pieces;
    const b = $('board');
    b.className = 'board theme-' + settings.theme + (settings.animate ? ' animate' : '') + (settings.coords ? '' : ' no-coords') + (settings.letters ? ' letters' : '') + (current && current.blind ? ' blind' : '');
    document.querySelectorAll('.mini-board').forEach(m => { m.className = 'mini-board theme-' + settings.theme; });
    board.showDots = settings.dots;
    board.redraw();
  }

  /* ================= helpers ================= */
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }
  const CA_last = {};
  function modal(title, bodyHTML, buttons, onOpen) {
    return new Promise(resolve => {
      if (modal.close) modal.close(null);
      $('modalTitle').textContent = title;
      $('modalBody').innerHTML = bodyHTML || '';
      const row = $('modalBtns'); row.innerHTML = '';
      const finish = v => {
        for (const k of Object.keys(CA_last)) delete CA_last[k];
        $('modalBody').querySelectorAll('input[id],textarea[id],select[id]').forEach(i => { CA_last[i.id] = i.type === 'checkbox' ? i.checked : i.value; });
        $('modal').hidden = true; modal.close = null; resolve(v);
      };
      (buttons || [{ label: 'OK', value: true, gold: true }]).forEach(b => {
        const el = document.createElement('button');
        el.className = 'btn' + (b.gold ? ' gold' : ''); el.textContent = b.label;
        el.onclick = () => finish(b.value);
        row.appendChild(el);
      });
      $('modal').hidden = false;
      modal.close = v => { if (!$('modal').hidden) finish(v); };
      if (onOpen) onOpen();
    });
  }
  function miniBoard(fen, orientation) {
    let g; try { g = new Chess(fen); } catch (e) { return ''; }
    let h = '';
    for (let c = 0; c < 64; c++) {
      const i = orientation === 'b' ? 63 - c : c, p = g.board[i];
      h += `<i class="${((i & 7) + (i >> 3)) % 2 ? 'd' : 'l'}">${p ? window.Pieces.pieceSVG(p) : ''}</i>`;
    }
    return `<span class="mini-board theme-${settings.theme}" aria-hidden="true">${h}</span>`;
  }
  function lessonEndFen(l) { const g = new Chess(l.fen); if (l.moves) for (const [san] of l.moves) g.move(san); return g.fen(); }
  function fmtClock(ms) {
    ms = Math.max(0, ms);
    if (ms < 10000) return (ms / 1000).toFixed(1);
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function capturedHTML(game, colour) {
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, vals = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
    for (const p of game.board) if (p && p.toLowerCase() !== 'k') count[p === p.toUpperCase() ? 'w' : 'b'][p.toLowerCase()]++;
    const opp = other(colour);
    let html = ''; const mat = { w: 0, b: 0 };
    for (const t of 'qrbnp') { mat.w += count.w[t] * vals[t]; mat.b += count.b[t] * vals[t]; }
    for (const t of 'pnbrq') { const missing = Math.max(0, start[t] - count[opp][t]); for (let i = 0; i < missing; i++) html += window.Pieces.pieceSVG(opp === 'w' ? t.toUpperCase() : t, 'classic'); }
    const adv = mat[colour] - mat[opp];
    return `<span class="captured">${html}</span>${adv > 0 ? `<span class="adv">+${adv}</span>` : ''}`;
  }
  function renderBars(top, bottom) {
    const bar = (info, which) => info ? `<span class="avatar ${info.colour}">${esc((info.name || '?')[0].toUpperCase())}</span><span class="pname">${esc(info.name)}</span>${info.game ? capturedHTML(info.game, info.colour) : ''}<span class="bar-right">${info.thinking ? '<span class="thinking">thinking…</span>' : info.turn && !info.clock ? '<span class="turn-dot" title="To move"></span>' : ''}${info.clock ? `<span class="clock" id="clock-${which}" data-side="${info.colour}">--:--</span>` : ''}</span><span class="react" id="react-${which}"></span>` : '';
    $('pbarTop').innerHTML = bar(top, 'top');
    $('pbarBottom').innerHTML = bar(bottom, 'bottom');
  }
  function movesListHTML(game, curPly, marks) {
    const h = game.history();
    if (!h.length) return '<div class="moves"><span class="empty">No moves yet.</span></div>';
    let n = Number(game.startFen.split(' ')[5] || 1), out = '';
    if (game.startFen.split(' ')[1] === 'b') out += `<span class="n">${n}.</span><span></span>`;
    for (let i = 0; i < h.length; i++) {
      const isWhite = h[i].color === 'w';
      if (isWhite) out += `<span class="n">${n}.</span>`;
      const mk = marks && marks[i] ? marks[i] : null;
      out += `<button data-ply="${i + 1}" class="${curPly === i + 1 ? 'cur' : ''}${mk ? ' mk-' + mk.cls : ''}">${esc(h[i].san)}${mk && mk.sym ? `<sup>${mk.sym}</sup>` : ''}</button>`;
      if (!isWhite) n++;
    }
    return `<div class="moves" id="movesList">${out}</div>`;
  }
  function scrollMoves() {
    const m = $('movesList'); if (!m) return; const c = m.querySelector('.cur');
    if (!c) { m.scrollTop = m.scrollHeight; return; }
    const top = c.offsetTop - m.offsetTop;
    if (top < m.scrollTop || top > m.scrollTop + m.clientHeight - c.offsetHeight) m.scrollTop = top - m.clientHeight / 2;
  }
  function coachIcon() { return `<span class="coach-icon">${window.Pieces.pieceSVG('N', 'classic')}</span>`; }
  function plyLabel(game, m) {
    const h = game.history(), idx = h.indexOf(m);
    const startFull = Number(game.startFen.split(' ')[5] || 1), blackFirst = game.startFen.split(' ')[1] === 'b';
    const num = startFull + Math.floor((idx + (blackFirst ? 1 : 0)) / 2);
    return m.color === 'w' ? `${num}. ${m.san}` : `${num}… ${m.san}`;
  }
  function tcOptions(sel, value) { sel.innerHTML = TCS.map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`).join(''); }
  function refreshNames() {
    const H = window.CA.History; if (!H) return;
    $('playerNames').innerHTML = H.Players.allNames().map(n => `<option value="${esc(n)}">`).join('');
  }

  /* ================= lesson kinds ================= */
  const myLines = () => store.get('mylines', []);
  const allOpenings = () => OPENINGS.concat(myLines());
  const KINDS = {
    opening: { list: allOpenings, prog: 'lessons', route: 'lesson', back: '#/openings' },
    endgame: { list: () => ENDGAMES, prog: 'endgames', route: 'endgame', back: '#/endgames' },
    tactic: { list: () => TACTICS, prog: 'tactics', route: 'tactic', back: '#/tactics' },
    course: { list: () => COURSE, prog: 'course', route: 'course', back: '#/course' }
  };
  const recOf = (kind, id) => progress[KINDS[kind].prog][id] || {};
  function setRec(kind, id, patch) { const p = progress[KINDS[kind].prog]; p[id] = Object.assign(p[id] || {}, patch); saveProgress(); }
  function nextLesson(kind, lesson) { const l = KINDS[kind].list(); return l[l.findIndex(x => x.id === lesson.id) + 1] || null; }
  const SRS_STEPS = [1, 3, 7, 14, 30, 60, 120];
  function dueOpenings() { const now = Date.now(); return allOpenings().filter(l => { const r = progress.lessons[l.id]; return r && r.learned && (r.due || 0) <= now; }); }

  /* ================= LESSON (openings, guided endgames, tactics, course) ================= */
  function LessonMode(lesson, kind, startMode) {
    const L = { kind, lesson, mode: startMode || 'learn', title: lesson.name, backRoute: KINDS[kind].back };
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
    L.playNext = silent => {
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
      if (want && got.from === want.from && got.to === want.to && (got.promo || '') === (want.promo || '')) { L.wrong = 0; L.feedback = null; L.playNext(); return; }
      L.wrong++;
      if (L.mode === 'practice') L.mistakes++;
      const san = L.game.decorate(got).san;
      L.feedback = L.mode === 'learn' ? `${san} isn’t the move in this line. Follow the green arrow.`
        : (L.wrong >= 2 ? `${san} isn’t the main line. Here’s a clue – follow the arrow.` : `${san} is legal, but it isn’t the main line. Try again.`);
      Sound.play('bad'); board.shake(); syncBoard(L.game); L.render();
    };
    L.finish = () => {
      L.done = true;
      const perfect = L.mode === 'practice' && L.mistakes === 0 && !L.hinted;
      const rec = recOf(kind, lesson.id);
      const patch = { learned: true };
      if (kind === 'course') patch.done = true;
      if (L.mode === 'practice') {
        patch.practised = true;
        if (perfect) patch.mastered = true;
        if (kind === 'opening') {
          const idx = perfect ? Math.min(SRS_STEPS.length - 1, (rec.srsStep == null ? -1 : rec.srsStep) + 1) : 0;
          patch.srsStep = idx; patch.due = Date.now() + SRS_STEPS[idx] * DAY;
        }
      } else if (kind === 'opening' && !rec.learned) patch.due = Date.now();
      setRec(kind, lesson.id, patch);
      if (L.mode !== 'watch') { Sound.play('good'); board.flash(perfect ? 'Perfect!' : 'Well done!'); }
      L.render();
    };
    L.back = () => { if (L.ply > 0) { L.game.undo(); L.ply--; L.done = false; const h = L.game.history(); L.note = h.length ? { m: h[h.length - 1], why: lesson.moves[L.ply - 1][1] } : null; syncBoard(L.game); L.render(); } };
    L.forward = () => { if (L.ply < total) L.playNext(); };
    L.hint = () => { if (!L.userTurn()) return; L.hinted = true; L.wrong = Math.max(L.wrong, 2); L.render(); };
    L.render = () => {
      const g = L.game, yourTurn = L.userTurn();
      const nextMove = L.ply < total ? lesson.moves[L.ply] : null;
      board.clearArrows();
      if (yourTurn && nextMove && (L.mode === 'learn' || L.wrong >= 2)) { const w = g.find(nextMove[0]); if (w) board.arrow(sqName(w.from), sqName(w.to)); }
      let coach = '';
      if (L.note) coach += `<p><span class="mv">${esc(plyLabel(g, L.note.m))}</span> ${L.note.m.color === lesson.side && L.mode !== 'watch' ? '<span class="ok">✓</span> ' : ''}${esc(L.note.why || '')}</p>`;
      else coach += `<p>${esc(lesson.summary || '')}</p>`;
      if (L.feedback) coach += `<p class="err">${esc(L.feedback)}</p>`;
      if (!L.done && L.mode !== 'watch') {
        if (yourTurn && L.mode === 'learn' && nextMove) coach += `<p><span class="prompt">Your move: play <span class="mv">${esc(g.decorate(g.find(nextMove[0])).san)}</span>.</span> ${esc(nextMove[1] || '')}</p>`;
        else if (yourTurn) coach += `<p class="prompt">Your move – find the main-line move${L.ply === 0 ? ' for ' + colourName(lesson.side) : ''}.</p>`;
        else coach += `<p class="muted">${colourName(g.turn)} is thinking…</p>`;
      }
      if (L.mode === 'watch' && L.ply < total) coach += '<p class="muted">Press ▶ to see the next move.</p>';
      const rec = recOf(kind, lesson.id);
      const tags = `<div class="tags">${lesson.eco ? `<span class="tag">${esc(lesson.eco)}</span>` : ''}<span class="tag ${lesson.side}">You play ${colourName(lesson.side)}</span>${lesson.level ? `<span class="tag">${esc(lesson.level)}</span>` : ''}${rec.mastered ? '<span class="badge star">★ Mastered</span>' : rec.learned ? '<span class="badge done">✓ Learned</span>' : ''}</div>`;
      let doneCard = '';
      if (L.done) {
        const nxt = nextLesson(kind, lesson);
        const perfect = L.mode === 'practice' && L.mistakes === 0 && !L.hinted;
        const step = SRS_STEPS[recOf(kind, lesson.id).srsStep || 0];
        const msg = L.mode === 'practice'
          ? (perfect ? 'No mistakes – you’ve mastered this line! ★' + (kind === 'opening' ? ` It will come back for review in ${step} day${step === 1 ? '' : 's'}.` : '') : `Finished with ${L.mistakes} mistake${L.mistakes === 1 ? '' : 's'}${L.hinted ? ' and a hint' : ''}. Try again for a perfect run.`)
          : (total > 3 ? 'You’ve played through the whole line. Now try it from memory.' : 'Lesson complete.');
        doneCard = `<div class="card done-card c-done"><h3>${perfect ? 'Mastered!' : 'Complete'}</h3><p class="sum">${esc(msg)}</p>${lesson.plan ? `<p><b>What next?</b> ${esc(lesson.plan)}</p>` : ''}
          <div class="btn-row">${(L.mode !== 'practice' || !perfect) && total > 2 ? `<button class="btn gold" data-do="practice">${L.mode === 'practice' ? 'Try again' : 'Practise from memory'}</button>` : ''}
          ${kind === 'opening' ? '<button class="btn" data-do="playon">Play on v computer</button><button class="btn" data-do="analyse">Analyse</button>' : ''}
          ${nxt ? `<a class="btn ${total <= 2 ? 'gold' : ''}" href="#/${KINDS[kind].route}/${nxt.id}">Next: ${esc(nxt.name)}</a>` : ''}</div></div>`;
      }
      const showModes = total > 2;
      $('side').innerHTML = `
        <div class="card c-info"><h3>${esc(lesson.name)}</h3>${tags}${lesson.intro ? `<p class="sum" style="margin-top:8px">${esc(lesson.intro)}</p>` : ''}</div>
        ${showModes ? `<div class="seg c-mode" role="tablist" aria-label="Lesson mode"><button data-mode="learn" aria-pressed="${L.mode === 'learn'}">Learn</button><button data-mode="practice" aria-pressed="${L.mode === 'practice'}">Practise</button><button data-mode="watch" aria-pressed="${L.mode === 'watch'}">Watch</button></div>` : ''}
        ${doneCard}
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text">${coach}</div></div>
          <div class="progress"><span style="width:${Math.round(L.ply / total * 100)}%"></span></div><div class="muted small">Move ${L.ply} of ${total}${L.mode === 'practice' ? ` · Mistakes: ${L.mistakes}` : ''}</div></div>
        ${L.mode === 'watch'
          ? '<div class="nav-row c-tools"><button class="btn" data-do="first" aria-label="Start">«</button><button class="btn" data-do="back" aria-label="Back">◀</button><button class="btn gold" data-do="fwd" aria-label="Forward">▶</button></div>'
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
      else if (a === 'playon') startGame({ type: 'computer', userColour: lesson.side, level: settings.level, fen: L.game.startFen, moves: L.game.history().map(m => m.uci), from: location.hash, playerName: settings.cpuName || settings.name || 'You' });
      else if (a === 'analyse') { window.CA.analysisStart = { fen: L.game.startFen, moves: L.game.history().map(m => m.uci) }; location.hash = '#/analysis'; }
    };
    L.onMode = m => L.start(m);
    L.onPly = p => { if (L.mode === 'watch') { while (L.ply > p) L.back(); while (L.ply < p) L.playNext(true); } };
    L.keys = k => { if (L.mode === 'watch') { if (k === 'ArrowRight') L.forward(); if (k === 'ArrowLeft') L.back(); } };
    return L;
  }

  /* ================= CHALLENGE (beginner course: only your pieces move) ================= */
  function ChallengeMode(lesson) {
    const C = { lesson, title: lesson.name, backRoute: '#/course' };
    C.start = () => {
      C.game = new Chess(lesson.fen); C.moves = 0; C.done = false;
      board.setOrientation('w'); syncBoard(C.game, { animate: false }); renderBars(null, null); C.render();
    };
    C.canPick = p => !C.done && p === p.toUpperCase();
    C.dests = sq => legalDests(C.game, sq);
    C.userMove = (from, to, promo) => {
      const m = C.game.move({ from, to, promotion: promo });
      if (!m) { syncBoard(C.game); return; }
      C.moves++;
      C.game.turn = 'w'; C.game.ep = -1; // black never moves: hand the turn straight back
      Sound.forMove(m, null); syncBoard(C.game);
      const left = C.game.board.filter(p => p && p === p.toLowerCase()).length;
      const promoted = C.game.history().some(x => x.promo);
      if ((lesson.goal === 'captureAll' && left === 0) || (lesson.goal === 'promote' && promoted)) {
        C.done = true;
        const stars = C.moves <= lesson.par ? 3 : C.moves <= lesson.par + 2 ? 2 : 1;
        setRec('course', lesson.id, { done: true, learned: true, stars: Math.max(stars, recOf('course', lesson.id).stars || 0) });
        Sound.play('win'); board.flash('★'.repeat(stars));
      }
      C.render();
    };
    C.render = () => {
      const nxt = nextLesson('course', lesson), rec = recOf('course', lesson.id);
      const left = C.game.board.filter(p => p && p === p.toLowerCase()).length;
      const goal = lesson.goal === 'promote' ? 'Move the pawn all the way to the end of the board.' : `Capture ${left === 1 ? 'the last black piece' : 'all the black pieces'}. Try to do it in ${lesson.par} moves.`;
      $('side').innerHTML = `
        <div class="card c-info"><h3>${esc(lesson.name)}</h3><div class="tags"><span class="tag">First steps</span>${rec.stars ? `<span class="badge star">${'★'.repeat(rec.stars)}</span>` : ''}</div>${C.moves ? `<p class="sum" style="margin-top:8px">${esc(lesson.intro)}</p>` : ''}</div>
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text">${C.done
          ? `<p class="ok">Done in ${C.moves} move${C.moves === 1 ? '' : 's'}! ${C.moves <= lesson.par ? 'That’s the fewest possible – three stars.' : `Can you do it in ${lesson.par}?`}</p>`
          : `${C.moves === 0 ? `<p>${esc(lesson.intro)}</p>` : ''}<p><b>Goal:</b> ${esc(goal)}</p><p class="muted">Moves so far: ${C.moves}</p>`}</div></div></div>
        ${C.done ? `<div class="card done-card c-done"><div class="btn-row" style="margin-top:0"><button class="btn ${C.moves > lesson.par ? 'gold' : ''}" data-do="restart">Try again</button>${nxt ? `<a class="btn ${C.moves <= lesson.par ? 'gold' : ''}" href="#/course/${nxt.id}">Next: ${esc(nxt.name)}</a>` : '<a class="btn gold" href="#/course">Back to the course</a>'}</div></div>` : ''}
        <div class="tools c-tools"><button class="btn" data-do="restart">↺ Restart</button></div>`;
    };
    C.onAction = a => { if (a === 'restart') C.start(); };
    return C;
  }

  /* ================= DRILL (reach a goal against the computer) ================= */
  function DrillMode(lesson, kind) {
    const D = { lesson, title: lesson.name, backRoute: KINDS[kind].back };
    const side = lesson.side;
    let token = 0;
    const GOALS = { mate: `Checkmate the ${side === 'w' ? 'black' : 'white'} king.`, capture: 'Win the pawn before it becomes a queen.', promote: 'Promote your pawn to a queen.', hold: `Stop the pawn from queening for ${lesson.holdMoves || 25} moves.` };
    D.start = () => {
      token++;
      D.game = new Chess(lesson.fen);
      D.result = null; D.thinking = false; D.tips = 1; D.userMoves = 0; D.engineMoves = 0; D.msg = null;
      board.setOrientation(side); syncBoard(D.game, { animate: false });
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
        if (promotedBy(other(side))) fail = 'The pawn became a queen. Try again!';
        else if (st.over && st.reason === 'stalemate') fail = 'Stalemate! Careful not to leave the king without moves.';
        else if (!pawns(other(side))) win = true;
      } else if (lesson.goal === 'hold') {
        if (promotedBy(other(side)) || (st.reason === 'checkmate' && st.winner !== side)) fail = 'The pawn queened. Remember to keep the opposition.';
        else if (st.over || !pawns(other(side)) || D.engineMoves >= (lesson.holdMoves || 25)) win = true;
      }
      if (win) {
        D.result = 'win'; setRec(kind, lesson.id, { learned: true, mastered: true, done: true });
        Sound.play('win'); board.flash(lesson.goal === 'mate' ? 'Checkmate!' : 'Success!');
      } else if (fail) { D.result = 'fail'; D.msg = fail; Sound.play('bad'); }
      return !!(win || fail);
    };
    D.hint = () => {
      if (D.result || D.thinking || D.game.turn !== side) return;
      const my = token; D.msg = 'Thinking about a good move…'; D.render();
      Engine.ask(D.game, { time: 1200 }).then(r => { if (my !== token || !r.best) return; D.msg = 'Try the move shown by the arrow.'; D.render(); board.arrow(r.best.slice(0, 2), r.best.slice(2, 4)); });
    };
    D.undo = () => {
      if (D.thinking) { token++; Engine.stop(); D.thinking = false; }
      const g = D.game; if (!g.history().length) return;
      g.undo(); while (g.history().length && g.turn !== side) g.undo();
      if (g.turn !== side) { D.start(); return; }
      D.result = null; D.msg = null; D.userMoves = Math.max(0, D.userMoves - 1);
      syncBoard(g); D.render();
    };
    D.render = () => {
      const g = D.game, rec = recOf(kind, lesson.id);
      const tips = (lesson.tips || []).slice(0, D.tips).map(t => `<li>${esc(t)}</li>`).join('');
      let status;
      if (D.result === 'win') status = `<p class="ok">You did it! ${lesson.goal === 'mate' ? 'Checkmate.' : lesson.goal === 'hold' ? 'You held the draw.' : 'Goal complete.'}</p>`;
      else if (D.result === 'fail') status = `<p class="err">${esc(D.msg)}</p>`;
      else status = `<p class="prompt">${D.thinking ? 'The computer is thinking…' : 'Your move.'}</p>${D.msg ? `<p class="muted">${esc(D.msg)}</p>` : ''}`;
      const nxt = nextLesson(kind, lesson);
      renderBars({ name: 'Computer', colour: other(side), thinking: D.thinking }, { name: 'You', colour: side, turn: !D.result && g.turn === side && !D.thinking });
      $('side').innerHTML = `
        <div class="card c-info"><h3>${esc(lesson.name)}</h3><div class="tags"><span class="tag ${side}">You play ${colourName(side)}</span>${lesson.level ? `<span class="tag">${esc(lesson.level)}</span>` : ''}${rec.mastered ? '<span class="badge done">✓ Done</span>' : ''}</div><p class="sum" style="margin-top:8px">${esc(lesson.summary)}</p></div>
        <div class="card c-coach"><div class="coach">${coachIcon()}<div class="coach-text"><p><b>Goal:</b> ${esc(GOALS[lesson.goal])}${lesson.maxMoves ? ' (in one move)' : ''}</p>${status}</div></div></div>
        ${D.result ? `<div class="card c-done ${D.result === 'win' ? 'done-card' : ''}"><div class="btn-row" style="margin-top:0"><button class="btn gold" data-do="restart">${D.result === 'win' ? 'Play it again' : 'Try again'}</button>${D.result === 'fail' ? '<button class="btn" data-do="undo">↶ Take back</button>' : ''}${nxt ? `<a class="btn" href="#/${KINDS[kind].route}/${nxt.id}">Next: ${esc(nxt.name)}</a>` : ''}</div></div>` : ''}
        <div class="tools c-tools"><button class="btn" data-do="hint">💡 Hint</button><button class="btn" data-do="undo">↶ Undo</button><button class="btn" data-do="restart">↺ Restart</button></div>
        ${tips ? `<div class="card c-tips"><b>Coach’s tips</b><ol class="tips">${tips}</ol>${D.tips < lesson.tips.length ? '<button class="btn small" data-do="tip">Another tip</button>' : ''}</div>` : ''}
        <div class="card c-moves">${movesListHTML(g, g.history().length)}</div>`;
      scrollMoves();
    };
    D.onAction = a => { if (a === 'restart') D.start(); else if (a === 'hint') D.hint(); else if (a === 'undo') D.undo(); else if (a === 'tip') { D.tips++; D.render(); } };
    return D;
  }

  /* ================= GAME (computer, pass-and-play, two phones, watching) ================= */
  function GameMode(cfg) {
    const titles = { computer: 'Play the computer', local: 'Pass and play', online: 'Two phones', watch: 'Watching' };
    const G = { cfg, title: titles[cfg.type], backRoute: cfg.from || (cfg.type === 'computer' ? '#/computer' : '#/friend') };
    let token = 0, ticker = null;
    G.view = null;

    G.names = () => {
      if (cfg.type === 'computer') {
        const me = { name: cfg.playerName || 'You' }, cpu = { name: `Computer (level ${cfg.level})`, computer: true, level: cfg.level };
        return G.my === 'w' ? { w: me, b: cpu } : { w: cpu, b: me };
      }
      if (cfg.type === 'local' || cfg.type === 'watch') return { w: { name: cfg.white || 'White' }, b: { name: cfg.black || 'Black' } };
      const me = { name: settings.name || 'Me' }, opp = { name: Online.oppName || 'Opponent' };
      return G.my === 'w' ? { w: me, b: opp } : { w: opp, b: me };
    };

    G.start = () => {
      token++;
      G.game = new Chess(cfg.fen || START_FEN);
      for (const u of cfg.moves || []) G.game.move(u);
      G.over = null; G.thinking = false; G.view = null; G.pre = null; G.pending = null; G.recordId = null;
      G.my = cfg.userColour; G.startedAt = Date.now(); G.blind = false;
      G.tc = cfg.tc || null;
      G.clock = G.tc ? { w: G.tc.base * 1000, b: G.tc.base * 1000, running: null, last: 0 } : null;
      if (cfg.clock && G.clock) Object.assign(G.clock, cfg.clock, { last: Date.now() });
      board.setOrientation(cfg.type === 'local' ? (settings.autoFlip ? G.game.turn : 'w') : cfg.type === 'watch' ? 'w' : G.my);
      applySettings();
      syncBoard(G.game, { animate: false });
      clearInterval(ticker); ticker = setInterval(G.tick, 200);
      $('confirmBar').hidden = true;
      G.render();
      if (cfg.type === 'computer' && G.game.turn !== G.my) G.reply();
    };
    G.destroy = () => { token++; Engine.stop(); clearInterval(ticker); $('confirmBar').hidden = true; board.setPremove(null); };

    // ----- clocks
    G.clockLeft = side => { const c = G.clock; if (!c) return 0; return c[side] - (c.running === side ? Date.now() - c.last : 0); };
    G.switchClock = (mover, remoteLeft) => {
      const c = G.clock; if (!c || G.over) return;
      const now = Date.now();
      const wasRunning = c.running === mover;
      if (remoteLeft != null) c[mover] = remoteLeft;
      else if (wasRunning) c[mover] -= now - c.last;
      if (wasRunning && remoteLeft == null) c[mover] += G.tc.inc * 1000;
      c.running = G.game.history().length >= 1 ? G.game.turn : null; c.last = now;
    };
    G.tick = () => {
      if (!G.clock) return;
      for (const el of document.querySelectorAll('.pbar .clock')) {
        const side = el.dataset.side, left = G.clockLeft(side);
        el.textContent = fmtClock(left);
        el.classList.toggle('on', G.clock.running === side && !G.over);
        el.classList.toggle('low', left < 20000);
      }
      if (G.over) return;
      const r = G.clock.running;
      if (r && G.clockLeft(r) <= 0) {
        if (cfg.type === 'watch' || (cfg.type === 'online' && r !== G.my)) return; // the other phone reports its own flag
        G.flag(r);
      }
    };
    G.flag = side => {
      if (G.over) return;
      G.clock[side] = 0; G.clock.running = null;
      const winner = other(side);
      const pcs = G.game.board.filter(p => p && (winner === 'w' ? p === p.toUpperCase() : p === p.toLowerCase()) && p.toLowerCase() !== 'k');
      const canMate = pcs.some(p => 'pqr'.includes(p.toLowerCase())) || pcs.length >= 2;
      if (cfg.type === 'online' && side === G.my) Online.send({ t: 'flag' });
      token++; Engine.stop();
      if (canMate) G.finish({ over: true, result: winner === 'w' ? '1-0' : '0-1' }, { reason: 'time', winner, loser: side });
      else G.finish({ over: true, result: '1/2-1/2' }, { reason: 'time', drawNote: 'Time ran out, but the other side can’t checkmate, so it’s a draw.' });
      if (Online.host) Online.broadcastWatch();
    };

    // ----- moving
    G.live = () => G.view === null;
    G.canPick = p => {
      if (G.over || !G.live() || G.pending || cfg.type === 'watch') return false;
      const c = p === p.toUpperCase() ? 'w' : 'b';
      if (cfg.type === 'local') return c === G.game.turn;
      if (c !== G.my) return false;
      if (G.game.turn === G.my && !G.thinking) return cfg.type !== 'online' || Online.connected;
      return settings.premove; // premove while the opponent thinks
    };
    G.dests = sq => {
      if (cfg.type === 'local' || (G.game.turn === G.my && !G.thinking)) return legalDests(G.game, sq);
      const g = new Chess(G.game.fen()); g.turn = G.my; g.ep = -1; // premove: pretend it's our turn
      const from = window.ChessCore.sqIndex(sq);
      return g.pseudoMoves().filter(m => m.from === from).map(m => sqName(m.to));
    };
    G.onEmptyClick = () => { if (G.pre) { G.pre = null; board.setPremove(null); G.render(); } };

    G.userMove = (from, to, promo) => {
      if (cfg.type !== 'local' && (G.game.turn !== G.my || G.thinking)) { // premove
        G.pre = { from, to, promo }; syncBoard(G.game); board.setPremove(G.pre); G.render(); return;
      }
      const m = G.game.move({ from, to, promotion: promo });
      if (!m) { syncBoard(G.game); return; }
      if (settings.confirm) {
        G.pending = m; syncBoard(G.game); Sound.play('move');
        $('confirmBar').hidden = false; G.render(); return;
      }
      G.commit(m);
    };
    G.confirm = ok => {
      if (!G.pending) return;
      const m = G.pending; G.pending = null; $('confirmBar').hidden = true;
      if (!ok) { G.game.undo(); syncBoard(G.game); G.render(); return; }
      G.commit(m);
    };
    G.commit = m => {
      G.switchClock(m.color);
      if (cfg.type === 'online') Online.send({ t: 'move', uci: m.uci, n: G.game.history().length - 1, clock: G.clock ? G.clock[m.color] : null });
      G.afterMove(m);
      if (G.over) return;
      if (cfg.type === 'computer') G.reply();
      if (cfg.type === 'local' && settings.autoFlip) setTimeout(() => { if (G.live() && !G.pending) { board.setOrientation(G.game.turn); G.render(); } }, 450);
    };
    G.remoteMove = (uci, n, clock) => {
      if (n !== G.game.history().length) { Online.send({ t: 'need-sync' }); return; }
      const m = G.game.move(uci);
      if (!m) { Online.send({ t: 'need-sync' }); return; }
      if (!G.live()) G.view = null;
      G.switchClock(m.color, clock);
      G.afterMove(m);
      G.tryPremove();
    };
    G.tryPremove = () => {
      if (!G.pre || G.over) return;
      const p = G.pre; G.pre = null; board.setPremove(null);
      if (G.game.find({ from: p.from, to: p.to, promotion: p.promo })) setTimeout(() => { if (G.game.turn === G.my && !G.over && !G.thinking) G.userMove(p.from, p.to, p.promo); }, 60);
      else G.render();
    };
    G.afterMove = m => {
      Sound.forMove(m, G.game);
      if (G.live()) { syncBoard(G.game); if (G.pre) board.setPremove(G.pre); }
      if (cfg.type === 'online' && Online.host) Online.broadcastWatch();
      const st = G.game.status();
      if (st.over) G.finish(st); else G.render();
    };
    G.reply = () => {
      const my = ++token; G.thinking = true; G.render();
      const t0 = Date.now();
      let level = cfg.level;
      if (G.clock && G.clockLeft(other(G.my)) < 30000) level = Math.min(level, 3); // play faster when short of time
      Engine.ask(G.game, { level }).then(r => {
        if (my !== token || !r.best) return;
        setTimeout(() => {
          if (my !== token || G.over) return;
          G.thinking = false;
          const m = G.game.move(r.best);
          if (!G.live()) G.view = null;
          G.switchClock(m.color);
          G.afterMove(m);
          G.tryPremove();
        }, Math.max(0, 450 - (Date.now() - t0)));
      });
    };

    // ----- end of game
    G.finish = (st, extra) => {
      G.over = Object.assign({}, st, extra);
      G.thinking = false;
      if (G.clock) { if (G.clock.running) G.clock[G.clock.running] = G.clockLeft(G.clock.running); G.clock.running = null; }
      G.pre = null; board.setPremove(null);
      const o = G.over, names = G.names();
      let title, body = '';
      if (o.reason === 'checkmate') title = `Checkmate – ${names[o.winner].name} wins`;
      else if (o.reason === 'resigned') title = `${names[o.loser].name} resigned`;
      else if (o.reason === 'time' && o.winner) title = `${names[o.loser].name} ran out of time`;
      else if (o.reason === 'agreed') title = 'Draw agreed';
      else title = 'Draw';
      if (o.reason === 'stalemate') body = 'Stalemate: the side to move has no legal moves but isn’t in check.';
      else if (['insufficient material', 'threefold repetition', '50-move rule'].includes(o.reason)) body = `Draw by ${o.reason}.`;
      else if (o.drawNote) body = o.drawNote;
      const youWon = cfg.type !== 'local' && cfg.type !== 'watch' && o.winner === G.my;
      const youLost = cfg.type !== 'local' && cfg.type !== 'watch' && o.winner && o.winner !== G.my;
      if (youWon || (cfg.type === 'local' && o.winner)) { Sound.play('win'); board.flash(cfg.type === 'local' ? `${esc(names[o.winner].name)} wins!` : 'You win!'); }
      else if (youLost) Sound.play('bad'); else Sound.play('good');
      if (cfg.type !== 'watch' && window.CA.History) {
        const H = window.CA.History;
        const rec = H.recordGame({
          mode: cfg.type, white: names.w, black: names.b, result: o.result, reason: o.reason,
          moves: G.game.history().map(m => m.uci), startFen: G.game.startFen, startedAt: G.startedAt, endedAt: Date.now(), tc: G.tc ? { base: G.tc.base, inc: G.tc.inc } : null
        });
        G.recordId = rec ? rec.id : null;
        if (rec) {
          const w = o.winner ? names[o.winner] : null;
          if (w && !w.computer) {
            const s = H.playerStats(w.name);
            if (o.reason === 'checkmate' && s.quickestMate && s.quickestMate.game.id === rec.id && s.mates > 1) body += ` New record: ${w.name}’s quickest checkmate (${s.quickestMate.moves} moves)!`;
            if (s.fastestWin && s.fastestWin.game.id === rec.id && s.W > 1) body += ` ${w.name}’s fastest win yet (${H.fmtMs(s.fastestWin.ms)})!`;
          }
          if (cfg.type !== 'computer') { const a = names.w.name, b = names.b.name, sa = H.playerStats(a, b); if (sa.games > 1) body += ` Head to head: ${a} ${sa.W} – ${sa.L} ${b}${sa.D ? ` (${sa.D} drawn)` : ''}.`; }
        }
      }
      G.render();
      setTimeout(() => {
        if (current !== G || !G.over) return;
        const btns = [{ label: 'Close', value: 'close' }];
        if (G.recordId) btns.push({ label: 'Review', value: 'review' });
        if (cfg.type === 'online') btns.push({ label: 'Rematch', value: 'rematch', gold: true });
        else if (cfg.type !== 'watch') btns.push({ label: 'New game', value: 'new', gold: true });
        modal(title, body ? `<p>${esc(body.trim())}</p>` : '', btns).then(v => G.onAction(v));
      }, 900);
    };

    G.undo = () => {
      if (cfg.type === 'online') { G.requestTakeback(); return; }
      if (G.pending) { G.confirm(false); return; }
      if (G.thinking) { token++; Engine.stop(); G.thinking = false; }
      const g = G.game; if (!g.history().length) return;
      if (G.recordId && window.CA.History) { window.CA.History.Games.remove(G.recordId); G.recordId = null; }
      g.undo();
      if (cfg.type === 'computer') while (g.history().length && g.turn !== G.my) g.undo();
      G.over = null; G.view = null; G.pre = null; board.setPremove(null);
      if (G.clock) { G.clock.running = g.history().length ? g.turn : null; G.clock.last = Date.now(); }
      syncBoard(g);
      if (cfg.type === 'local' && settings.autoFlip) board.setOrientation(g.turn);
      G.render();
      if (cfg.type === 'computer' && g.turn !== G.my) G.reply();
    };
    G.requestTakeback = () => {
      const h = G.game.history();
      if (G.over || !h.length) return;
      if (!h.some(m => m.color === G.my)) { toast('You haven’t made a move yet.'); return; }
      Online.send({ t: 'undo-req', n: h.length }); toast('Takeback request sent…');
    };
    G.applyTakeback = (requester, n) => {
      const g = G.game; if (g.history().length !== n) return;
      const last = g.history()[n - 1];
      g.undo(); if (last.color !== requester && g.history().length) g.undo();
      G.view = null; if (G.clock) { G.clock.running = g.history().length ? g.turn : null; G.clock.last = Date.now(); }
      syncBoard(g); G.render();
      if (Online.host) Online.broadcastWatch();
    };
    G.hint = () => {
      if (G.over || G.thinking || G.game.turn !== G.my || !G.live()) return;
      const my = token; toast('Looking for a good move…', 1500);
      Engine.ask(G.game, { time: 1000 }).then(r => { if (my === token && r.best && G.live()) board.arrow(r.best.slice(0, 2), r.best.slice(2, 4)); });
    };
    G.resign = async () => {
      if (G.over) return;
      const loser = cfg.type === 'local' ? G.game.turn : G.my, names = G.names();
      const ok = await modal('Resign?', `<p>${esc(cfg.type === 'local' ? names[loser].name + ' will' : 'You will')} lose this game.</p>`, [{ label: 'Keep playing', value: false }, { label: 'Resign', value: true, gold: true }]);
      if (!ok || G.over) return;
      token++; Engine.stop();
      if (cfg.type === 'online') Online.send({ t: 'resign' });
      G.finish({ over: true, result: loser === 'w' ? '0-1' : '1-0' }, { reason: 'resigned', loser, winner: other(loser) });
      if (Online.host) Online.broadcastWatch();
    };
    G.setView = p => {
      const n = G.game.history().length;
      if (p === null || p >= n) { G.view = null; syncBoard(G.game); G.render(); return; }
      G.view = Math.max(0, p);
      const tmp = new Chess(G.game.startFen);
      G.game.history().slice(0, G.view).forEach(m => tmp.move(m.uci));
      syncBoard(tmp); G.render();
    };
    G.typed = text => {
      text = (text || '').trim(); if (!text) return;
      const m = G.game.find(text);
      if (!m) { toast(`“${text}” isn’t a legal move here.`); Sound.play('bad'); return; }
      if (!G.canPick(m.piece) || (cfg.type !== 'local' && G.game.turn !== G.my)) { toast('It isn’t your turn.'); return; }
      G.userMove(sqName(m.from), sqName(m.to), m.promo);
    };
    G.react = (emoji, mine) => {
      const el = document.querySelector(mine ? '#pbarBottom .react' : '#pbarTop .react'); if (!el) return;
      el.textContent = emoji; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    };

    G.render = () => {
      const g = G.game, n = g.history().length, names = G.names(), o = board.orientation;
      const clockOn = !!G.clock;
      const info = side => ({
        name: names[side].name + (cfg.type === 'computer' && side !== G.my ? ' · ' + LEVELS[cfg.level - 1].name : ''),
        colour: side, game: g, clock: clockOn,
        thinking: cfg.type === 'computer' && side !== G.my && G.thinking,
        turn: !G.over && g.turn === side && !(cfg.type === 'computer' && G.thinking)
      });
      renderBars(info(other(o)), info(o)); G.tick();

      let status;
      if (G.over) {
        const ov = G.over;
        status = ov.reason === 'checkmate' ? `Checkmate – ${esc(names[ov.winner].name)} wins.` : ov.reason === 'resigned' ? `${esc(names[ov.loser].name)} resigned – ${esc(names[ov.winner].name)} wins.` : ov.reason === 'time' && ov.winner ? `${esc(names[ov.loser].name)} ran out of time – ${esc(names[ov.winner].name)} wins.` : ov.reason === 'agreed' ? 'Draw agreed.' : `Draw${ov.reason && ov.reason !== 'time' ? ' by ' + ov.reason : ''}.`;
      } else if (G.pending) status = 'Confirm or undo your move.';
      else if (cfg.type === 'computer') status = G.thinking ? 'The computer is thinking…' : `Your move (${colourName(G.my)}).`;
      else if (cfg.type === 'online') status = !Online.connected ? 'Reconnecting to your opponent…' : g.turn === G.my ? `Your move (${colourName(G.my)}).` : `Waiting for ${esc(Online.oppName || 'your opponent')}…`;
      else if (cfg.type === 'watch') status = `Watching ${esc(names.w.name)} v ${esc(names.b.name)}. ${colourName(g.turn)} to move.`;
      else status = `${esc(names[g.turn].name)} to move (${colourName(g.turn)}).`;
      if (!G.over && g.inCheck()) status += ' Check!';
      if (G.pre) status += ' <span class="muted">Premove set – tap an empty square to cancel.</span>';

      const conn = cfg.type === 'online' ? `<span class="conn ${Online.connected ? '' : 'off'}">${Online.connected ? '● Connected' : '● Reconnecting'}</span> <span class="muted small">Code ${esc(Online.code)}${Online.watchers ? ` · 👀 ${Online.watchers} watching` : ''}</span>` : cfg.type === 'watch' ? `<span class="muted small">Code ${esc(Online.code)}</span>` : '';
      const tools = [];
      if (cfg.type === 'computer') tools.push('<button class="btn" data-do="undo">↶ Undo</button>', '<button class="btn" data-do="hint">💡 Hint</button>');
      if (cfg.type === 'local') tools.push('<button class="btn" data-do="undo">↶ Undo</button>');
      if (cfg.type === 'online') tools.push('<button class="btn" data-do="undo">↶ Takeback</button>', '<button class="btn" data-do="draw">½ Offer draw</button>');
      tools.push('<button class="btn" data-do="flip">⇅ Flip</button>');
      if (cfg.type !== 'watch') {
        if (!G.over) tools.push('<button class="btn" data-do="resign">⚑ Resign</button>');
        else tools.push(cfg.type === 'online' ? '<button class="btn gold" data-do="rematch">Rematch</button>' : '<button class="btn gold" data-do="new">New game</button>');
        if (G.over && G.recordId) tools.push('<button class="btn" data-do="review">📈 Review</button>');
        tools.push(`<button class="btn" data-do="blind" aria-pressed="${G.blind}">${G.blind ? '👁 Show pieces' : '🙈 Blindfold'}</button>`);
      }
      const emojis = cfg.type === 'online' ? `<div class="emoji-row">${['👍', '😮', '😂', '🔥', '😬', '🤝'].map(e => `<button class="emoji" data-emoji="${e}" aria-label="Send ${e}">${e}</button>`).join('')}</div>` : '';
      const typeBox = cfg.type !== 'watch' && !G.over ? '<form class="type-move" id="typeForm"><input id="typeMove" placeholder="Type a move, e.g. Nf3" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type a move"><button class="btn small">Play</button></form>' : '';
      const tcName = G.tc ? (TCS.find(t => t[0] === G.tc.label) || [0, `${G.tc.base / 60} min + ${G.tc.inc}s`])[1] : '';

      $('side').innerHTML = `
        <div class="card c-coach"><div class="status">${status}</div>${conn ? `<div style="margin-top:8px">${conn}</div>` : ''}
          ${G.tc ? `<p class="muted small" style="margin:6px 0 0">Clock: ${esc(tcName)}</p>` : ''}
          ${!G.live() ? `<p class="muted small" style="margin:8px 0 0">Reviewing move ${G.view} of ${n}. <button class="link" data-do="live">Back to the game</button></p>` : ''}</div>
        <div class="tools c-tools">${tools.join('')}</div>
        ${emojis}
        <div class="card c-moves">${movesListHTML(g, G.live() ? n : G.view)}
          <div class="nav-row" style="margin-top:10px"><button class="btn small" data-do="v-first" aria-label="First move">«</button><button class="btn small" data-do="v-back" aria-label="Previous move">◀</button><button class="btn small" data-do="v-fwd" aria-label="Next move">▶</button><button class="btn small" data-do="live" aria-label="Latest move">»</button></div>
          ${typeBox}</div>`;
      scrollMoves();
      const f = $('typeForm'); if (f) f.onsubmit = e => { e.preventDefault(); const v = $('typeMove').value; $('typeMove').value = ''; G.typed(v); };
    };
    G.onPly = p => G.setView(p);
    G.keys = k => { const n = G.game.history().length, v = G.live() ? n : G.view; if (k === 'ArrowLeft') G.setView(v - 1); if (k === 'ArrowRight') G.setView(v + 1); };
    G.onAction = a => {
      const n = G.game.history().length, v = G.live() ? n : G.view;
      if (a === 'undo') G.undo();
      else if (a === 'hint') G.hint();
      else if (a === 'flip') { board.setOrientation(other(board.orientation)); G.render(); }
      else if (a === 'resign') G.resign();
      else if (a === 'draw') { if (!G.over) { Online.send({ t: 'draw-offer' }); toast('Draw offer sent.'); } }
      else if (a === 'rematch') Online.requestRematch();
      else if (a === 'review' && G.recordId) location.hash = '#/review/' + G.recordId;
      else if (a === 'blind') { G.blind = !G.blind; applySettings(); G.render(); }
      else if (a === 'new') {
        if (cfg.type === 'computer' && settings.cpuColour === 'r' && !cfg.from) cfg.userColour = Math.random() < 0.5 ? 'w' : 'b';
        if (cfg.type === 'local') { const w = cfg.white; cfg.white = cfg.black; cfg.black = w; toast(`Colours swapped: ${cfg.white} has White.`); }
        cfg.moves = []; cfg.clock = null; G.start();
      }
      else if (a === 'live') G.setView(null);
      else if (a === 'v-first') G.setView(0);
      else if (a === 'v-back') G.setView(v - 1);
      else if (a === 'v-fwd') G.setView(v + 1);
    };
    return G;
  }

  /* ================= ONLINE (host / join with a code; extra phones watch) ================= */
  const Online = {
    link: null, code: '', host: false, oppName: '', hostColour: 'w', game: null, rematchAsked: false,
    playerId: null, spectators: new Set(), guestConnected: false,
    get connected() { return this.host ? !!(this.playerId && this.link && this.link.isOpen(this.playerId)) : this.guestConnected; },
    get watchers() { return this.spectators.size; },
    get active() { return !!this.link; },

    async hostGame() {
      if (!window.Net.available) { $('netNote').textContent = 'This browser can’t do two-phone games.'; return; }
      this.reset();
      settings.name = $('nameIn').value.trim().slice(0, 16); settings.tcOnline = $('tcOnline').value; saveSettings();
      if (settings.name && window.CA.History) window.CA.History.Players.ensure(settings.name);
      $('hostBtn').disabled = true; $('netNote').textContent = 'Setting up a game…';
      let link = null, code = '';
      for (let k = 0; k < 3 && !link; k++) { code = window.Net.genCode(); try { link = await window.Net.connect(code, true); } catch (e) { if (e.message !== 'code-taken') break; } }
      $('hostBtn').disabled = false;
      if (!link) { $('netNote').textContent = 'Couldn’t set up a game just now. Check your internet connection and try again.'; return; }
      $('netNote').textContent = '';
      this.attach(link, code, true);
      showFriendPanel('lobby');
      $('lobbyTitle').textContent = 'Your game'; $('lobbyCode').textContent = code;
      $('lobbyNote').textContent = 'On the other phone, open Chess Academy, tap Play a friend → Join a game and type this code. Keep this screen open until they join.';
      this.keepAwake(true);
    },
    async keepAwake(on) {
      try {
        if (!on) { if (this.wake) { this.wake.release(); this.wake = null; } return; }
        if (navigator.wakeLock && !this.wake) {
          this.wake = await navigator.wakeLock.request('screen');
          this.wake.addEventListener('release', () => { this.wake = null; });
        }
      } catch (e) { }
    },
    async joinGame() {
      const code = $('codeIn').value.toUpperCase().replace(/[^A-Z]/g, '');
      if (code.length !== 4) { $('joinNote').textContent = 'The code is 4 letters.'; return; }
      this.reset();
      settings.name = $('nameIn').value.trim().slice(0, 16); saveSettings();
      if (settings.name && window.CA.History) window.CA.History.Players.ensure(settings.name);
      $('joinGo').disabled = true; $('joinNote').textContent = 'Connecting…';
      let link = null; try { link = await window.Net.connect(code, false); } catch (e) { link = null; }
      $('joinGo').disabled = false;
      if (!link) { $('joinNote').textContent = 'Couldn’t connect. Check the code and your internet connection.'; return; }
      $('joinNote').textContent = '';
      this.attach(link, code, false);
      showFriendPanel('lobby');
      $('lobbyTitle').textContent = 'Joining…'; $('lobbyCode').textContent = code;
      $('lobbyNote').textContent = 'Looking for the host’s phone…';
      this.joinTimer = setTimeout(() => { if (!this.game && this.link && this.link.status !== 'not-found') $('lobbyNote').textContent = 'Still looking… Make sure the host’s phone is on the screen showing this code.'; }, 9000);
    },
    attach(link, code, host) {
      this.link = link; this.code = code; this.host = host;
      if (!host) link.onStatus(st => {
        if (this.game || this.link !== link) return;
        const note = $('lobbyNote');
        if (st === 'not-found') { $('lobbyTitle').textContent = 'No game found'; note.textContent = `Nobody is hosting “${code}” right now. Check the code, and that the host is still on the screen showing it. I’ll keep trying.`; }
        else if (st === 'offline') { $('lobbyTitle').textContent = 'Joining…'; note.textContent = 'Can’t reach the connection service. Check your internet – I’ll keep trying.'; }
        else if (st === 'searching') { $('lobbyTitle').textContent = 'Joining…'; note.textContent = 'Looking for the host’s phone…'; }
        else if (st === 'connected') { $('lobbyTitle').textContent = 'Connected!'; note.textContent = 'Waiting for the host to start the game…'; }
      });
      link.onPeer((id, state) => {
        const was = this.connected;
        if (host) { if (state === 'close') this.spectators.delete(id); }
        else { this.guestConnected = state === 'open'; if (state === 'open') this.send({ t: 'hello', name: settings.name || 'Player', v: 2 }); }
        const now = this.connected;
        if (this.game && current === this.game) {
          if (this.game.cfg.type === 'online') { if (was && !now) toast('Connection lost – trying to reconnect…'); if (!was && now) toast('Reconnected.'); }
          this.game.render();
        }
      });
      link.onMessage((m, from) => this.onMessage(m, from));
    },
    send(obj) { if (!this.link) return false; return this.host ? (this.playerId ? this.link.send(obj, this.playerId) : false) : this.link.send(obj); },
    watchState() {
      const G = this.game; if (!G || G.cfg.type !== 'online') return null;
      const n = G.names();
      return { t: 'watch', moves: G.game.history().map(m => m.uci), white: n.w.name, black: n.b.name, over: G.over, tc: G.tc, clock: G.clock ? { w: G.clockLeft('w'), b: G.clockLeft('b'), running: G.clock.running } : null };
    },
    broadcastWatch() { if (!this.host || !this.spectators.size) return; const s = this.watchState(); if (s) for (const id of this.spectators) this.link.send(s, id); },
    startAsHost(fresh) {
      if (fresh || !this.game) {
        const pick = settings.hostColour;
        this.hostColour = fresh === 'swap' ? other(this.hostColour) : pick === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : pick;
        this.game = null;
      }
      const G = this.game;
      const moves = G ? G.game.history().map(m => m.uci) : [];
      const tc = G ? G.tc : parseTC(settings.tcOnline);
      const clock = G && G.clock ? { w: G.clockLeft('w'), b: G.clockLeft('b'), running: G.clock.running } : null;
      this.send({ t: 'start', hostColour: this.hostColour, name: settings.name || 'Host', moves, over: G ? G.over : null, tc, clock });
      if (!G) this.launch(this.hostColour, [], null, tc);
      this.broadcastWatch();
    },
    launch(myColour, moves, over, tc, clock) {
      clearTimeout(this.joinTimer); this.keepAwake(false);
      this.rematchAsked = false;
      this.game = GameMode({ type: 'online', userColour: myColour, moves, tc, clock });
      startController(this.game); showScreen('play');
      if (over) { this.game.over = over; if (this.game.clock) this.game.clock.running = null; this.game.render(); }
      location.hash = '#/game';
      toast(`You’re playing ${colourName(myColour)}.`); Sound.play('notify');
    },
    onMessage(m, from) {
      if (!m || typeof m !== 'object') return;
      const G = this.game;
      if (this.host) {
        if (m.t === 'hello') {
          const name = String(m.name || 'Guest').slice(0, 16);
          const playerGone = !this.playerId || !this.link.isOpen(this.playerId);
          if (playerGone && (!this.oppName || !G || name === this.oppName || !G.game.history().length)) {
            this.playerId = from; this.spectators.delete(from); this.oppName = name; this.startAsHost(false);
          } else {
            this.spectators.add(from);
            const s = this.watchState(); if (s) this.link.send(Object.assign(s, { t: 'spectate' }), from);
            toast(`${name} is watching.`); if (G) G.render();
          }
          return;
        }
        if (from !== this.playerId) return; // spectators can only say hello
      }
      switch (m.t) {
        case 'start':
          if (this.host) return;
          this.oppName = String(m.name || 'Host').slice(0, 16); this.hostColour = m.hostColour;
          if (G && G.cfg.type === 'online' && !m.moves.length && G.game.history().length === 0 && G.my === other(m.hostColour)) return;
          if (G && G.cfg.type === 'online' && m.moves.length && current === G) { // reconnect: catch up
            const g = new Chess(); for (const u of m.moves) g.move(u);
            G.game = g; G.over = m.over || null; G.view = null;
            if (G.clock && m.clock) { G.clock.w = m.clock.w; G.clock.b = m.clock.b; G.clock.running = m.over ? null : m.clock.running; G.clock.last = Date.now(); }
            syncBoard(g); G.render(); return;
          }
          this.launch(other(m.hostColour), m.moves || [], m.over, m.tc, m.clock);
          break;
        case 'spectate': case 'watch': {
          if (this.host) return;
          if (!G || G.cfg.type !== 'watch') {
            clearTimeout(this.joinTimer);
            this.game = GameMode({ type: 'watch', moves: m.moves, white: m.white, black: m.black, tc: m.tc, clock: m.clock });
            startController(this.game); showScreen('play'); location.hash = '#/game'; toast('You’re watching this game.');
          } else {
            const prevLen = G.game.history().length;
            G.cfg.white = m.white; G.cfg.black = m.black;
            const g = new Chess(); for (const u of m.moves) g.move(u);
            G.game = g;
            if (G.clock && m.clock) { Object.assign(G.clock, m.clock); G.clock.last = Date.now(); }
            if (m.moves.length > prevLen) Sound.forMove(g.history()[g.history().length - 1], g);
            syncBoard(g);
          }
          this.game.over = m.over || null;
          if (m.over && this.game.clock) this.game.clock.running = null;
          this.game.render();
          break;
        }
        case 'need-sync': if (this.host) this.startAsHost(false); break;
        case 'move': if (G) G.remoteMove(m.uci, m.n, m.clock); break;
        case 'flag': if (G && !G.over && G.clock) G.flag(other(G.my)); break;
        case 'emoji': if (G && typeof m.e === 'string' && m.e.length <= 4) { G.react(m.e, false); if (this.host) for (const id of this.spectators) this.link.send(m, id); } break;
        case 'undo-req':
          if (!G) return;
          Sound.play('notify');
          modal('Takeback?', `<p>${esc(this.oppName || 'Your opponent')} would like to take back their last move.</p>`, [{ label: 'No', value: false }, { label: 'Allow', value: true, gold: true }]).then(ok => {
            this.send({ t: ok ? 'undo-ok' : 'undo-no', n: m.n }); if (ok) G.applyTakeback(other(G.my), m.n);
          });
          break;
        case 'undo-ok': if (G) { G.applyTakeback(G.my, m.n); toast('Takeback accepted.'); } break;
        case 'undo-no': toast('Takeback declined.'); break;
        case 'draw-offer':
          if (!G || G.over) return;
          Sound.play('notify');
          modal('Draw offered', `<p>${esc(this.oppName || 'Your opponent')} offers a draw.</p>`, [{ label: 'Keep playing', value: false }, { label: 'Accept draw', value: true, gold: true }]).then(ok => {
            this.send({ t: ok ? 'draw-ok' : 'draw-no' }); if (ok && !G.over) { G.finish({ over: true, result: '1/2-1/2' }, { reason: 'agreed' }); this.broadcastWatch(); }
          });
          break;
        case 'draw-ok': if (G && !G.over) { G.finish({ over: true, result: '1/2-1/2' }, { reason: 'agreed' }); this.broadcastWatch(); } break;
        case 'draw-no': toast('Draw offer declined.'); break;
        case 'resign': if (G && !G.over) { G.finish({ over: true, result: G.my === 'w' ? '1-0' : '0-1' }, { reason: 'resigned', loser: other(G.my), winner: G.my }); this.broadcastWatch(); } break;
        case 'rematch':
          if (this.rematchAsked) { this.beginRematch(); return; }
          Sound.play('notify');
          modal('Rematch?', `<p>${esc(this.oppName || 'Your opponent')} wants a rematch. You’ll swap colours.</p>`, [{ label: 'No thanks', value: false }, { label: 'Play again', value: true, gold: true }]).then(ok => {
            if (!ok) { this.send({ t: 'rematch-no' }); return; }
            this.send({ t: 'rematch-ok' }); if (this.host) this.startAsHost('swap');
          });
          break;
        case 'rematch-ok': this.beginRematch(); break;
        case 'rematch-no': this.rematchAsked = false; toast('Rematch declined.'); break;
        case 'bye': toast(`${this.oppName || 'Your opponent'} left the game.`, 4000); break;
      }
    },
    sendEmoji(e) { if (!this.game) return; this.send({ t: 'emoji', e }); this.game.react(e, true); if (this.host) for (const id of this.spectators) this.link.send({ t: 'emoji', e }, id); },
    requestRematch() { if (modal.close) modal.close(null); this.rematchAsked = true; this.send({ t: 'rematch' }); toast('Rematch request sent…'); },
    beginRematch() { if (this.host) this.startAsHost('swap'); },
    reset() {
      clearTimeout(this.joinTimer); this.keepAwake(false);
      if (this.link) { this.send({ t: 'bye' }); this.link.close(); }
      this.link = null; this.game = null; this.guestConnected = false; this.oppName = ''; this.rematchAsked = false; this.playerId = null; this.spectators = new Set();
    }
  };

  /* ================= screens & routing ================= */
  function showScreen(id) { document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; }); window.scrollTo(0, 0); }
  function startController(ctrl) {
    if (current && current !== ctrl && current.destroy) current.destroy();
    current = ctrl;
    $('playTitle').textContent = ctrl.title;
    $('evalbar').hidden = true;
    $('confirmBar').hidden = true;
    board.setPremove(null);
    applySettings();
    ctrl.start();
  }
  function startGame(cfg) { const g = GameMode(cfg); startController(g); showScreen('play'); location.hash = '#/game'; }
  function setPage(title, html, back) { $('pageTitle').textContent = title; $('pageBody').innerHTML = html; $('pageBack').href = back || '#/'; showScreen('page'); }

  function renderHome() {
    const H = window.CA.History;
    const pct = (a, b) => (b ? a / b * 100 : 0) + '%';
    const lp = OPENINGS.filter(l => (progress.lessons[l.id] || {}).learned).length, lm = OPENINGS.filter(l => (progress.lessons[l.id] || {}).mastered).length;
    const ep = ENDGAMES.filter(l => (progress.endgames[l.id] || {}).learned).length;
    const tp = TACTICS.filter(l => (progress.tactics[l.id] || {}).learned).length;
    const cp = COURSE.filter(l => (progress.course[l.id] || {}).done).length;
    $('openMeter').style.width = pct(lp, OPENINGS.length); $('endMeter').style.width = pct(ep, ENDGAMES.length);
    $('tacMeter').style.width = pct(tp, TACTICS.length); $('courseMeter').style.width = pct(cp, COURSE.length);
    $('openProgress').textContent = lp ? `${lp} of ${OPENINGS.length} learned${lm ? ` · ${lm} mastered` : ''}` : 'Not started yet';
    $('endProgress').textContent = ep ? `${ep} of ${ENDGAMES.length} completed` : 'Not started yet';
    $('tacProgress').textContent = tp ? `${tp} of ${TACTICS.length} completed` : 'Not started yet';
    $('courseProgress').textContent = cp ? `${cp} of ${COURSE.length} completed` : 'Start here if you’re new to chess';
    const due = dueOpenings().length;
    $('dueSub').textContent = due ? `${due} opening${due === 1 ? '' : 's'} due for review today` : (lp ? 'Nothing due today – well done!' : 'Learn an opening and it will come back here for review');
    const pz = store.get('puzzleStats', null);
    $('puzzleSub').textContent = pz && pz.solved ? `Rating ${pz.rating} · ${pz.solved} solved${pz.rushBest ? ` · Rush best ${pz.rushBest}` : ''}` : `${(window.PUZZLES || []).length} puzzles: daily puzzle, rated puzzles and Puzzle Rush`;
    const cb = store.get('coordsBest', 0); $('coordSub').textContent = cb ? `Best score: ${cb}` : 'Learn the squares: tap e4 as fast as you can';
    if (H) {
      const n = H.Games.all().length; $('historySub').textContent = n ? `${n} game${n === 1 ? '' : 's'} saved · head-to-head scores and records` : 'Every game, head-to-head scores and records';
      const me = settings.cpuName || settings.name; const er = me ? H.estimatedRating(me) : null;
      $('cpuSub').textContent = er ? `Your estimated rating: ${er.rating}` : 'Five levels, from first game to expert';
    }
    const today = [];
    const last = store.get('last', null);
    if (last && last.route && last.name) today.push(`<a class="today-card" href="${esc(last.route)}"><span>▶</span><span><b>Continue</b><small>${esc(last.name)}</small></span></a>`);
    if (window.PUZZLES && window.PUZZLES.length) { const solved = store.get('dailySolved', '') === new Date().toDateString(); today.push(`<a class="today-card" href="#/puzzles/daily"><span>🧩</span><span><b>Daily puzzle</b><small>${solved ? 'Solved ✓' : 'A new one every day'}</small></span></a>`); }
    if (due) today.push(`<a class="today-card" href="#/review-due"><span>🔁</span><span><b>Review</b><small>${due} opening${due === 1 ? '' : 's'} due</small></span></a>`);
    $('todayRow').innerHTML = today.join('');
    $('continueBtn').hidden = true;
  }

  let listFilter = 'all';
  function renderList(kind) {
    const META = {
      openings: { title: 'Openings', intro: 'Pick an opening. Learn it with the coach’s arrows, then practise it from memory until it’s mastered.', items: allOpenings(), kind: 'opening', filters: [['all', 'All'], ['w', 'As White'], ['b', 'As Black'], ['traps', 'Traps'], ['mine', 'My lines'], ['todo', 'Not learned']] },
      endgames: { title: 'Endgames', intro: 'Finish the game. Practise checkmates and pawn endings against the computer, and learn the classic rook-ending techniques.', items: ENDGAMES, kind: 'endgame', filters: [['all', 'All'], ['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']] },
      tactics: { title: 'Tactics', intro: 'The tricks that win games. Each lesson shows one idea – then look for it in your own games and in the puzzles.', items: TACTICS, kind: 'tactic', filters: [] },
      course: { title: 'First steps', intro: 'New to chess? Start here. Learn how each piece moves with short challenges, then the special rules and your first checkmates.', items: COURSE, kind: 'course', filters: [] }
    }[kind];
    const K = KINDS[META.kind];
    $('listTitle').textContent = META.title;
    $('listIntro').textContent = META.intro;
    if (!META.filters.some(f => f[0] === listFilter)) listFilter = 'all';
    $('listFilters').innerHTML = META.filters.map(([v, l]) => `<button class="chip" data-filter="${v}" aria-pressed="${listFilter === v}">${l}</button>`).join('');
    const prog = progress[K.prog];
    const show = l => {
      if (listFilter === 'all') return true;
      if (listFilter === 'w' || listFilter === 'b') return l.side === listFilter && l.group !== 'Traps and tricks' && !l.custom;
      if (listFilter === 'traps') return l.group === 'Traps and tricks';
      if (listFilter === 'mine') return !!l.custom;
      if (listFilter === 'todo') return !(prog[l.id] || {}).learned;
      return l.level === listFilter;
    };
    const groups = [];
    META.items.forEach((l, i) => {
      if (!show(l)) return;
      const g = kind === 'openings' ? l.group : kind === 'endgames' ? ({ drill: 'Play it out against the computer', guided: 'Rook endgame techniques' }[l.type]) : kind === 'course' ? (i < 7 ? 'How the pieces move' : i < 10 ? 'Special rules' : 'Your first checkmates') : 'Tactics';
      let grp = groups.find(x => x.name === g); if (!grp) { grp = { name: g, items: [] }; groups.push(grp); }
      grp.items.push(l);
    });
    $('listBody').innerHTML = groups.map(gr => `<h3 class="group-title">${esc(gr.name)}</h3><div class="cards">${gr.items.map(l => {
      const rec = prog[l.id] || {};
      const fen = kind === 'openings' ? lessonEndFen(l) : l.fen;
      const badge = rec.stars ? `<span class="badge star">${'★'.repeat(rec.stars)}</span>` : rec.mastered && kind === 'openings' ? '<span class="badge star">★</span>' : (rec.learned || rec.done) ? '<span class="badge done">✓</span>' : '';
      const due = kind === 'openings' && rec.learned && (rec.due || 0) <= Date.now() ? '<span class="tag due">Review due</span>' : '';
      return `<a class="lesson-card" href="#/${K.route}/${l.id}">${miniBoard(fen, l.side)}<span class="lc-body"><span class="lc-title">${esc(l.name)} ${badge}</span><span class="lc-sub">${esc(l.summary || l.intro || '')}</span><span class="tags"><span class="tag ${l.side}">${colourName(l.side)}</span>${l.level ? `<span class="tag">${esc(l.level)}</span>` : ''}${l.eco ? `<span class="tag">${l.eco}</span>` : ''}${due}${l.custom ? `<button class="tag del" data-delline="${l.id}">Delete</button>` : ''}</span></span></a>`;
    }).join('')}</div>`).join('') || `<p class="muted">${listFilter === 'mine' ? 'You haven’t saved any lines yet. Play moves on the analysis board and tap “Save as my line”.' : 'Nothing here yet – try another filter.'}</p>`;
  }

  function renderDue() {
    const due = dueOpenings();
    const learned = allOpenings().filter(l => (progress.lessons[l.id] || {}).learned);
    const upcoming = learned.filter(l => !due.includes(l)).sort((a, b) => progress.lessons[a.id].due - progress.lessons[b.id].due);
    const days = t => { const d = Math.ceil((t - Date.now()) / DAY); return d <= 1 ? 'tomorrow' : `in ${d} days`; };
    setPage('Opening review', `<p class="list-intro">Spaced repetition: each time you play a line perfectly from memory, it comes back a little later. Openings you know stay fresh without endless repetition.</p>
      ${due.length ? `<div class="btn-row"><a class="btn gold big" href="#/lesson/${due[0].id}/practice">Start review (${due.length})</a></div><h3 class="group-title">Due today</h3><div class="cards">${due.map(l => `<a class="lesson-card" href="#/lesson/${l.id}/practice">${miniBoard(lessonEndFen(l), l.side)}<span class="lc-body"><span class="lc-title">${esc(l.name)}</span><span class="tags"><span class="tag ${l.side}">${colourName(l.side)}</span><span class="tag due">Due</span></span></span></a>`).join('')}</div>`
        : `<div class="card"><h3>All caught up!</h3><p class="sum">${learned.length ? 'Nothing is due today. Come back tomorrow, or learn a new opening.' : 'Learn an opening first – it will appear here for review.'}</p><div class="btn-row"><a class="btn gold" href="#/openings">Openings</a></div></div>`}
      ${upcoming.length ? `<h3 class="group-title">Coming up</h3><div class="game-list">${upcoming.map(l => `<a class="game-row" href="#/lesson/${l.id}/practice"><span class="gr-main"><b>${esc(l.name)}</b><span class="gr-sub">Next review ${days(progress.lessons[l.id].due)}</span></span>${progress.lessons[l.id].mastered ? '<span class="badge star">★</span>' : ''}</a>`).join('')}</div>` : ''}`, '#/');
  }

  function renderLevels() {
    $('levels').innerHTML = LEVELS.map(l => `<button class="level" data-level="${l.n}" aria-pressed="${settings.level === l.n}"><span class="num">${l.n}</span><span><b>${l.name}</b> <small class="muted">≈${l.elo}</small><span>${l.desc}</span></span></button>`).join('');
    document.querySelectorAll('#cpuColour button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === settings.cpuColour)));
    if (!$('cpuName').value) $('cpuName').value = settings.cpuName || settings.name || '';
    tcOptions($('tcCpu'), settings.tcCpu);
    const H = window.CA.History, me = $('cpuName').value.trim(), er = H && me ? H.estimatedRating(me) : null;
    $('cpuRating').textContent = er ? `${me}’s estimated rating: ${er.rating} (from ${er.games} games against the computer).` : '';
  }
  function showFriendPanel(which) { $('friendHome').hidden = which !== 'home'; $('joinPanel').hidden = which !== 'join'; $('lobbyPanel').hidden = which !== 'lobby'; }

  let lastRoute = '';
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [page, id, extra] = h.split('/');
    if (lastRoute === 'game' && page !== 'game' && Online.active && Online.game && current === Online.game) {
      if (Online.game.cfg.type === 'online' && !Online.game.over && !confirm('Leave this two-phone game? Your opponent will be told you left.')) { history.replaceState(null, '', '#/game'); return; }
      Online.reset();
    }
    const keepsCurrent = ['game', 'lesson', 'endgame', 'tactic', 'course'].includes(page);
    if (!keepsCurrent && current) { if (current.destroy) current.destroy(); current = null; }
    lastRoute = page || '';
    if (modal.close) modal.close(null);
    refreshNames();

    if (!page) { renderHome(); showScreen('home'); return; }
    if (['openings', 'endgames', 'tactics', 'course'].includes(page) && !id) { renderList(page); showScreen('list'); return; }
    if (page === 'friend') {
      $('nameIn').value = settings.name || '';
      $('whiteIn').value = settings.whiteName || ''; $('blackIn').value = settings.blackName || '';
      $('autoFlipIn').checked = settings.autoFlip;
      tcOptions($('tcLocal'), settings.tcLocal); tcOptions($('tcOnline'), settings.tcOnline);
      document.querySelectorAll('#hostColour button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === settings.hostColour)));
      if (!Online.active) showFriendPanel('home');
      $('netNote').textContent = window.Net.available ? '' : 'This browser can’t do two-phone games, but pass-and-play works.';
      showScreen('friend'); return;
    }
    if (page === 'computer') { $('cpuName').value = ''; renderLevels(); showScreen('computer'); return; }
    if (page === 'review-due') { renderDue(); return; }
    const kindByRoute = { lesson: 'opening', endgame: 'endgame', tactic: 'tactic', course: 'course' };
    if (kindByRoute[page]) {
      const kind = kindByRoute[page];
      const lesson = KINDS[kind].list().find(l => l.id === id);
      if (!lesson) { location.hash = '#/'; return; }
      const ctrl = lesson.type === 'drill' ? DrillMode(lesson, kind) : lesson.type === 'challenge' ? ChallengeMode(lesson) : LessonMode(lesson, kind, extra === 'practice' ? 'practice' : null);
      store.set('last', { route: '#/' + page + '/' + id, name: lesson.name });
      showScreen('play'); startController(ctrl); return;
    }
    if (page === 'game') { if (!current || !current.cfg) { location.hash = '#/'; return; } showScreen('play'); return; }
    if (CA.routes[page]) { CA.routes[page](id, extra); return; }
    location.hash = '#/';
  }

  /* ================= events ================= */
  $('side').addEventListener('click', e => {
    const em = e.target.closest('[data-emoji]'); if (em) { Online.sendEmoji(em.dataset.emoji); return; }
    const a = e.target.closest('[data-do]'); if (a && current && current.onAction) { current.onAction(a.dataset.do); return; }
    const m = e.target.closest('[data-mode]'); if (m && current && current.onMode) { current.onMode(m.dataset.mode); return; }
    const p = e.target.closest('[data-ply]'); if (p && current && current.onPly) current.onPly(Number(p.dataset.ply));
  });
  $('confirmYes').onclick = () => current && current.confirm && current.confirm(true);
  $('confirmNo').onclick = () => current && current.confirm && current.confirm(false);
  $('playBack').onclick = () => { location.hash = (current && current.backRoute) || '#/'; };
  document.addEventListener('keydown', e => {
    if (!$('play').hidden && current && current.keys && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) current.keys(e.key);
    if (e.key === 'Escape') { if (!$('settings').hidden) $('settings').hidden = true; }
  });
  $('listFilters').addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (!b) return; listFilter = b.dataset.filter; renderList(location.hash.replace(/^#\/?/, '').split('/')[0]); });
  $('listBody').addEventListener('click', async e => {
    const d = e.target.closest('[data-delline]'); if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const ok = await modal('Delete this line?', '<p>Your saved line will be removed.</p>', [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, gold: true }]);
    if (ok) { store.set('mylines', myLines().filter(l => l.id !== d.dataset.delline)); delete progress.lessons[d.dataset.delline]; saveProgress(); renderList('openings'); }
  });

  // computer setup
  $('levels').addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (!b) return; settings.level = Number(b.dataset.level); saveSettings(); renderLevels(); });
  $('cpuColour').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; settings.cpuColour = b.dataset.v; saveSettings(); renderLevels(); });
  $('cpuName').addEventListener('change', renderLevels);
  $('cpuStart').onclick = () => {
    const c = settings.cpuColour === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.cpuColour;
    settings.cpuName = $('cpuName').value.trim().slice(0, 16); settings.tcCpu = $('tcCpu').value; saveSettings();
    if (settings.cpuName && window.CA.History) window.CA.History.Players.ensure(settings.cpuName);
    startGame({ type: 'computer', userColour: c, level: settings.level, tc: parseTC(settings.tcCpu), playerName: settings.cpuName || 'You' });
  };

  // friend setup
  $('hostColour').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; settings.hostColour = b.dataset.v; saveSettings(); document.querySelectorAll('#hostColour button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('autoFlipIn').onchange = e => { settings.autoFlip = e.target.checked; saveSettings(); };
  $('nameIn').onchange = e => { settings.name = e.target.value.trim().slice(0, 16); saveSettings(); };
  $('swapPlayers').onclick = () => { const w = $('whiteIn').value; $('whiteIn').value = $('blackIn').value; $('blackIn').value = w; };
  $('localBtn').onclick = () => {
    const w = $('whiteIn').value.trim().slice(0, 16) || 'White', b = $('blackIn').value.trim().slice(0, 16) || 'Black';
    if (w.toLowerCase() === b.toLowerCase()) { toast('Give each player a different name.'); return; }
    settings.whiteName = w === 'White' ? '' : w; settings.blackName = b === 'Black' ? '' : b; settings.tcLocal = $('tcLocal').value; saveSettings();
    if (window.CA.History) { if (settings.whiteName) window.CA.History.Players.ensure(w); if (settings.blackName) window.CA.History.Players.ensure(b); }
    startGame({ type: 'local', userColour: 'w', white: w, black: b, tc: parseTC(settings.tcLocal) });
  };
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
    document.querySelectorAll('[data-pieces]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pieces === settings.pieces)));
    document.querySelectorAll('[data-set]').forEach(i => { i.checked = !!settings[i.dataset.set]; });
    $('aboutText').innerHTML = `Chess Academy ${esc(appVersion.version || '')}. Pieces by Colin M.L. Burnett (CC BY-SA 3.0 / GPL / BSD). Two-phone games connect with PeerJS. No ads and no tracking: everything stays on your device.`;
    $('settings').hidden = false;
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-action]');
    if (a && a.dataset.action === 'settings') openSettings();
    if (a && a.dataset.action === 'whatsnew') showWhatsNew();
    if (e.target.closest('[data-close]') || e.target === $('settings')) $('settings').hidden = true;
  });
  $('themeSwatches').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (!b) return; settings.theme = b.dataset.theme; saveSettings(); applySettings(); document.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('pieceStyles').addEventListener('click', e => { const b = e.target.closest('[data-pieces]'); if (!b) return; settings.pieces = b.dataset.pieces; saveSettings(); applySettings(); document.querySelectorAll('[data-pieces]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); if (!$('list').hidden) renderList(location.hash.replace(/^#\/?/, '').split('/')[0]); });
  document.querySelectorAll('[data-set]').forEach(i => i.addEventListener('change', () => { settings[i.dataset.set] = i.checked; saveSettings(); applySettings(); }));
  $('resetProgress').onclick = async () => {
    $('settings').hidden = true;
    const ok = await modal('Reset progress?', '<p>This clears every learned, mastered and completed mark on this device. Your game history is kept.</p>', [{ label: 'Cancel', value: false }, { label: 'Reset', value: true, gold: true }]);
    if (ok) { for (const k of ['lessons', 'endgames', 'tactics', 'course']) progress[k] = {}; saveProgress(); store.set('last', null); toast('Progress reset.'); route(); }
  };
  $('backupBtn').onclick = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('ca.')) data[k] = localStorage.getItem(k); }
    const blob = new Blob([JSON.stringify({ app: 'chess-academy', version: appVersion.version, saved: new Date().toISOString(), data }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `chess-academy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Backup saved to your downloads.');
  };
  $('restoreBtn').onclick = () => $('restoreFile').click();
  $('restoreFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let parsed; try { parsed = JSON.parse(await f.text()); } catch (err) { toast('That file isn’t a Chess Academy backup.'); return; }
    if (!parsed || parsed.app !== 'chess-academy' || !parsed.data) { toast('That file isn’t a Chess Academy backup.'); return; }
    $('settings').hidden = true;
    const ok = await modal('Restore backup?', `<p>This replaces the progress, games and settings on this device with the backup from ${esc(new Date(parsed.saved).toLocaleString('en-GB'))}.</p>`, [{ label: 'Cancel', value: false }, { label: 'Restore', value: true, gold: true }]);
    if (!ok) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('ca.')) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(parsed.data)) if (k.startsWith('ca.')) localStorage.setItem(k, v);
    location.reload();
  };

  /* ================= versions & updates ================= */
  let appVersion = {};
  function showWhatsNew() {
    $('settings').hidden = true;
    const notes = (appVersion.notes || []).map(n => `<li>${esc(n)}</li>`).join('');
    modal(`What’s new in ${appVersion.version || 'this version'}`, `<div class="whatsnew"><ul>${notes || '<li>Improvements and fixes.</li>'}</ul></div>`);
  }
  async function fetchVersion() { try { const r = await fetch('version.json', { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) { } return null; }
  async function checkForUpdate() {
    const v = await fetchVersion(); if (!v) return;
    if (!appVersion.version) {
      appVersion = v;
      $('versionLabel').textContent = `Chess Academy ${v.version} · What’s new`;
      const seen = store.get('seenVersion', null);
      if (seen && seen !== v.version) setTimeout(showWhatsNew, 600);
      store.set('seenVersion', v.version);
    } else if (v.version !== appVersion.version) $('updateBar').hidden = false;
  }
  $('updateBtn').onclick = () => {
    $('updateBar').hidden = true;
    if (current && current.cfg && current.cfg.type === 'online' && !current.over) { toast('Finish your game first – then update.'); return; }
    location.reload();
  };
  $('updateLater').onclick = () => { $('updateBar').hidden = true; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
  setInterval(checkForUpdate, 30 * 60 * 1000);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { });

  /* ================= shared API for feature modules ================= */
  const CA = window.CA = {
    $, esc, other, colourName, store, settings, progress, saveSettings, saveProgress, Sound, Engine, board, LEVELS, TCS, parseTC,
    syncBoard, legalDests, applySettings, toast, modal, miniBoard, renderBars, movesListHTML, scrollMoves, coachIcon, plyLabel,
    showScreen, startController, startGame, setPage, routes: {}, lastModalValues: CA_last, allOpenings, myLines,
    saveMyLine(l) { const list = myLines(); list.push(l); store.set('mylines', list); },
    get current() { return current; }, Online, announce, fmtClock, recOf, setRec
  };
  window.ChessAcademy = CA; // handy for debugging

  /* ================= start (after the feature modules have loaded) ================= */
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-piece]').forEach(el => { el.innerHTML = window.Pieces.pieceSVG(el.dataset.piece, 'classic'); });
    applySettings();
    window.addEventListener('hashchange', route);
    checkForUpdate();
    route();
  });
})();
