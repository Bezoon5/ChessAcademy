# Chess Academy V4.3

A self-contained browser chess learning and play app.

## Features
- Accessible, high-contrast chess pieces with letter labels
- Ten guided opening gambits and ten guided endgame lessons
- Play against a basic computer opponent
- Two-player, same-device mode
- Undo move / turn in play modes
- No build tools or dependencies required

## Run locally
Open `index.html` in a modern browser.

## Publish on GitHub Pages
1. Create a repository or open your existing chess app repository.
2. Download the V4.3 HTML file from the chat, rename it to `index.html`, then upload `index.html` and `README.md` to the repository root. **Back up your existing files before replacing them.**
3. Open **Settings > Pages**.
4. Select **Deploy from a branch**, then choose `main` and `/ (root)` and save.
5. Open the GitHub Pages URL shown in Settings after deployment.

## Known limitations
- The computer uses a simple move-selection heuristic, not a full chess engine.
- Remote multiplayer via connection codes is **not included** in V4.3.
- Guided training follows fixed lines, rather than allowing free-form variations.
- This version has passed JavaScript syntax validation, but has not undergone comprehensive browser or accessibility testing.
