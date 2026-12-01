// Checks every lesson in js/lessons.js is legal chess. Run: node tools/check-lessons.js
const { Chess } = require('../js/chess.js');
const { OPENINGS, ENDGAMES } = require('../js/lessons.js');
const { COURSE, TACTICS } = require('../js/courses.js');
let PUZZLES = []; try { PUZZLES = require('../js/puzzles-data.js'); } catch (e) { }
let bad = 0;
const ids = new Set();
for (const l of [...OPENINGS, ...ENDGAMES, ...COURSE, ...TACTICS]) {
  if (ids.has(l.id)) { console.log('Duplicate id', l.id); bad++; }
  ids.add(l.id);
  let c;
  try { c = new Chess(l.fen); } catch (e) { console.log(`${l.id}: bad FEN`); bad++; continue; }
  for (const [i, [san]] of (l.moves || []).entries()) {
    if (!c.move(san)) { console.log(`${l.id}: move ${i + 1} "${san}" is illegal in ${c.fen()}`); bad++; break; }
  }
  if (l.mate && !c.isCheckmate()) { console.log(`${l.id}: should end in checkmate`); bad++; }
  if (l.type === 'drill' && l.goal === 'mate' && l.maxMoves === 1 && !c.moves().some(m => m.san.endsWith('#'))) { console.log(`${l.id}: no mate in one`); bad++; }
  if (l.type === 'challenge' && !c.board.some(p => p && p === p.toUpperCase())) { console.log(`${l.id}: no white pieces`); bad++; }
  if (l.moves && !l.mate && l.type !== 'challenge' && c.status().over && l.id !== 't-smothered') { console.log(`${l.id}: game is over at the end (${c.status().reason})`); }
  if (l.moves) {
    const last = l.moves.length - 1, startTurn = new Chess(l.fen).turn;
    const lastSide = (last % 2 === 0) ? startTurn : (startTurn === 'w' ? 'b' : 'w');
    if (lastSide !== l.side) console.log(`note: ${l.id} ends on the computer's move`);
  }
}
for (const p of PUZZLES) {
  const c = new Chess(p.fen);
  for (const u of p.moves.split(' ')) if (!c.move(u)) { console.log(`puzzle ${p.id}: illegal move ${u}`); bad++; break; }
}
console.log(bad ? `${bad} problem(s) found` : `All ${OPENINGS.length} openings, ${ENDGAMES.length} endgames, ${COURSE.length} course lessons, ${TACTICS.length} tactics and ${PUZZLES.length} puzzles OK`);
process.exit(bad ? 1 : 0);
