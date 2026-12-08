# Chess Academy ♞

A free, ad-free chess app that works offline. Learn the openings and endgames that matter, solve puzzles, play a friend on two phones or take on the computer – and keep a full history of every game.

**▶ Play: https://bezoon5.github.io/ChessAcademy**

Tip: on iPhone, tap **Share → Add to Home Screen**. On Android, tap **Install app** in Chrome. Chess Academy then gets its own icon, opens full screen and works offline (apart from two-phone games, which need the internet to connect).

## What's in it

### Learn
- **First steps (13 lessons).** For complete beginners:
  - how each piece moves, as short challenges with star ratings
  - castling, en passant and getting out of check
  - your first checkmates
- **Openings (21 lines + your own).** Each line is explained move by move.
  - **Learn:** arrows show each move and why it's played.
  - **Practise:** play the line from memory. Finish with no mistakes to master it ★.
  - **Watch:** step through the line.
  - **My lines:** save your own lines from the analysis board and practise them the same way.
- **Tactics (7 lessons).** The fork, pin, skewer, discovered attack, back-rank mate, double check and Philidor's smothered mate.
- **Endgames (12).** Play these out against the computer: queen, rook and two-rook mates, mate-not-stalemate, the rule of the square, king on the sixth, the opposition, queen v pawn, holding a draw and the wrong bishop. Lucena and Philidor are guided lessons.

### Train
- **Puzzles.** Every puzzle has one clear winning idea.
  - **Daily puzzle:** a new one each day.
  - **Rated puzzles:** your puzzle rating goes up and down as you solve.
  - **Puzzle Rush:** solve as many as you can in 3 minutes, with 3 strikes allowed.
  - **Themes:** mate in 1, 2 or 3, forks, sacrifices, promotion, endgames and winning material.
- **Opening review.** Spaced repetition brings each opening back just before you'd forget it: after 1 day, then 3, 7, 14, 30 days and so on.
- **Coordinates.** A square name appears; tap it as fast as you can in 30 seconds.

### Play
- **Play a friend on two phones.** One phone taps **Host a game** and gets a 4-letter code. The other phone joins with it. Any more phones that join with the same code can watch.
  - takebacks, draw offers, resign, and a rematch with colours swapped
  - emoji reactions
  - if a phone drops its connection, it reconnects and catches up by itself
- **Pass and play** on one device. Type both players' names, so results go into their history. There's an option to turn the board round after each move.
- **Play the computer.** Five levels, from Beginner (about 600) to Expert (about 1800), with hints, takebacks and premoves.
- **Clocks** for every type of game: 1 to 30 minutes, with or without an increment.
- **Analysis board.**
  - move both sides with the engine's evaluation and best line shown
  - set up any position, or paste a FEN or PGN
  - play the computer from the current position

### History and stats
- **Every finished game is saved.** Open any game to review it, export it as PGN or delete it. You can also import PGN games.
- **Stats for each player** (for example you and your son):
  - games, wins, losses, draws and score
  - current and best winning streak
  - quickest checkmate (fewest moves) and fastest win (shortest time)
  - longest game, checkmates delivered and favourite opening
  - an estimated rating from games against the computer
- **Head to head:** pick two players to see their score against each other and their records.
- **Game review:** the coach marks blunders (??), mistakes (?) and inaccuracies (?!), shows the better move and draws an evaluation graph. Each player gets an accuracy score. **Retry mistakes** lets you find the better moves yourself.
- **Achievements:** 18 badges to unlock.

### Settings
- **Look:** five board colours and three piece styles: Classic, Ivory and Big letters (easier to tell apart).
- **Feel:** sound, vibration, legal-move dots, coordinates and animation.
- **Play:** premoves, confirming moves before they're played, blindfold mode, and typing moves (for example `Nf3`) for keyboard and screen-reader users.
- **Your data:** **Back up to a file** and **Restore from a file**, to move your progress and game history to another device. Everything is stored only on your device. There are no accounts, no ads and no tracking.

## Releasing an update

