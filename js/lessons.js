/* Chess Academy – lesson content.
   To add or change a lesson, edit this file. Each move is ['SAN', 'why it is played'].
   'side' is the colour the learner plays. Run `node tools/check-lessons.js` to check every line is legal. */
(function (root) {
  'use strict';

  const OPENINGS = [
    // ---------- 1.e4 for White ----------
    {
      id: 'italian', group: 'White · 1.e4', name: 'Italian Game', eco: 'C54', side: 'w', level: 'Beginner',
      summary: 'The classic first opening: quick development, a bishop aimed at f7 and a fight for the centre.',
      moves: [
        ['e4', 'Claim the centre and open lines for your queen and light-squared bishop.'],
        ['e5', 'Black mirrors you, fighting for the same central squares.'],
        ['Nf3', 'Develop with a threat: the knight attacks the pawn on e5.'],
        ['Nc6', 'Black defends e5 while developing a piece.'],
        ['Bc4', 'The Italian bishop aims at f7 – the weakest square in Black’s camp, guarded only by the king.'],
        ['Bc5', 'The Giuoco Piano (“quiet game”): Black’s bishop eyes f2 in return.'],
        ['c3', 'Prepare d4 to build a big pawn centre.'],
        ['Nf6', 'Black counterattacks your e4 pawn.'],
        ['d4', 'Strike in the centre now, while Black’s king is still in the middle.'],
        ['exd4', 'Black takes; otherwise the e5 pawn would fall.'],
        ['cxd4', 'Recapture with a pawn: you now have the ideal centre with pawns on d4 and e4.'],
        ['Bb4+', 'The attacked bishop escapes with check.'],
        ['Bd2', 'Block the check and offer to trade bishops.'],
        ['Bxd2+', 'Black trades.'],
        ['Nbxd2', 'Recapture while developing. The knight also guards e4.'],
        ['d5', 'Black’s key freeing move, hitting your centre before it gets too strong.']
      ],
      plan: 'Next, exd5 Nxd5 and Qb3 keeps up the pressure on d5 and f7. Castle soon and put rooks on the centre files.'
    },
    {
      id: 'ruy', group: 'White · 1.e4', name: 'Ruy Lopez (Spanish)', eco: 'C84', side: 'w', level: 'Intermediate',
      summary: 'Five hundred years old and still a world-championship favourite: slow, deep pressure on Black’s centre.',
      moves: [
        ['e4', 'Take the centre.'],
        ['e5', 'Black does the same.'],
        ['Nf3', 'Develop and attack e5.'],
        ['Nc6', 'Defend e5.'],
        ['Bb5', 'The Spanish bishop attacks the knight that defends e5 – long-term pressure rather than a quick threat.'],
        ['a6', 'The Morphy Defence asks the bishop what it wants.'],
        ['Ba4', 'Keep the bishop on the same diagonal, still pressing on c6.'],
        ['Nf6', 'Develop and attack e4.'],
        ['O-O', 'Castle first. If ...Nxe4, Re1 wins the piece back with interest.'],
        ['Be7', 'The Closed Ruy Lopez: Black gets ready to castle.'],
        ['Re1', 'Now e4 is really defended, and Bxc6 followed by Nxe5 becomes a threat.'],
        ['b5', 'Black chases the bishop away to end the pressure on c6.'],
        ['Bb3', 'The bishop lands on its best diagonal, still aiming at f7.'],
        ['d6', 'Black supports e5 firmly.'],
        ['c3', 'Prepare d4 and give the bishop a retreat square on c2.'],
        ['O-O', 'Black castles.'],
        ['h3', 'A key quiet move: it stops ...Bg4 pinning your f3 knight, so d4 can follow.']
      ],
      plan: 'Play d4, then manoeuvre the queen’s knight Nbd2–f1–g3 towards the kingside.'
    },
    {
      id: 'scotch', group: 'White · 1.e4', name: 'Scotch Game', eco: 'C45', side: 'w', level: 'Beginner',
      summary: 'Open the centre straight away with d4 – direct, easy to learn and full of active play.',
      moves: [
        ['e4', 'Take the centre.'],
        ['e5', 'Black copies.'],
        ['Nf3', 'Attack e5.'],
        ['Nc6', 'Defend e5.'],
        ['d4', 'Open the centre immediately instead of manoeuvring slowly.'],
        ['exd4', 'Black takes – otherwise dxe5 wins a pawn.'],
        ['Nxd4', 'Recapture with a powerful central knight.'],
        ['Nf6', 'Black develops and attacks e4.'],
        ['Nxc6', 'Trade first, so your e5 push comes with gain of time.'],
        ['bxc6', 'Black recaptures towards the centre, but the queenside pawns are now split.'],
        ['e5', 'Kick the f6 knight away from its best square.'],
        ['Qe7', 'Black pins the e5 pawn against your king.'],
        ['Qe2', 'Break the pin and defend e5.'],
        ['Nd5', 'The knight finds a central post.'],
        ['c4', 'Kick the knight again and gain space on the queenside.']
      ],
      plan: 'Black usually retreats with ...Nb6 or plays ...Ba6. You have more space and the healthier pawns.'
    },
    {
      id: 'evans', group: 'White · 1.e4', name: 'Evans Gambit', eco: 'C51', side: 'w', level: 'Intermediate',
      summary: 'A romantic pawn sacrifice from the Italian Game: give a pawn, gain time, attack.',
      moves: [
        ['e4', 'Take the centre.'],
        ['e5', 'Black copies.'],
        ['Nf3', 'Attack e5.'],
        ['Nc6', 'Defend e5.'],
        ['Bc4', 'Aim at f7.'],
        ['Bc5', 'Black aims at f2.'],
        ['b4', 'The Evans Gambit: offer a pawn to drag the bishop away and win time.'],
        ['Bxb4', 'Black accepts the pawn.'],
        ['c3', 'Hit the bishop again and prepare d4.'],
        ['Ba5', 'The bishop retreats but keeps an eye on c3.'],
        ['d4', 'Blow open the centre.'],
        ['exd4', 'Black grabs a second pawn.'],
        ['O-O', 'Castle and get ready to bring your rooks into the open centre. You are two pawns down but far ahead in development.']
      ],
      plan: 'Typical ideas: Qb3 hitting f7, Ba3 to stop Black castling, and a fast attack before Black finishes developing.'
    },
    {
      id: 'kings-gambit', group: 'White · 1.e4', name: 'King’s Gambit', eco: 'C39', side: 'w', level: 'Advanced',
      summary: 'The boldest opening of all: give up the f-pawn to open lines towards Black’s king.',
      moves: [
        ['e4', 'Take the centre.'],
        ['e5', 'Black copies.'],
        ['f4', 'The King’s Gambit: offer a pawn to remove Black’s e5 pawn and open the f-file.'],
        ['exf4', 'Accepted.'],
        ['Nf3', 'Develop and stop ...Qh4+.'],
        ['g5', 'Black tries to hold on to the extra pawn.'],
        ['h4', 'Undermine the g5 pawn at once.'],
        ['g4', 'Black pushes forward with gain of time.'],
        ['Ne5', 'The Kieseritzky: the knight jumps to a strong central square.'],
        ['Nf6', 'Black develops and eyes e4.'],
        ['Bc4', 'Aim at f7 again.'],
        ['d5', 'Black gives a pawn back to block the bishop and open lines.'],
        ['exd5', 'Take it.'],
        ['Bd6', 'Black challenges your strong knight on e5.'],
        ['d4', 'Support the knight and open the way for your c1 bishop to win back f4.']
      ],
      plan: 'Next comes Bxf4 or Nxg4 to regain material with a lively, open position.'
    },
    // ---------- Black against 1.e4 ----------
    {
      id: 'najdorf', group: 'Black · against 1.e4', name: 'Sicilian Najdorf', eco: 'B90', side: 'b', level: 'Advanced',
      summary: 'The fighting choice of Fischer and Kasparov: an unbalanced game where Black plays to win.',
      moves: [
        ['e4', 'White takes the centre.'],
        ['c5', 'The Sicilian: fight for d4 from the side and create an unbalanced game.'],
        ['Nf3', 'White prepares d4.'],
        ['d6', 'Control e5 and open a path for your c8 bishop.'],
        ['d4', 'White opens the centre.'],
        ['cxd4', 'Swap a wing pawn for a centre pawn – a good trade for Black in the long run.'],
        ['Nxd4', 'White’s knight is centralised.'],
        ['Nf6', 'Develop and attack e4.'],
        ['Nc3', 'White defends e4.'],
        ['a6', 'The Najdorf move: control b5 and prepare ...e5 or ...b5.'],
        ['Be3', 'The English Attack: White plans f3, Qd2, castling queenside and a pawn storm.'],
        ['e5', 'Kick the knight and take central space. The d5 square becomes the key battleground.'],
        ['Nb3', 'The knight retreats.'],
        ['Be6', 'Fight for d5.'],
        ['f3', 'White supports e4 and prepares g4.'],
        ['Be7', 'Develop and get ready to castle.']
      ],
      plan: 'Castle, play ...Nbd7 and counterattack on the queenside with ...b5 and ...b4.'
    },
    {
      id: 'french', group: 'Black · against 1.e4', name: 'French Defence', eco: 'C14', side: 'b', level: 'Intermediate',
      summary: 'Solid and strategic: build a pawn chain, then attack White’s chain at its base.',
      moves: [
        ['e4', 'White takes the centre.'],
        ['e6', 'The French: prepare ...d5 with solid support.'],
        ['d4', 'White builds a classical centre.'],
        ['d5', 'Challenge e4 straight away.'],
        ['Nc3', 'White defends e4.'],
        ['Nf6', 'Add more pressure on e4.'],
        ['Bg5', 'White pins your knight.'],
        ['Be7', 'Break the pin.'],
        ['e5', 'White gains space and kicks the knight.'],
        ['Nfd7', 'Retreat, ready to hit e5 with ...c5 or ...f6.'],
        ['Bxe7', 'White trades bishops.'],
        ['Qxe7', 'Recapture.'],
        ['f4', 'White over-protects e5.'],
        ['O-O', 'Castle your king to safety.'],
        ['Nf3', 'White develops.'],
        ['c5', 'The thematic French break: attack White’s pawn chain at its base on d4.']
      ],
      plan: 'Follow up with ...Nc6 and pile up on d4. Later ...f6 can hit the other end of the chain.'
    },
    {
      id: 'caro', group: 'Black · against 1.e4', name: 'Caro-Kann Defence', eco: 'B19', side: 'b', level: 'Beginner',
      summary: 'Rock-solid: like the French, but your light-squared bishop gets out first.',
      moves: [
        ['e4', 'White takes the centre.'],
        ['c6', 'The Caro-Kann: prepare ...d5 without shutting in your c8 bishop.'],
        ['d4', 'White builds a centre.'],
        ['d5', 'Challenge e4.'],
        ['Nc3', 'White defends e4.'],
        ['dxe4', 'Release the tension.'],
        ['Nxe4', 'White recaptures.'],
        ['Bf5', 'Develop the bishop outside your pawn chain before playing ...e6.'],
        ['Ng3', 'White gains time by hitting the bishop.'],
        ['Bg6', 'Retreat to a safe diagonal.'],
        ['h4', 'White threatens h5 to trap your bishop.'],
        ['h6', 'Give the bishop a bolt-hole on h7.'],
        ['Nf3', 'White develops.'],
        ['Nd7', 'Prepare ...Ngf6 and stop White’s knight landing on e5.'],
        ['h5', 'White grabs kingside space.'],
        ['Bh7', 'Retreat.'],
        ['Bd3', 'White offers to trade bishops.'],
        ['Bxd3', 'Trade.'],
        ['Qxd3', 'White recaptures.'],
        ['e6', 'Complete your solid pawn structure. Your position has no weaknesses.']
      ],
      plan: 'Continue with ...Ngf6, ...Qc7 and often castle queenside.'
    },
    {
      id: 'scandi', group: 'Black · against 1.e4', name: 'Scandinavian Defence', eco: 'B01', side: 'b', level: 'Beginner',
      summary: 'Hit e4 on move one. Simple, direct and easy to remember.',
      moves: [
        ['e4', 'White takes the centre.'],
        ['d5', 'The Scandinavian: challenge e4 at once.'],
        ['exd5', 'White takes.'],
        ['Qxd5', 'Recapture with the queen.'],
        ['Nc3', 'White develops and attacks your queen.'],
        ['Qa5', 'Step aside to a useful square that eyes the e1–a5 diagonal.'],
        ['d4', 'White takes the centre.'],
        ['Nf6', 'Develop.'],
        ['Nf3', 'White develops.'],
        ['c6', 'Give your queen a retreat on c7 and control d5 and b5.'],
        ['Bc4', 'White develops the bishop.'],
        ['Bf5', 'Get your bishop out before playing ...e6.'],
        ['Bd2', 'White prepares Nd5 tricks against your queen.'],
        ['e6', 'Solid: now your queen has the d8 square too.']
      ],
      plan: 'Continue with ...Nbd7 and ...Bb4 or ...Be7, then castle.'
    },
    // ---------- 1.d4 and others for White ----------
    {
      id: 'qgd', group: 'White · 1.d4 and others', name: 'Queen’s Gambit Declined', eco: 'D63', side: 'w', level: 'Intermediate',
      summary: 'Classical 1.d4: press on d5, develop smoothly and use the c-file.',
      moves: [
        ['d4', 'Take the centre with the queen’s pawn.'],
        ['d5', 'Black does the same.'],
        ['c4', 'The Queen’s Gambit: offer a wing pawn to remove Black’s centre pawn.'],
        ['e6', 'Declined: Black keeps a strong point on d5.'],
        ['Nc3', 'Add pressure on d5.'],
        ['Nf6', 'Defend d5.'],
        ['Bg5', 'Pin the knight to increase pressure on d5.'],
        ['Be7', 'Break the pin.'],
        ['e3', 'Open a path for your f1 bishop.'],
        ['O-O', 'Black castles.'],
        ['Nf3', 'Develop.'],
        ['Nbd7', 'Black prepares ...c5 or ...e5 later.'],
        ['Rc1', 'Put the rook on the c-file, which is likely to open.'],
        ['c6', 'Black strengthens d5.'],
        ['Bd3', 'Develop. You’re ready to castle.'],
        ['dxc4', 'Black gives up the centre to gain a tempo on your bishop.'],
        ['Bxc4', 'Recapture.'],
        ['Nd5', 'Capablanca’s freeing idea: trade pieces to ease Black’s cramped position.']
      ],
      plan: 'Usually Bxe7 Qxe7 O-O, then aim for e4 and pressure on the c-file.'
    },
    {
      id: 'london', group: 'White · 1.d4 and others', name: 'London System', eco: 'D02', side: 'w', level: 'Beginner',
      summary: 'One set-up against almost anything: easy to learn, hard to break.',
      moves: [
        ['d4', 'Take the centre.'],
        ['d5', 'Black does the same.'],
        ['Bf4', 'The London bishop: develop it outside the pawn chain before playing e3.'],
        ['Nf6', 'Black develops.'],
        ['e3', 'Build a solid pawn pyramid and open your other bishop.'],
        ['e6', 'Black copies the idea.'],
        ['Nf3', 'Develop.'],
        ['c5', 'Black challenges d4.'],
        ['c3', 'Keep d4 solidly protected.'],
        ['Nc6', 'Black adds pressure on d4.'],
        ['Nbd2', 'Develop, supporting a later e4 or Ne5.'],
        ['Bd6', 'Black offers a bishop trade.'],
        ['Bg3', 'Keep your bishop. If Black takes, hxg3 opens the h-file for your rook.'],
        ['O-O', 'Black castles.'],
        ['Bd3', 'The bishop points at h7, Black’s king side.']
      ],
      plan: 'Castle, then Ne5 and Qf3 or Qe2 with ideas of a kingside attack.'
    },
    {
      id: 'qga', group: 'White · 1.d4 and others', name: 'Queen’s Gambit Accepted', eco: 'D27', side: 'w', level: 'Beginner',
      summary: 'Black takes the gambit pawn – learn how to win it back with a great centre.',
      moves: [
        ['d4', 'Take the centre.'],
        ['d5', 'Black does the same.'],
        ['c4', 'Offer the c-pawn.'],
        ['dxc4', 'Accepted: Black takes, but usually can’t keep the pawn.'],
        ['Nf3', 'Stop ...e5, Black’s best freeing move.'],
        ['Nf6', 'Black develops.'],
        ['e3', 'Open a path for your bishop to recapture on c4.'],
        ['e6', 'Black opens a path for the dark-squared bishop.'],
        ['Bxc4', 'Pawn won back. Your bishop is active and you have a nice centre.'],
        ['c5', 'Black strikes at d4.'],
        ['O-O', 'King to safety.'],
        ['a6', 'Black prepares ...b5 to gain queenside space.']
      ],
      plan: 'Play a4 to stop ...b5 or Qe2 with ideas of e4 and Rd1.'
    },
    {
      id: 'english', group: 'White · 1.d4 and others', name: 'English Opening', eco: 'A29', side: 'w', level: 'Intermediate',
      summary: 'Start with c4 and control the centre from the flank – a Sicilian with an extra move.',
      moves: [
        ['c4', 'The English: control d5 from the side.'],
        ['e5', 'Black takes the centre – a Sicilian with colours reversed.'],
        ['Nc3', 'Add control of d5.'],
        ['Nf6', 'Black develops.'],
        ['g3', 'Prepare to fianchetto your bishop on the long diagonal.'],
        ['d5', 'Black takes the centre.'],
        ['cxd5', 'Trade a wing pawn for Black’s centre pawn.'],
        ['Nxd5', 'Black recaptures.'],
        ['Bg2', 'The bishop puts pressure on d5 and the whole long diagonal.'],
        ['Nb6', 'The knight steps back from the pressure.'],
        ['Nf3', 'Attack e5.'],
        ['Nc6', 'Defend e5.'],
        ['O-O', 'Castle.'],
        ['Be7', 'Black gets ready to castle too.']
      ],
      plan: 'Play d3, a3 and b4 to gain space on the queenside, where your bishop is strongest.'
    },
    // ---------- Black against 1.d4 ----------
    {
      id: 'kid', group: 'Black · against 1.d4', name: 'King’s Indian Defence', eco: 'E97', side: 'b', level: 'Advanced',
      summary: 'Let White build a big centre, then hit back and attack the king.',
      moves: [
        ['d4', 'White takes the centre.'],
        ['Nf6', 'Control e4 with a piece instead of a pawn.'],
        ['c4', 'White grabs more space.'],
        ['g6', 'Prepare to fianchetto your bishop.'],
        ['Nc3', 'White develops.'],
        ['Bg7', 'The bishop on the long diagonal will be a monster later.'],
        ['e4', 'White builds a big centre.'],
        ['d6', 'Let White have it for now – you will strike back soon.'],
        ['Nf3', 'White develops.'],
        ['O-O', 'King to safety first.'],
        ['Be2', 'White develops.'],
        ['e5', 'The key counter-punch in the centre.'],
        ['O-O', 'White castles.'],
        ['Nc6', 'Pile up on d4.'],
        ['d5', 'White closes the centre and gains space.'],
        ['Ne7', 'The knight heads for the kingside to support ...f5.']
      ],
      plan: 'Play ...Nd7 (or ...Ne8) and ...f5, then storm the kingside. White will attack on the queenside.'
    },
    {
      id: 'slav', group: 'Black · against 1.d4', name: 'Slav Defence', eco: 'D18', side: 'b', level: 'Intermediate',
      summary: 'Defend d5 with the c-pawn and keep your light-squared bishop free.',
      moves: [
        ['d4', 'White takes the centre.'],
        ['d5', 'Hold the centre.'],
        ['c4', 'White offers the Queen’s Gambit.'],
        ['c6', 'The Slav: defend d5 with a pawn and keep your c8 bishop free.'],
        ['Nf3', 'White develops.'],
        ['Nf6', 'Develop.'],
        ['Nc3', 'White adds pressure on d5.'],
        ['dxc4', 'Take the pawn now – White can’t win it back immediately.'],
        ['a4', 'White stops ...b5, which would hold the pawn.'],
        ['Bf5', 'Develop the bishop outside the pawn chain.'],
        ['e3', 'White prepares to win back c4.'],
        ['e6', 'Open a path for your other bishop.'],
        ['Bxc4', 'White wins the pawn back.'],
        ['Bb4', 'Pin the c3 knight.'],
        ['O-O', 'White castles.'],
        ['O-O', 'You castle too. A solid, healthy position.']
      ],
      plan: 'Continue with ...Nbd7, ...Qe7 and aim for ...e5 to free your game.'
    },
    {
      id: 'nimzo', group: 'Black · against 1.d4', name: 'Nimzo-Indian Defence', eco: 'E53', side: 'b', level: 'Advanced',
      summary: 'Pin the knight that guards e4 and fight for the centre with pieces.',
      moves: [
        ['d4', 'White takes the centre.'],
        ['Nf6', 'Control e4.'],
        ['c4', 'White grabs space.'],
        ['e6', 'Prepare ...Bb4 or ...d5.'],
        ['Nc3', 'White prepares e4.'],
        ['Bb4', 'The Nimzo-Indian: pin the knight that defends e4.'],
        ['e3', 'The Rubinstein: White develops solidly.'],
        ['O-O', 'King to safety.'],
        ['Bd3', 'White develops.'],
        ['d5', 'Take your share of the centre.'],
        ['Nf3', 'White develops.'],
        ['c5', 'Strike at d4.'],
        ['O-O', 'White castles.'],
        ['Nc6', 'Develop and add pressure on d4.']
      ],
      plan: 'Black often trades on c4 and d4 to open lines for the pieces.'
    },
    // ---------- Traps and tricks ----------
    {
      id: 'scholar', group: 'Traps and tricks', name: 'Scholar’s Mate', eco: 'C20', side: 'w', level: 'Beginner', mate: true,
      summary: 'The four-move checkmate every beginner meets. Learn it so you can spot it.',
      moves: [
        ['e4', 'Open lines for the queen and bishop.'],
        ['e5', 'Black copies.'],
        ['Bc4', 'Aim the bishop at f7.'],
        ['Nc6', 'Black develops but doesn’t notice the danger.'],
        ['Qh5', 'Now the queen also attacks f7 – two attackers, and only the king defends it.'],
        ['Nf6', 'A blunder! Black attacks the queen but ignores f7.'],
        ['Qxf7#', 'Checkmate! The bishop protects the queen, so the king can’t take it.']
      ],
      plan: 'Against a careful opponent this doesn’t work: see “Stopping Scholar’s Mate”.'
    },
    {
      id: 'scholar-defence', group: 'Traps and tricks', name: 'Stopping Scholar’s Mate', eco: 'C20', side: 'b', level: 'Beginner',
      summary: 'How to stop the early queen attack – and make White regret it.',
      moves: [
        ['e4', 'White opens up.'],
        ['e5', 'Take your share of the centre.'],
        ['Qh5', 'An early queen sortie, attacking e5 and eyeing f7.'],
        ['Nc6', 'Defend e5 first.'],
        ['Bc4', 'Now Qxf7 mate is threatened.'],
        ['g6', 'Block the queen’s path to f7 and attack it.'],
        ['Qf3', 'The queen tries again at f7.'],
        ['Nf6', 'Block the f-file. f7 is safe, and your knight is developed with gain of time.']
      ],
      plan: 'Develop with ...Bg7, ...O-O and ...d6. White’s queen will keep getting kicked around.'
    },
    {
      id: 'fools', group: 'Traps and tricks', name: 'Fool’s Mate', eco: 'A00', side: 'b', level: 'Beginner', mate: true,
      summary: 'The fastest checkmate in chess – two moves – and why you never weaken your king early.',
      moves: [
        ['f3', 'A weak first move that opens the e1–h4 diagonal to White’s king.'],
        ['e5', 'Open a line for your queen.'],
        ['g4', 'Another weakening move. The diagonal is now wide open.'],
        ['Qh4#', 'Checkmate! Nothing can block or capture the queen.']
      ],
      plan: 'Lesson: in the opening, don’t move the pawns in front of your king.'
    },
    {
      id: 'legal', group: 'Traps and tricks', name: 'Légal’s Mate', eco: 'C41', side: 'w', level: 'Intermediate', mate: true,
      summary: 'Sacrifice your queen to deliver mate with three minor pieces.',
      moves: [
        ['e4', 'Take the centre.'],
        ['e5', 'Black copies.'],
        ['Nf3', 'Attack e5.'],
        ['d6', 'Black defends with a pawn (the Philidor Defence).'],
        ['Bc4', 'Aim at f7.'],
        ['Bg4', 'Black pins your knight to the queen.'],
        ['Nc3', 'Develop – and set the trap.'],
        ['g6', 'A careless move. Black ignores what is coming.'],
        ['Nxe5', 'The pinned knight moves anyway, offering your queen!'],
        ['Bxd1', 'Black takes the queen…'],
        ['Bxf7+', '…and you start a mating attack.'],
        ['Ke7', 'The only move.'],
        ['Nd5#', 'Checkmate with three minor pieces!']
      ],
      plan: 'If Black had played 9...dxe5 instead of taking the queen, you would simply be a pawn up.'
    },
    {
      id: 'fried-liver', group: 'Traps and tricks', name: 'Fried Liver Attack', eco: 'C57', side: 'w', level: 'Intermediate',
      summary: 'A knight sacrifice on f7 drags Black’s king into the open.',
      moves: [
        ['e4', 'Take the centre.'],
        ['e5', 'Black copies.'],
        ['Nf3', 'Attack e5.'],
        ['Nc6', 'Defend.'],
        ['Bc4', 'Aim at f7.'],
        ['Nf6', 'The Two Knights Defence: Black counterattacks e4.'],
        ['Ng5', 'Double attack on f7 with knight and bishop.'],
        ['d5', 'Black blocks the bishop – the correct reply.'],
        ['exd5', 'Take the pawn.'],
        ['Nxd5', 'A natural but risky recapture.'],
        ['Nxf7', 'The Fried Liver sacrifice!'],
        ['Kxf7', 'Black takes the knight.'],
        ['Qf3+', 'Check, attacking the pinned knight on d5.'],
        ['Ke6', 'The king must defend the knight and walks into the open.'],
        ['Nc3', 'Pile up on the pinned knight. Black’s king is in serious trouble.']
      ],
      plan: 'Black should play 5...Na5 instead of 5...Nxd5. Follow up here with d4 and O-O to attack the king.'
    }
  ];

  const ENDGAMES = [
    {
      id: 'kq-k', name: 'Queen checkmate', level: 'Beginner', type: 'drill', side: 'w', goal: 'mate',
      fen: '8/8/8/3k4/8/8/8/4K2Q w - - 0 1',
      summary: 'King and queen against a lone king. The first mate everyone should know.',
      tips: [
        'Put your queen a knight’s move away from the enemy king – it makes a box the king can’t leave.',
        'Shrink the box step by step, but always leave the king a move (or it’s stalemate!).',
        'When the king is stuck on the edge, bring your own king up. Then deliver mate.'
      ]
    },
    {
      id: 'kr-k', name: 'Rook checkmate', level: 'Beginner', type: 'drill', side: 'w', goal: 'mate',
      fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
      summary: 'King and rook against a lone king. Your king has to help.',
      tips: [
        'Use the rook to cut the enemy king off along a rank or file.',
        'Bring your king towards the enemy king. Aim for “opposition” – kings facing each other two squares apart.',
        'When the kings face each other, check with the rook to push the king back one line.',
        'If the rook is attacked, move it far away along the same line.'
      ]
    },
    {
      id: 'ladder', name: 'Two-rook ladder', level: 'Beginner', type: 'drill', side: 'w', goal: 'mate',
      fen: '8/8/4k3/8/8/8/8/R3K2R w - - 0 1',
      summary: 'Two rooks mate on their own, climbing like a ladder.',
      tips: [
        'One rook cuts the king off, the other gives check. Take turns.',
        'Each check pushes the king back one rank or file.',
        'If the king gets close to a rook, move that rook to the far side of the board.'
      ]
    },
    {
      id: 'stalemate', name: 'Mate, not stalemate', level: 'Beginner', type: 'drill', side: 'w', goal: 'mate', maxMoves: 1,
      fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
      summary: 'Mate in one. Careful – one tempting queen move is stalemate.',
      tips: [
        'Stalemate means the king is not in check but has no legal move. It’s a draw!',
        'Look for a check that the king can’t escape. Your king can protect the queen.'
      ]
    },
    {
      id: 'square', name: 'Rule of the square', level: 'Beginner', type: 'drill', side: 'w', goal: 'capture',
      fen: '7k/8/8/p7/8/8/4K3/8 w - - 0 1',
      summary: 'Can your king catch the runaway pawn? Picture a square from the pawn to the queening rank.',
      tips: [
        'Draw a square with one side from the pawn (a5) to its queening square (a1). Here it’s a1–a5–e5–e1.',
        'If your king can step inside that square, it will catch the pawn.',
        'Head diagonally towards the pawn – diagonal moves cover two directions at once.'
      ]
    },
    {
      id: 'king-sixth', name: 'King on the sixth', level: 'Intermediate', type: 'drill', side: 'w', goal: 'promote',
      fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
      summary: 'Your king is in front of the pawn on the sixth rank. That always wins – find out how.',
      tips: [
        'Keep your king in front of the pawn: it clears the way.',
        'If the black king blocks the pawn, step to the side with your king to take the key squares.',
        'Push the pawn when it can’t be captured and your king guards the queening square.'
      ]
    },
    {
      id: 'opposition', name: 'Opposition', level: 'Intermediate', type: 'drill', side: 'w', goal: 'promote',
      fen: '8/4k3/8/4K3/4P3/8/8/8 b - - 0 1',
      summary: 'Black has to move and must step aside. Use the opposition to march your king forward.',
      tips: [
        'The opposition: kings face each other with one square between. Whoever doesn’t have to move “has” it.',
        'When the black king steps aside, step forward the other way (outflanking).',
        'Get your king to d6, e6 or f6 – the key squares – and the pawn will queen.'
      ]
    },
    {
      id: 'hold-draw', name: 'Hold the draw', level: 'Intermediate', type: 'drill', side: 'b', goal: 'hold', holdMoves: 25,
      fen: '8/8/4k3/8/4K3/4P3/8/8 w - - 0 1',
      summary: 'You only have a king, but you can still draw. Defend for 25 moves without letting the pawn queen.',
      tips: [
        'Stay in front of the pawn.',
        'When White’s king moves sideways, move yours the same way to keep the opposition.',
        'When the pawn reaches your back rank area, stay on the queening square. Stalemate is your friend.'
      ]
    },
    {
      id: 'queen-pawn', name: 'Queen v pawn', level: 'Advanced', type: 'drill', side: 'w', goal: 'capture',
      fen: '8/8/8/8/8/8/3pk3/K6Q w - - 0 1',
      summary: 'Black’s pawn is one step from queening. Use checks to force the king in front of it, then bring your king closer.',
      tips: [
        'Check the king, or pin the pawn, every move – don’t give Black time to promote.',
        'Aim to force the black king onto d1, in front of its own pawn. Then you have time for a king move.',
        'Repeat: checks to block the pawn, then a king step, until your king can help win the pawn.'
      ]
    },
    {
      id: 'wrong-bishop', name: 'The wrong bishop', level: 'Intermediate', type: 'drill', side: 'b', goal: 'hold', holdMoves: 20,
      fen: '1k6/8/PK6/8/8/8/8/2B5 b - - 0 1',
      summary: 'White is a bishop and pawn up but can’t win: the bishop can’t control a8. Hold the draw for 20 moves.',
      tips: [
        'Keep your king in the corner – shuffle between a8 and b8.',
        'The bishop moves on dark squares, but the queening square a8 is light, so it can never drive you out.',
        'Watch out for stalemate tricks – they’re good for you!'
      ]
    },
    {
      id: 'lucena', name: 'Lucena: build a bridge', level: 'Advanced', type: 'guided', side: 'w',
      fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
      summary: 'The most important winning technique in rook endgames.',
      moves: [
        ['Rd1+', 'Check first, to push the black king one more file away from your pawn.'],
        ['Ke7', 'The king steps away. c7 and c8 are covered by your king and pawn.'],
        ['Rd4', 'Build a bridge: the rook goes to the 4th rank, where it will shield your king from checks.'],
        ['Ra1', 'Black can only wait.'],
        ['Kc7', 'Now your king steps out from in front of the pawn.'],
        ['Rc1+', 'Black starts checking from the side.'],
        ['Kb6', 'Walk towards Black’s rook.'],
        ['Rb1+', 'Another check.'],
        ['Kc6', 'Keep walking up the board.'],
        ['Rc1+', 'Check again.'],
        ['Kb5', 'One more step…'],
        ['Rb1+', 'Black’s last check.'],
        ['Rb4', 'The bridge is complete! Your rook blocks the check and the pawn will promote.']
      ]
    },
    {
      id: 'philidor', name: 'Philidor: the sixth-rank defence', level: 'Advanced', type: 'guided', side: 'b',
      fen: '4k3/R7/7r/3KP3/8/8/8/8 b - - 0 1',
      summary: 'Defend a rook ending a pawn down. The key drawing method.',
      moves: [
        ['Rb6', 'Keep your rook on the sixth rank. White’s king can’t step up to the sixth without leaving its pawn.'],
        ['e6', 'White pushes, hoping to shelter the king – but now the king has no cover from behind.'],
        ['Rb1', 'Drop your rook to the far end of the board, ready to check from behind.'],
        ['Kd6', 'White’s king advances.'],
        ['Rd1+', 'Check from behind. The king has nowhere to hide.'],
        ['Ke5', 'The king steps back.'],
        ['Re1+', 'Keep checking.'],
        ['Kd6', 'The king comes back.'],
        ['Rd1+', 'Endless checks: it’s a draw.']
      ]
    }
  ];

  const api = { OPENINGS, ENDGAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lessons = api;
})(typeof self !== 'undefined' ? self : this);
