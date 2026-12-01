// Checks every lesson in js/lessons.js is legal chess. Run: node tools/check-lessons.js
const { Chess } = require('../js/chess.js');
const { OPENINGS, ENDGAMES } = require('../js/lessons.js');
let bad = 0;
const ids = new Set();
for (const l of [...OPENINGS, ...ENDGAMES]) {
  if (ids.has(l.id)) { console.log('Duplicate id', l.id); bad++; }
  ids.add(l.id);
  let c;
  try { c = new Chess(l.fen); } catch (e) { console.log(`${l.id}: bad FEN`); bad++; continue; }
  for (const [i, [san]] of (l.moves || []).entries()) {
    if (!c.move(san)) { console.log(`${l.id}: move ${i + 1} "${san}" is illegal in ${c.fen()}`); bad++; break; }
  }
  if (l.mate && !c.isCheckmate()) { console.log(`${l.id}: should end in checkmate`); bad++; }
  if (l.moves && !l.mate && c.status().over) { console.log(`${l.id}: game is over at the end (${c.status().reason})`); }
  if (l.moves) {
    const last = l.moves.length - 1, startTurn = new Chess(l.fen).turn;
    const lastSide = (last % 2 === 0) ? startTurn : (startTurn === 'w' ? 'b' : 'w');
    if (lastSide !== l.side) console.log(`note: ${l.id} ends on the computer's move`);
  }
}
console.log(bad ? `${bad} problem(s) found` : `All ${OPENINGS.length} openings and ${ENDGAMES.length} endgames OK`);
process.exit(bad ? 1 : 0);
