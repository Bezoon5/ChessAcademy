/* Chess Academy – players, game history, stats, achievements and PGN.
   Everything is stored on this device (localStorage). */
(function () {
  'use strict';
  const CA = window.CA;
  const { Chess, START_FEN } = window.ChessCore;
  const { store, esc, $ } = CA;
  const LEVEL_ELO = { 1: 600, 2: 900, 3: 1200, 4: 1500, 5: 1800 };

  /* ================= players ================= */
  const Players = {
    list() { return store.get('players', []); },
    save(l) { store.set('players', l); },
    byName(name) { const n = String(name || '').trim().toLowerCase(); return this.list().find(p => p.name.toLowerCase() === n) || null; },
    ensure(name) {
      name = String(name || '').trim().slice(0, 16);
      if (!name) return null;
      let p = this.byName(name);
      if (!p) { const l = this.list(); p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, created: Date.now() }; l.push(p); this.save(l); }
      return p;
    },
    rename(id, name) {
      name = String(name || '').trim().slice(0, 16); if (!name) return;
      const l = this.list(), p = l.find(x => x.id === id); if (!p) return;
      const old = p.name; p.name = name; this.save(l);
      // keep the history pointing at the new name
      const games = Games.all();
      for (const g of games) for (const s of ['white', 'black']) if (g[s].pid === id || (!g[s].pid && g[s].name === old)) { g[s].name = name; g[s].pid = id; }
      Games.saveAll(games);
    },
    remove(id) { this.save(this.list().filter(p => p.id !== id)); },
    // everyone who appears in the history, plus saved players
    allNames() {
      const set = new Map();
      for (const p of this.list()) set.set(p.name.toLowerCase(), p.name);
      for (const g of Games.all()) for (const s of ['white', 'black']) if (!g[s].computer) set.set(g[s].name.toLowerCase(), g[s].name);
      return [...set.values()].sort((a, b) => a.localeCompare(b));
    }
  };

  /* ================= games ================= */
  const Games = {
    all() { return store.get('games', []); },
    saveAll(l) { store.set('games', l); },
    get(id) { return this.all().find(g => g.id === id) || null; },
    update(id, patch) { const l = this.all(), g = l.find(x => x.id === id); if (g) { Object.assign(g, patch); this.saveAll(l); } return g; },
    remove(id) { this.saveAll(this.all().filter(g => g.id !== id)); },
    add(rec) {
      const l = this.all();
      rec.id = rec.id || 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      l.unshift(rec);
      if (l.length > 2000) l.length = 2000;
      this.saveAll(l);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
      return rec;
    }
  };

  function openingName(moves, startFen) {
    if (startFen && startFen !== START_FEN) return null;
    const c = new Chess(); const sans = [];
    for (const u of moves.slice(0, 20)) { const m = c.move(u); if (!m) break; sans.push(m.san.replace(/[+#]/g, '')); }
    let best = null, bestLen = 0;
    for (const l of window.Lessons.OPENINGS) {
      if (l.group === 'Traps and tricks') continue;
      let k = 0;
      while (k < l.moves.length && k < sans.length && l.moves[k][0].replace(/[+#]/g, '') === sans[k]) k++;
      if (k >= Math.min(4, l.moves.length) && k > bestLen) { best = l.name; bestLen = k; }
    }
    return best;
  }

  // Called by a finished game controller
  function recordGame(info) {
    // info: { mode, white:{name,pid,computer,level}, black, result, reason, moves[uci], startFen, startedAt, endedAt, tc, clocks }
    if (!info.moves || info.moves.length < 2) return null;
    const plies = info.moves.length;
    const startBlack = (info.startFen || START_FEN).split(' ')[1] === 'b';
    const rec = Object.assign({}, info, {
      date: info.endedAt || Date.now(),
      plies,
      fullMoves: Math.ceil((plies + (startBlack ? 1 : 0)) / 2),
      durationMs: Math.max(0, (info.endedAt || Date.now()) - (info.startedAt || Date.now())),
      opening: openingName(info.moves, info.startFen)
    });
    return Games.add(rec);
  }

  /* ================= stats ================= */
  const norm = s => String(s || '').trim().toLowerCase();
  function sideOf(g, name) { const n = norm(name); return norm(g.white.name) === n ? 'w' : norm(g.black.name) === n ? 'b' : null; }
  function outcomeFor(g, side) { if (g.result === '1/2-1/2') return 'D'; if (!g.result || g.result === '*') return null; return (g.result === '1-0') === (side === 'w') ? 'W' : 'L'; }
  // fewest of the winner's own moves
  function winnerMoves(g, side) { const startBlack = (g.startFen || START_FEN).split(' ')[1] === 'b'; const own = side === (startBlack ? 'b' : 'w') ? Math.ceil(g.plies / 2) : Math.floor(g.plies / 2); return own; }

  function playerStats(name, opponent) {
    const games = Games.all().filter(g => sideOf(g, name) && (!opponent || sideOf(g, opponent) && norm(opponent) !== norm(name)));
    const s = { name, games: games.length, W: 0, L: 0, D: 0, mates: 0, quickestMate: null, fastestWin: null, longest: null, streak: 0, bestStreak: 0, openings: {}, vsComputer: {}, recent: games.slice(0, 10) };
    let run = 0;
    const chron = games.slice().reverse();
    for (const g of chron) {
      const side = sideOf(g, name), o = outcomeFor(g, side);
      if (!o) continue;
      s[o]++;
      if (o === 'W') { run++; s.bestStreak = Math.max(s.bestStreak, run); } else run = 0;
      const opp = side === 'w' ? g.black : g.white;
      if (opp.computer) { const v = s.vsComputer[opp.level] = s.vsComputer[opp.level] || { W: 0, L: 0, D: 0 }; v[o]++; }
      if (o === 'W') {
        const wm = winnerMoves(g, side);
        if (g.reason === 'checkmate') {
          s.mates++;
          if (!s.quickestMate || wm < s.quickestMate.moves) s.quickestMate = { moves: wm, game: g, opponent: opp.name };
        }
        if (g.durationMs > 0 && (!s.fastestWin || g.durationMs < s.fastestWin.ms)) s.fastestWin = { ms: g.durationMs, game: g, opponent: opp.name };
      }
      if (!s.longest || g.fullMoves > s.longest.moves) s.longest = { moves: g.fullMoves, game: g };
      if (g.opening) s.openings[g.opening] = (s.openings[g.opening] || 0) + 1;
    }
    // current streak (from most recent backwards)
    s.streak = 0; s.streakType = null;
    for (const g of games) {
      const o = outcomeFor(g, sideOf(g, name)); if (!o) continue;
      if (!s.streakType) s.streakType = o;
      if (o === s.streakType) s.streak++; else break;
    }
    const scored = s.W + s.L + s.D;
    s.winPct = scored ? Math.round((s.W + s.D / 2) / scored * 100) : 0;
    s.favOpening = Object.entries(s.openings).sort((a, b) => b[1] - a[1])[0];
    return s;
  }

  // Performance rating against the computer levels
  function estimatedRating(name) {
    const games = Games.all().filter(g => g.mode === 'computer' && sideOf(g, name));
    const scored = games.map(g => { const side = sideOf(g, name), opp = side === 'w' ? g.black : g.white, o = outcomeFor(g, side); return o ? { r: LEVEL_ELO[opp.level] || 1200, p: o === 'W' ? 1 : o === 'D' ? 0.5 : 0 } : null; }).filter(Boolean).slice(0, 30);
    if (scored.length < 3) return null;
    const avg = scored.reduce((a, x) => a + x.r, 0) / scored.length;
    const pct = scored.reduce((a, x) => a + x.p, 0) / scored.length;
    const clamped = Math.min(0.95, Math.max(0.05, pct));
    return { rating: Math.round((avg + 400 * Math.log10(clamped / (1 - clamped))) / 10) * 10, games: scored.length };
  }

  function fmtMs(ms) { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(s % 60).padStart(2, '0')}`; }
  function fmtDate(t) { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
  const REASONS = { checkmate: 'Checkmate', resigned: 'Resigned', time: 'On time', agreed: 'Draw agreed', stalemate: 'Stalemate', 'insufficient material': 'Insufficient material', 'threefold repetition': 'Repetition', '50-move rule': '50-move rule', imported: 'Imported' };

  /* ================= achievements ================= */
  function achievements() {
    const me = CA.settings.name || null;
    const games = Games.all();
    const prog = CA.progress;
    const pz = store.get('puzzleStats', { solved: 0, rating: 800, rushBest: 0 });
    const coordsBest = store.get('coordsBest', 0);
    const humanWins = games.filter(g => { const o = g.result === '1-0' ? g.white : g.result === '0-1' ? g.black : null; return o && !o.computer; });
    const wins = me ? humanWins.filter(g => norm((g.result === '1-0' ? g.white : g.black).name) === norm(me)) : humanWins;
    const beatLevel = n => wins.some(g => g.mode === 'computer' && ((g.result === '1-0' ? g.black : g.white).level || 0) >= n);
    const quickMate = wins.some(g => g.reason === 'checkmate' && winnerMoves(g, g.result === '1-0' ? 'w' : 'b') <= 15);
    const fastWin = wins.some(g => g.durationMs > 0 && g.durationMs <= 120000);
    const learned = window.Lessons.OPENINGS.filter(l => (prog.lessons[l.id] || {}).learned).length;
    const mastered = window.Lessons.OPENINGS.filter(l => (prog.lessons[l.id] || {}).mastered).length;
    const traps = window.Lessons.OPENINGS.filter(l => l.group === 'Traps and tricks');
    const endDone = window.Lessons.ENDGAMES.filter(l => (prog.endgames[l.id] || {}).learned).length;
    const course = (window.Lessons.COURSE || []), courseDone = course.filter(l => (prog.course && prog.course[l.id] || {}).done).length;
    const tactics = (window.Lessons.TACTICS || []), tacticsDone = tactics.filter(l => (prog.endgames[l.id] || prog.lessons[l.id] || {}).learned).length;
    const rivals = {}; for (const g of games) if (g.mode !== 'computer') { const k = [norm(g.white.name), norm(g.black.name)].sort().join('|'); rivals[k] = (rivals[k] || 0) + 1; }
    let streak = 0, best = 0; for (const g of games.slice().reverse()) { const w = wins.includes(g); if (w) { streak++; best = Math.max(best, streak); } else if (g.result) streak = 0; }
    return [
      ['🎓', 'First steps', 'Finish the beginner course', course.length && courseDone === course.length],
      ['🏆', 'First win', 'Win a game', wins.length > 0],
      ['🔥', 'On a roll', 'Win 3 games in a row', best >= 3],
      ['🤖', 'Robot tamer', 'Beat the computer on level 3', beatLevel(3)],
      ['⚔️', 'Giant slayer', 'Beat the computer on level 4', beatLevel(4)],
      ['👑', 'Expert beater', 'Beat the computer on level 5', beatLevel(5)],
      ['⚡', 'Quick kill', 'Checkmate in 15 moves or fewer', quickMate],
      ['⏱️', 'Lightning', 'Win a game in under 2 minutes', fastWin],
      ['👨‍👧', 'Family rivalry', 'Play 10 games against the same friend', Object.values(rivals).some(n => n >= 10)],
      ['📖', 'Opening explorer', 'Learn 10 openings', learned >= 10],
      ['⭐', 'Opening master', 'Master every opening', mastered === window.Lessons.OPENINGS.length],
      ['🪤', 'Trap setter', 'Master all the traps', traps.every(l => (prog.lessons[l.id] || {}).mastered)],
      ['♚', 'Endgame hero', 'Complete every endgame', endDone === window.Lessons.ENDGAMES.length],
      ['🗡️', 'Tactician', 'Complete every tactics lesson', tactics.length && tacticsDone === tactics.length],
      ['🧩', 'Puzzle solver', 'Solve 25 puzzles', pz.solved >= 25],
      ['🧠', 'Puzzle pro', 'Reach a puzzle rating of 1500', pz.rating >= 1500],
      ['🏃', 'Rush hour', 'Score 15 in Puzzle Rush', pz.rushBest >= 15],
      ['🎯', 'Sharp eyes', 'Score 20 in the coordinate trainer', coordsBest >= 20]
    ].map(([icon, name, desc, got]) => ({ icon, name, desc, got: !!got }));
  }

  /* ================= PGN ================= */
  function toPGN(g) {
    const c = new Chess(g.startFen || START_FEN);
    for (const u of g.moves) if (!c.move(u)) break;
    const d = new Date(g.date || Date.now());
    const tags = [['Event', g.mode === 'computer' ? 'Game v computer' : g.mode === 'online' ? 'Two-phone game' : g.mode === 'imported' ? (g.event || 'Imported game') : 'Chess Academy game'], ['Site', 'Chess Academy'],
      ['Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`],
      ['White', g.white.name], ['Black', g.black.name], ['Result', g.result || '*']];
    if (g.startFen && g.startFen !== START_FEN) tags.push(['SetUp', '1'], ['FEN', g.startFen]);
    if (g.tc) tags.push(['TimeControl', `${g.tc.base}+${g.tc.inc}`]);
    if (g.reason) tags.push(['Termination', REASONS[g.reason] || g.reason]);
    if (g.opening) tags.push(['Opening', g.opening]);
    let body = c.pgn();
    body = (body + ' ' + (g.result || '*')).trim().replace(/(.{1,78})(\s|$)/g, '$1\n').trim();
    return tags.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n' + body + '\n';
  }

  function parsePGN(text) {
    // returns array of { tags, moves(uci), startFen, error }
    const games = [];
    const chunks = text.replace(/\r/g, '').split(/\n(?=\[Event )/);
    for (const raw of chunks) {
      if (!raw.trim()) continue;
      const tags = {};
      raw.replace(/\[(\w+)\s+"([^"]*)"\]/g, (_, k, v) => { tags[k] = v; return ''; });
      let mt = raw.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
      while (/\([^()]*\)/.test(mt)) mt = mt.replace(/\([^()]*\)/g, ' ');
      mt = mt.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ');
      const tokens = mt.split(/\s+/).filter(Boolean);
      const startFen = tags.FEN || START_FEN;
      let c; try { c = new Chess(startFen); } catch (e) { games.push({ tags, error: 'Bad starting position' }); continue; }
      const moves = []; let error = null;
      for (const t of tokens) {
        if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) break;
        const m = c.move(t.replace(/[!?]+$/, ''));
        if (!m) { error = `Couldn’t read the move “${t}”.`; break; }
        moves.push(m.uci);
      }
      if (!tags.Result) { const st = c.status(); tags.Result = st.over ? st.result : '*'; }
      games.push({ tags, moves, startFen, error, endStatus: c.status() });
    }
    return games;
  }

  function importPGN(text) {
    const parsed = parsePGN(text);
    const added = [], errors = [];
    for (const p of parsed) {
      if (p.error && !p.moves) { errors.push(p.error); continue; }
      if (p.error) errors.push(p.error);
      if (!p.moves.length) continue;
      const dateBits = (p.tags.Date || '').split('.').map(Number);
      const date = dateBits[0] > 1000 ? new Date(dateBits[0], (dateBits[1] || 1) - 1, dateBits[2] || 1).getTime() : Date.now();
      const st = p.endStatus || {};
      const rec = Games.add({
        mode: 'imported', event: p.tags.Event, white: { name: p.tags.White || 'White' }, black: { name: p.tags.Black || 'Black' },
        result: p.tags.Result || '*', reason: st.over ? st.reason : (p.tags.Termination ? 'imported' : 'imported'),
        moves: p.moves, startFen: p.startFen, date, plies: p.moves.length,
        fullMoves: Math.ceil(p.moves.length / 2), durationMs: 0, opening: openingName(p.moves, p.startFen)
      });
      added.push(rec);
    }
    return { added, errors };
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ================= history screen ================= */
  let tab = 'games', filterName = '', h2h = ['', ''];

  function resultChip(g, name) {
    if (name) { const o = outcomeFor(g, sideOf(g, name)); return `<span class="res res-${o || 'U'}">${o === 'W' ? 'Won' : o === 'L' ? 'Lost' : o === 'D' ? 'Draw' : '–'}</span>`; }
    return `<span class="res">${g.result === '1-0' ? '1–0' : g.result === '0-1' ? '0–1' : g.result === '1/2-1/2' ? '½–½' : '*'}</span>`;
  }

  function gameRow(g, name) {
    const mode = { computer: '🤖', online: '📱', local: '♟', imported: '📄' }[g.mode] || '♟';
    return `<button class="game-row" data-game="${g.id}"><span class="gr-mode" aria-hidden="true">${mode}</span>
      <span class="gr-main"><b>${esc(g.white.name)}</b> <span class="muted">v</span> <b>${esc(g.black.name)}</b>
      <span class="gr-sub">${esc(REASONS[g.reason] || g.reason || '')} · ${g.fullMoves} moves${g.durationMs ? ' · ' + fmtMs(g.durationMs) : ''}${g.opening ? ' · ' + esc(g.opening) : ''}</span></span>
      <span class="gr-right">${resultChip(g, name)}<span class="gr-date">${fmtDate(g.date)}</span></span></button>`;
  }

  function statBlock(s) {
    const rec = (label, v) => `<div class="stat"><span class="stat-v">${v}</span><span class="stat-l">${label}</span></div>`;
    const streak = s.streak && s.streakType ? `${s.streak} ${s.streakType === 'W' ? 'win' : s.streakType === 'L' ? 'loss' : 'draw'}${s.streak === 1 ? '' : s.streakType === 'L' ? 'es' : 's'}` : '–';
    return `<div class="stats-grid">${rec('Games', s.games)}${rec('Won', s.W)}${rec('Lost', s.L)}${rec('Drawn', s.D)}${rec('Score', s.winPct + '%')}${rec('Streak', streak)}</div>
      <div class="records">
        <div class="record"><span>⚡ Quickest checkmate</span><b>${s.quickestMate ? `${s.quickestMate.moves} moves <span class="muted">v ${esc(s.quickestMate.opponent)}</span>` : '–'}</b></div>
        <div class="record"><span>⏱️ Fastest win</span><b>${s.fastestWin ? `${fmtMs(s.fastestWin.ms)} <span class="muted">v ${esc(s.fastestWin.opponent)}</span>` : '–'}</b></div>
        <div class="record"><span>🐢 Longest game</span><b>${s.longest ? s.longest.moves + ' moves' : '–'}</b></div>
        <div class="record"><span>♛ Checkmates delivered</span><b>${s.mates}</b></div>
        <div class="record"><span>🔥 Best winning streak</span><b>${s.bestStreak}</b></div>
        <div class="record"><span>📖 Favourite opening</span><b>${s.favOpening ? esc(s.favOpening[0]) + ` <span class="muted">(${s.favOpening[1]})</span>` : '–'}</b></div>
      </div>`;
  }

  function renderHistory() {
    const names = Players.allNames();
    const games = Games.all();
    const tabs = [['games', 'Games'], ['players', 'Players'], ['h2h', 'Head to head'], ['awards', 'Achievements']];
    let body = '';
    if (tab === 'games') {
      const list = filterName ? games.filter(g => sideOf(g, filterName)) : games;
      body = `<div class="row-tools"><label class="field inline"><span>Player</span><select id="hFilter"><option value="">Everyone</option>${names.map(n => `<option ${norm(n) === norm(filterName) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <div class="btn-row" style="margin:0"><button class="btn small" data-h="import">Import PGN</button><button class="btn small" data-h="export">Export all (PGN)</button></div></div>
        ${list.length ? `<div class="game-list">${list.slice(0, 300).map(g => gameRow(g, filterName)).join('')}</div>` : '<p class="muted">No games yet. Every game you finish is saved here automatically.</p>'}`;
    } else if (tab === 'players') {
      body = names.length ? names.map(n => {
        const s = playerStats(n), p = Players.byName(n), er = estimatedRating(n);
        return `<div class="card player-card"><div class="pc-head"><span class="avatar big">${esc(n[0].toUpperCase())}</span><div><h3>${esc(n)}</h3><span class="muted small">${er ? `Estimated rating v computer: <b>${er.rating}</b> (${er.games} games)` : 'Play 3 games v the computer for an estimated rating'}</span></div>
          ${p ? `<button class="icon-btn" data-h="rename" data-pid="${p.id}" aria-label="Rename">✎</button>` : ''}</div>${statBlock(s)}</div>`;
      }).join('') + '<div class="btn-row"><button class="btn" data-h="addplayer">+ Add a player</button></div>'
        : '<p class="muted">No players yet. Add one, or just type your names when you start a game.</p><div class="btn-row"><button class="btn gold" data-h="addplayer">+ Add a player</button></div>';
    } else if (tab === 'h2h') {
      const [a, b] = h2h;
      const sel = (i) => `<select data-h2h="${i}"><option value="">Choose…</option>${names.map(n => `<option ${norm(n) === norm(h2h[i]) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
      let res = '';
      if (a && b && norm(a) !== norm(b)) {
        const sa = playerStats(a, b), sb = playerStats(b, a);
        res = sa.games ? `<div class="card h2h"><div class="h2h-score"><div><span class="h2h-n">${sa.W}</span><span>${esc(a)}</span></div><div class="h2h-d"><span class="h2h-n">${sa.D}</span><span>draws</span></div><div><span class="h2h-n">${sb.W}</span><span>${esc(b)}</span></div></div>
          <div class="records two">
            <div class="record"><span>⚡ Quickest mate</span><b>${esc(a)}: ${sa.quickestMate ? sa.quickestMate.moves + ' moves' : '–'}<br>${esc(b)}: ${sb.quickestMate ? sb.quickestMate.moves + ' moves' : '–'}</b></div>
            <div class="record"><span>⏱️ Fastest win</span><b>${esc(a)}: ${sa.fastestWin ? fmtMs(sa.fastestWin.ms) : '–'}<br>${esc(b)}: ${sb.fastestWin ? fmtMs(sb.fastestWin.ms) : '–'}</b></div>
            <div class="record"><span>🔥 Current run</span><b>${sa.streak && sa.streakType === 'W' ? `${esc(a)} has won ${sa.streak} in a row` : sb.streak && sb.streakType === 'W' ? `${esc(b)} has won ${sb.streak} in a row` : 'No winning streak'}</b></div>
          </div></div><h3 class="group-title">Their games</h3><div class="game-list">${sa.recent.map(g => gameRow(g, a)).join('')}</div>`
          : `<p class="muted">${esc(a)} and ${esc(b)} haven’t played each other yet.</p>`;
      }
      body = `<div class="h2h-pick">${sel(0)}<span class="muted">v</span>${sel(1)}</div>${res}`;
    } else {
      const list = achievements(), got = list.filter(x => x.got).length;
      body = `<p class="muted">${got} of ${list.length} unlocked.</p><div class="awards">${list.map(a => `<div class="award ${a.got ? 'got' : ''}"><span class="aw-icon">${a.icon}</span><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div>`).join('')}</div>`;
    }
    $('historyBody').innerHTML = `<div class="chips">${tabs.map(([v, l]) => `<button class="chip" data-tab="${v}" aria-pressed="${tab === v}">${l}</button>`).join('')}</div>${body}`;
  }

  async function gameMenu(id) {
    const g = Games.get(id); if (!g) return;
    const v = await CA.modal(`${g.white.name} v ${g.black.name}`, `<p>${esc(REASONS[g.reason] || '')} · ${g.result} · ${g.fullMoves} moves${g.durationMs ? ' · ' + fmtMs(g.durationMs) : ''}<br><span class="muted">${new Date(g.date).toLocaleString('en-GB')}${g.opening ? ' · ' + esc(g.opening) : ''}</span></p>`,
      [{ label: 'Delete', value: 'del' }, { label: 'PGN', value: 'pgn' }, { label: 'Review with coach', value: 'review', gold: true }]);
    if (v === 'review') location.hash = '#/review/' + id;
    if (v === 'pgn') {
      const pgn = toPGN(g);
      const w = await CA.modal('PGN', `<textarea class="pgn-box" readonly>${esc(pgn)}</textarea>`, [{ label: 'Close', value: null }, { label: 'Download', value: 'dl' }, { label: 'Copy', value: 'copy', gold: true }]);
      if (w === 'copy') { try { await navigator.clipboard.writeText(pgn); CA.toast('PGN copied.'); } catch (e) { CA.toast('Couldn’t copy – select the text instead.'); } }
      if (w === 'dl') download(`chess-${g.white.name}-v-${g.black.name}.pgn`.replace(/\s+/g, '_'), pgn, 'application/x-chess-pgn');
    }
    if (v === 'del') {
      const ok = await CA.modal('Delete this game?', '<p>It will be removed from the history and stats.</p>', [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, gold: true }]);
      if (ok) { Games.remove(id); renderHistory(); }
    }
  }

  async function importDialog() {
    const v = await CA.modal('Import PGN', '<p class="muted">Paste one or more games in PGN format, or choose a .pgn file.</p><textarea class="pgn-box" id="pgnIn" placeholder="[Event &quot;…&quot;]\n1. e4 e5 2. Nf3 …"></textarea><input type="file" id="pgnFile" accept=".pgn,text/plain">',
      [{ label: 'Cancel', value: null }, { label: 'Import', value: 'go', gold: true }], () => {
        $('pgnFile').onchange = async e => { const f = e.target.files[0]; if (f) $('pgnIn').value = await f.text(); };
      });
    if (v !== 'go') return;
    const text = CA.lastModalValues.pgnIn || '';
    const { added, errors } = importPGN(text);
    if (added.length) CA.toast(`Imported ${added.length} game${added.length === 1 ? '' : 's'}.${errors.length ? ' Some moves couldn’t be read.' : ''}`, 3500);
    else CA.toast(errors[0] || 'No games found in that text.', 3500);
    renderHistory();
    if (added.length === 1) location.hash = '#/review/' + added[0].id;
  }

  document.addEventListener('click', async e => {
    if ($('history').hidden) return;
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; renderHistory(); return; }
    const g = e.target.closest('[data-game]'); if (g) { gameMenu(g.dataset.game); return; }
    const h = e.target.closest('[data-h]'); if (!h) return;
    const a = h.dataset.h;
    if (a === 'export') { const all = Games.all(); if (!all.length) { CA.toast('No games to export yet.'); return; } download(`chess-academy-games-${new Date().toISOString().slice(0, 10)}.pgn`, all.map(toPGN).join('\n'), 'application/x-chess-pgn'); }
    if (a === 'import') importDialog();
    if (a === 'addplayer') {
      const v = await CA.modal('Add a player', '<label class="field"><span>Name</span><input id="newPlayer" maxlength="16" autocomplete="off"></label>', [{ label: 'Cancel', value: null }, { label: 'Add', value: 'ok', gold: true }], () => setTimeout(() => $('newPlayer').focus(), 50));
      if (v === 'ok' && CA.lastModalValues.newPlayer) { Players.ensure(CA.lastModalValues.newPlayer); renderHistory(); }
    }
    if (a === 'rename') {
      const p = Players.list().find(x => x.id === h.dataset.pid); if (!p) return;
      const v = await CA.modal('Edit player', `<label class="field"><span>Name</span><input id="renamePlayer" maxlength="16" value="${esc(p.name)}"></label>`, [{ label: 'Remove player', value: 'del' }, { label: 'Cancel', value: null }, { label: 'Save', value: 'ok', gold: true }]);
      if (v === 'ok') Players.rename(p.id, CA.lastModalValues.renamePlayer);
      if (v === 'del') Players.remove(p.id);
      renderHistory();
    }
  });
  document.addEventListener('change', e => {
    if ($('history').hidden) return;
    if (e.target.id === 'hFilter') { filterName = e.target.value; renderHistory(); }
    if (e.target.dataset.h2h !== undefined) { h2h[Number(e.target.dataset.h2h)] = e.target.value; renderHistory(); }
  });

  CA.routes.history = () => { renderHistory(); CA.showScreen('history'); };
  CA.History = { Players, Games, recordGame, playerStats, estimatedRating, achievements, toPGN, parsePGN, importPGN, download, fmtMs, outcomeFor, sideOf, REASONS, LEVEL_ELO };
})();
