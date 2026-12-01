# Chess Academy ♞

Learn the chess openings and endgames that matter, then play a friend on two phones or take on the computer.

**▶ Play: https://bezoon5.github.io/ChessAcademy**

Tip: on iPhone, tap **Share → Add to Home Screen**. On Android, tap **Install app** in Chrome. Chess Academy then gets its own icon, opens full screen and works offline (apart from two-phone games).

## What's in it

**Openings (21).** Each line is explained move by move.
- **Learn:** the coach shows each move with an arrow and explains why it's played.
- **Practise:** play the line from memory. Finish with no mistakes and no hints to master it ★.
- **Watch:** step through the line with ◀ ▶.
- Covered: Italian, Ruy Lopez, Scotch, Evans Gambit, King's Gambit, Sicilian Najdorf, French, Caro-Kann, Scandinavian, Queen's Gambit Declined and Accepted, London, English, King's Indian, Slav and Nimzo-Indian.
- Traps: Scholar's Mate (and how to stop it), Fool's Mate, Légal's Mate and the Fried Liver.
- At the end of a line, **Play on v computer** lets you carry on from that position.

**Endgames (10).**
- Play these out against the computer: queen mate, rook mate, the two-rook ladder, mate-not-stalemate, the rule of the square, king on the sixth, the opposition, and holding a draw.
- Guided rook endings: Lucena (building a bridge) and Philidor (the sixth-rank defence).
- Each has a hint button and coach's tips.

**Play a friend.**
- **Two phones:** one phone taps **Host a game** and gets a 4-letter code. The other phone taps **Join a game** and types it in, just like Paper Penalties. You can ask for a takeback, offer a draw, resign and play a rematch with colours swapped. If a phone drops its connection, it reconnects and catches up by itself.
- **Pass and play** on one device, with an option to turn the board round after each move.

**Play the computer.** Five levels from Beginner to Expert, with hints, takebacks and game review.

**Settings.** Five board colours, sound, legal-move dots, coordinates, animation, and letter labels on the pieces to make them easier to tell apart.

## Releasing an update

GitHub Pages publishes the app straight from the `main` branch, so **every commit to `main` goes live in about a minute**. The app checks `version.json` whenever it's opened or brought back on screen. When the version number has changed, players see **"A new version of Chess Academy is ready – Update now"**. After updating, they see your **What's new** notes.

To release an update:

1. Make your changes, either:
   - on github.com: open a file, click the ✏️ pencil, edit, then **Commit changes**; or
   - by asking Claude to make the change and push it.
2. In `version.json`, raise the version number (for example `2.0.0` → `2.1.0`) and write a short line for each change in `notes`.
3. Commit to `main`. That's it.

If you forget step 2, the update still reaches everyone the next time they open the app. Players just won't see the banner or the notes.

There's nothing to build and nothing to upload by hand. Each push also runs a quick check (see the **Actions** tab) to confirm every lesson is still legal chess.

### Adding or changing a lesson

All lessons live in `js/lessons.js`. An opening looks like this:

```js
{
  id: 'italian', group: 'White · 1.e4', name: 'Italian Game', eco: 'C54', side: 'w', level: 'Beginner',
  summary: 'One line shown on the lesson card.',
  moves: [
    ['e4', 'Why this move is played.'],
    ['e5', 'Why the reply is played.'],
    // …
  ],
  plan: 'What to aim for after the line ends.'
}
```

- `side` is the colour the learner plays (`'w'` or `'b'`).
- Moves use normal chess notation (`Nf3`, `exd5`, `O-O`, `e8=Q`).
- Endgames can start from any position (`fen`). Set `type: 'drill'` to play it out against the computer, or `type: 'guided'` to follow a line.

To check your lessons before pushing, run `node tools/check-lessons.js`. The same check runs on GitHub after each push.

## How it works

- Plain HTML, CSS and JavaScript. There's no build step and nothing to install.
- `js/chess.js`: the full rules of chess (castling, en passant, promotion, checkmate, stalemate, repetition, the 50-move rule and insufficient material).
- `js/engine.js`: the computer opponent (alpha-beta search). It runs in a Web Worker so the screen never freezes.
- `js/net.js`: the two-phone connection. Phones talk directly to each other with [PeerJS](https://peerjs.com/) (WebRTC), and the free PeerJS server is only used to introduce them. To test on one computer, open two tabs with `?net=local` added to the address.
- `sw.js`: lets the app work offline. It always fetches fresh files first when you're online, so updates are never stuck in a cache.

## Credits

Chess pieces by Colin M.L. Burnett ([Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)), licensed under GPLv2+, BSD, GFDL and CC BY-SA 3.0.
