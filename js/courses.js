/* Chess Academy – beginner course and tactics lessons.
   Course types:
     challenge – only your pieces move; capture every black piece (or promote) in as few moves as you can
     guided    – follow a line with explanations (same as the guided endgames)
     drill     – reach a goal against the computer (same as the endgame drills) */
(function (root) {
  'use strict';
  const COURSE = [
    { id: 'c-rook', name: 'The rook', type: 'challenge', side: 'w', goal: 'captureAll', par: 3,
      fen: '8/8/p4p2/8/8/8/5p2/R7 w - - 0 1',
      intro: 'The rook moves in straight lines – up, down, left or right – as far as it likes. It can’t jump over pieces.',
      summary: 'Straight lines, as far as you like.' },
    { id: 'c-bishop', name: 'The bishop', type: 'challenge', side: 'w', goal: 'captureAll', par: 3,
      fen: '3p4/8/8/6p1/8/4p3/8/2B5 w - - 0 1',
      intro: 'The bishop moves diagonally, as far as it likes. A bishop stays on the same colour square all game.',
      summary: 'Diagonals only.' },
    { id: 'c-queen', name: 'The queen', type: 'challenge', side: 'w', goal: 'captureAll', par: 3,
      fen: '1p6/8/3p4/8/8/8/7p/3Q4 w - - 0 1',
      intro: 'The queen is the most powerful piece: she moves like a rook and a bishop combined.',
      summary: 'Rook plus bishop.' },
    { id: 'c-knight', name: 'The knight', type: 'challenge', side: 'w', goal: 'captureAll', par: 4,
      fen: '8/7p/5p2/8/4p3/2p5/8/1N6 w - - 0 1',
      intro: 'The knight moves in an L shape: two squares one way, then one square to the side. It is the only piece that can jump over others.',
      summary: 'The L-shaped jump.' },
    { id: 'c-king', name: 'The king', type: 'challenge', side: 'w', goal: 'captureAll', par: 3,
      fen: '8/8/8/8/4p3/3p4/3p4/4K3 w - - 0 1',
      intro: 'The king moves one square in any direction. He is slow, but he is the most important piece: if he is trapped, you lose.',
      summary: 'One square at a time.' },
    { id: 'c-pawn', name: 'The pawn', type: 'challenge', side: 'w', goal: 'captureAll', par: 3,
      fen: '8/8/8/4p3/8/3p4/4P3/8 w - - 0 1',
      intro: 'Pawns move straight forward one square (or two on their first move), but capture diagonally forward.',
      summary: 'Forward to move, diagonal to capture.' },
    { id: 'c-promote', name: 'Promotion', type: 'challenge', side: 'w', goal: 'promote', par: 2,
      fen: '8/8/P7/8/8/8/8/8 w - - 0 1',
      intro: 'When a pawn reaches the far side of the board it becomes a queen (or a rook, bishop or knight – your choice). March this pawn to the end.',
      summary: 'Turn a pawn into a queen.' },
    { id: 'c-castle', name: 'Castling', type: 'guided', side: 'w',
      fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1',
      summary: 'A special move that tucks your king away and brings a rook into play.',
      moves: [
        ['O-O', 'Castling: the king moves two squares towards a rook, and the rook jumps over to the other side of the king. You can only castle if neither piece has moved, the squares between are empty, and your king isn’t in check or passing through an attacked square.'],
        ['O-O-O', 'Black castles on the other side (queenside). The king moves two squares to c8 and the rook lands on d8.']
      ] },
    { id: 'c-ep', name: 'En passant', type: 'guided', side: 'w',
      fen: 'rnbqkbnr/pppppppp/8/4P3/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3',
      summary: 'The strangest rule in chess: capturing a pawn “in passing”.',
      moves: [
        ['d5', 'Black’s pawn jumps two squares and lands right next to yours, trying to sneak past.'],
        ['exd6', 'En passant! A pawn on its fifth rank can capture an enemy pawn that has just moved two squares past it, as if it had only moved one. You must do it straight away or lose the chance.']
      ] },
    { id: 'c-check', name: 'Getting out of check', type: 'guided', side: 'w',
      fen: '4k3/8/8/4r3/8/2B5/8/4K3 w - - 0 1',
      summary: 'Three ways to escape when your king is attacked.',
      moves: [
        ['Bxe5', 'Your king was in check from the rook. There are three ways out of check: move the king, block the attack, or capture the attacker. Capturing is best here – it wins a whole rook!']
      ] },
    { id: 'c-mate1', name: 'Checkmate: back rank', type: 'drill', side: 'w', goal: 'mate', maxMoves: 1,
      fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
      summary: 'Checkmate means the king is in check and can’t escape. Find the mate in one.',
      tips: ['Black’s king is stuck behind its own pawns.', 'A rook on the back rank gives check that can’t be blocked or escaped.'] },
    { id: 'c-mate2', name: 'Checkmate: king and queen', type: 'drill', side: 'w', goal: 'mate', maxMoves: 1,
      fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1',
      summary: 'Your king and queen work together. Find the mate in one.',
      tips: ['Your king already covers a7 and b7.', 'Check along the back rank – the queen covers b8 as well.'] },
    { id: 'c-mate3', name: 'Checkmate: smothered', type: 'drill', side: 'w', goal: 'mate', maxMoves: 1,
      fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
      summary: 'Sometimes the king is trapped by its own pieces. Find the knight mate.',
      tips: ['The king is surrounded by its own rook and pawns.', 'Only a knight can check without being blocked.'] }
  ];

  const TACTICS = [
    { id: 't-fork', name: 'The fork', type: 'guided', side: 'w', level: 'Beginner',
      fen: '4k3/5ppp/4q3/1N6/8/8/5PPP/R5K1 w - - 0 1',
      summary: 'One piece attacks two things at once. Knights are brilliant at it.',
      moves: [
        ['Nc7+', 'A fork! The knight checks the king and attacks the queen at the same time.'],
        ['Kd7', 'Black has to get out of check, so it can’t save the queen.'],
        ['Nxe6', 'Win the queen. Look for forks whenever two enemy pieces are a knight’s jump from the same square.']
      ] },
    { id: 't-pin', name: 'The pin', type: 'guided', side: 'w', level: 'Beginner',
      fen: '4k3/8/2n5/1B6/3P4/8/8/4K3 w - - 0 1',
      summary: 'A pinned piece can’t move without exposing something more valuable behind it.',
      moves: [
        ['d5', 'The knight is pinned to its king by your bishop, so it can’t run away from the pawn.'],
        ['Kd7', 'Black tries to unpin by moving the king – but it’s too late.'],
        ['dxc6+', 'The pawn captures the knight, with check. Pins win material because the pinned piece is a sitting duck.']
      ] },
    { id: 't-skewer', name: 'The skewer', type: 'guided', side: 'w', level: 'Beginner',
      fen: '8/q6p/8/8/3k4/6B1/7P/4K3 w - - 0 1',
      summary: 'Like a pin in reverse: attack a valuable piece so it moves and exposes the one behind.',
      moves: [
        ['Bf2+', 'Check along the diagonal. The black king and queen are on the same line.'],
        ['Kd5', 'The king must step out of the way…'],
        ['Bxa7', '…and the queen behind it falls. That’s a skewer.']
      ] },
    { id: 't-discovered', name: 'Discovered attack', type: 'guided', side: 'w', level: 'Intermediate',
      fen: '3q3k/pp6/8/8/3N4/8/6PP/B3K3 w - - 0 1',
      summary: 'Move one piece out of the way to unleash another – and make a threat with both.',
      moves: [
        ['Ne6+', 'The knight moves and uncovers check from your bishop on a1 – and the knight now attacks the queen!'],
        ['Kg8', 'Black has to deal with the check first.'],
        ['Nxd8', 'Win the queen. A discovered check is one of the most powerful tactics in chess.']
      ] },
    { id: 't-backrank', name: 'Back-rank mate', type: 'drill', side: 'w', level: 'Beginner', goal: 'mate', maxMoves: 1,
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      summary: 'A king hiding behind three pawns can be trapped on its own back rank.',
      tips: ['The black king has no escape square: its pawns block f7, g7 and h7.', 'Put your rook on the eighth rank.'] },
    { id: 't-smothered', name: 'Smothered mate', type: 'guided', side: 'w', level: 'Advanced',
      fen: '5r1k/6pp/8/6N1/2Q5/8/8/6K1 w - - 0 1',
      summary: 'Philidor’s Legacy: a queen sacrifice that leaves the king smothered by its own pieces.',
      moves: [
        ['Nf7+', 'Check! The knight forks the king and the queen’s path.'],
        ['Kg8', 'The king steps out. (Taking with the rook would lose material.)'],
        ['Nh6+', 'Double check – from the knight and from your queen on c4. The king must move.'],
        ['Kh8', 'The only square.'],
        ['Qg8+', 'The amazing queen sacrifice! The knight guards g8, so only the rook can take.'],
        ['Rxg8', 'Black must capture – and now the king is boxed in by its own rook and pawns.'],
        ['Nf7#', 'Smothered mate! The king can’t move because its own pieces are in the way.']
      ] },
    { id: 't-doublecheck', name: 'Double check', type: 'drill', side: 'w', level: 'Intermediate', goal: 'mate', maxMoves: 1,
      fen: '3qkb1r/pppp1ppp/8/8/4N3/8/PPP2PPP/4R1K1 w - - 0 1',
      summary: 'Two pieces give check at once, so it can’t be blocked or captured – the king must move. Find the mate in one.',
      tips: ['Your rook on e1 is hidden behind the knight.', 'Move the knight so that it gives check too. The king has nowhere to go.'] }
  ];

  root.Lessons = root.Lessons || {};
  root.Lessons.COURSE = COURSE;
  root.Lessons.TACTICS = TACTICS;
  if (typeof module !== 'undefined' && module.exports) module.exports = { COURSE, TACTICS };
})(typeof self !== 'undefined' ? self : this);
