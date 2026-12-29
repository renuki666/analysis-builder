# Analysis Builder

A tactics board for football analysts, growing step by step from one thing: the pitch. Static site for GitHub Pages, no build step.

- `index.html`, `style.css`, `board.js` (Three.js 0.180.0 from jsDelivr).
- One line-up on three pitch designs, shown side by side: a tabletop model, an evening match and a night screen.
- **Сверху / 3D** switches every pitch between tokens from above and figures on the pitch. Moving a player in one pitch moves them in all three.
- **Показать эпизод** plays a short sample move. The line-up and the move are sample data at the top of `board.js`.
- Links: `#all`, `#maket`, `#match`, `#night`, each with an optional `-3d`.
- On phones the list of three is for viewing. Open one pitch to turn it or move players.

The first version (analyses, notes, PDF) is in git history up to commit `e942420`. Analyses saved by it stay in the browser's localStorage; this version doesn't read or change them.

While in development the site asks search engines not to index it (`robots.txt` and a `noindex` meta tag).
