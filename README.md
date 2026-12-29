# Analysis Builder

A tactics board for football analysts, growing step by step from one thing: the pitch. Static site for GitHub Pages, no build step.

- `index.html`, `style.css`, `board.js` (Three.js 0.180.0 from jsDelivr).
- A dark pitch where every point takes the colour of the team whose player is nearest. It uses distance only, not speed. **Зоны** switches the colouring off.
- **Сверху / 3D** switches between tokens from above and figures on the pitch. Players can be dragged in both; `#3d` in the address opens 3D.
- **Показать эпизод** plays a short sample move. The line-up and the move are sample data at the top of `board.js`.

Two other designs, a tabletop model and an evening match, were tried and not chosen. They are in git history at `c8d2941`.

The first version (analyses, notes, PDF) is in git history up to commit `e942420`. Analyses saved by it stay in the browser's localStorage; this version doesn't read or change them.

While in development the site asks search engines not to index it (`robots.txt` and a `noindex` meta tag).