GitHub Pages publishes the app straight from the `main` branch, so **every commit to `main` goes live in about a minute**. The app checks `version.json` whenever it's opened or brought back on screen. When the version number has changed, players see **"A new version of Chess Academy is ready – Update now"**. After updating, they see your **What's new** notes.

To release an update:

1. Make your changes, either:
   - on github.com: open a file, click the ✏️ pencil, edit, then **Commit changes**; or
   - by asking Claude to make the change and push it.
2. In `version.json`, raise the version number (for example `2.1.0` → `2.2.0`) and write a short line for each change in `notes`.
3. Commit to `main`. That's it.

If you forget step 2, everyone still gets the update the next time they open the app. Players just won't see the banner or the notes. Each push also runs a check (see the **Actions** tab) that every lesson and puzzle is legal chess.

### Adding lessons

- **Openings and endgames:** `js/lessons.js`
- **Beginner course and tactics:** `js/courses.js`

An opening looks like this:

```js
{
  id: 'italian', group: 'White · 1.e4', name: 'Italian Game', eco: 'C54', side: 'w', level: 'Beginner',
  summary: 'One line shown on the lesson card.',
  moves: [
    ['e4', 'Why this move is played.'],
    ['e5', 'Why the reply is played.']
  ],
  plan: 'What to aim for after the line ends.'
}
```

- `side` is the colour the learner plays.
- Moves use normal chess notation (`Nf3`, `exd5`, `O-O`, `e8=Q`).
- Lessons can start from any position (`fen`).
- Lesson types:
  - `type: 'guided'`: follow a line with explanations
  - `type: 'drill'`: reach a goal against the computer (`goal: 'mate' | 'promote' | 'capture' | 'hold'`)
  - `type: 'challenge'`: beginner challenges where only your pieces move

To check your changes, run `node tools/check-lessons.js`.

### Making more puzzles

The puzzles are generated by the app's own engine. It plays games with deliberate mistakes in them, finds the positions where exactly one move wins, and double-checks each one with a deeper search. To make more, run this on a computer with Node.js:

```
node tools/make-puzzles.js 60     # search for 60 minutes; new puzzles are added to tools/puzzles.jsonl
node tools/make-puzzles.js write  # rebuild js/puzzles-data.js
```

## How it works

- Plain HTML, CSS and JavaScript. There's no build step and nothing to install.

| File | What it does |
| --- | --- |
| `js/chess.js` | The full rules of chess, including castling, en passant, promotion and every draw rule |
| `js/engine.js` | The computer opponent and coach: alpha-beta search with a transposition table and endgame knowledge. It runs in a Web Worker, so the screen never freezes. |
| `js/app.js` | Screens, lessons, games, clocks and settings |
| `js/history.js` | Players, game history, stats, achievements and PGN |
| `js/puzzles.js` | Puzzle modes |
| `js/analysis.js` | Game review, analysis board, position editor and coordinate trainer |
| `js/net.js` | Two-phone games, using [PeerJS](https://peerjs.com/) (WebRTC) so phones talk directly to each other. `js/peerjs.min.js` is the bundled PeerJS library |
| `sw.js` | Offline support. It always fetches fresh files first when you're online, so updates are never stuck in a cache. |

To test two-phone games on one computer, add `?net=local` to the address and open it in several tabs.

To test the real WebRTC connection without the internet, run your own PeerJS server (`npm i peer`, then `node tools/peer-server.js`) and add `?peer=localhost:9000` to the address in two different browsers.

### If a friend can’t join
- The host must stay on the screen showing the code until the friend is in (the host’s phone keeps its screen awake there).
- The code is 4 letters, not case sensitive.
- The joining phone says **No game found** if nobody is hosting that code. It keeps trying, so you can fix the code or start the host and it will connect.
- Two phones on different mobile networks occasionally can’t reach each other, because there is no relay server (that is the price of needing no server and no cost). Joining the same Wi-Fi, or turning one phone’s Wi-Fi on, fixes it.

## Credits

Chess pieces by Colin M.L. Burnett ([Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)), licensed under GPLv2+, BSD, GFDL and CC BY-SA 3.0.
