# Analysis Builder

Static site for GitHub Pages (no build step): tactics boards with notes, exported as a PDF.

- `index.html`, `app.css`, `app.js`, `icons.js` (icons from [Lucide](https://lucide.dev), ISC licence).
- Home: a tile for every analysis (mini pitch, title, type), search and a type filter, **New analysis** and **Settings**.
- Types: **Opposition** (one team, three pitches), **Match** (one pitch, both teams), **Team** (one pitch, one team). Any analysis can get more pitches.
- Editor: a vertical pitch in perspective with 3D chips, a title above it and a caption below. Add players of two teams, ball, arrows (pass, run, dribble) and text; drag to move, double-click to edit, Delete to remove, Ctrl+Z to undo. Formations in one click, three pitch styles, pitches listed as thumbnails underneath. Notes open in a panel over the pitch.
- **Image** saves the pitch as a PNG for X (4:5), TikTok (9:16) or square, with the handle from Settings.
- **Export PDF** opens the print dialog with a white report (choose "Save as PDF").
- Analyses are stored in the browser (localStorage). Settings can save all of them to a file and load them back.

While in development the site asks search engines not to index it (`robots.txt` and a `noindex` meta tag).
