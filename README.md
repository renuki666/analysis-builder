# Analysis Builder

Static site for GitHub Pages (no build step): fill in a form about the next opponent and download a clean 1–2 page opposition report as a PDF.

- `index.html`, `builder.css`, `builder.js` — the builder. Reports are saved in the browser (localStorage); **Save file** / **Open file** move them between devices as JSON.
- **Download PDF** opens the browser's print dialog with only the report; choose "Save as PDF". The file name is suggested as `Team_vs_Opponent_date`.
- Pitch diagrams: base shape, in possession and out of possession (with block height). Drag a player to move him, tap two players to swap them.
- `matches/` — the earlier match database (Renuki Belgium View), unchanged apart from its new address. Its Admin page now saves to `matches/data/matches.json`.

While in development the site asks search engines not to index it (`robots.txt` and a `noindex` meta tag).
