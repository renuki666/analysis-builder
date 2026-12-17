{
const app = document.getElementById('app');
const LOCAL_KEY = 'rbv-local-v1', GH_KEY = 'rbv-github-v1';
const STATS = [
  ['possession', 'Possession', '%'], ['xg', 'Expected goals (xG)', ''], ['shots', 'Total shots', ''],
  ['shotsOnTarget', 'Shots on target', ''], ['bigChances', 'Big chances', ''], ['touchesBox', 'Touches in opposition box', ''], ['passes', 'Passes', ''],
  ['passAccuracy', 'Pass accuracy', '%'], ['corners', 'Corners', ''], ['fouls', 'Fouls', ''],
  ['yellow', 'Yellow cards', ''], ['red', 'Red cards', ''], ['offsides', 'Offsides', '']
];
const PERSPECTIVES = ['Post-match', 'Opposition analysis', 'Live at the stadium'];
let base = null, data = null, editing = null, flash = null;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } },
  del(k) { try { localStorage.removeItem(k) } catch {} }
};
const fmtDate = d => { if (!d) return ''; const [y, m, day] = d.split('-').map(Number); return new Date(y, m - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) };
const team = id => data.teams.find(t => t.id === id) || { id, name: id || '?', short: '', color: '#888', color2: '#888', summary: '' };
const dot = t => `<i class="dot" style="--c1:${esc(t.color)};--c2:${esc(t.color2)}"></i>`;
const num = v => v === '' || v == null || isNaN(+v) ? null : +v;

// ---------- data ----------
function merge() {
  const loc = store.get(LOCAL_KEY);
  data = JSON.parse(JSON.stringify(base));
  data.localDraft = false;
  if (loc) {
    data.localDraft = true;
    data.teams = loc.teams; data.matches = loc.matches;
  }
  data.matches.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
function cleanData() {
  return { site: data.site, teams: data.teams, matches: data.matches };
}
async function load() {
  try {
    const r = await fetch('data/matches.json', { cache: 'no-store' });
    base = await r.json();
  } catch (e) {
    app.innerHTML = '<p>Could not load data/matches.json.</p>'; return;
  }
  merge();
  const pal = new URLSearchParams(location.search).get('palette') || base.site?.palette;
  if (['green', 'blue', 'purple'].includes(pal)) document.documentElement.dataset.palette = pal;
  const n = base.site?.name || 'Match analysis';
  document.getElementById('brand').textContent = n;
  document.getElementById('foot-name').textContent = n;
  document.getElementById('demo').hidden = !base.site?.demo;
  route();
}

// ---------- router ----------
function route() {
  const h = location.hash.slice(1);
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on',
    (a.dataset.nav === 'matches' && (h === 'matches' || h.startsWith('match-'))) || (a.dataset.nav === 'teams' && h.startsWith('team'))));
  if (h.startsWith('match-')) viewMatch(h.slice(6));
  else if (h === 'teams') viewTeams();
  else if (h === 'matches') viewMatches();
  else if (h.startsWith('team-')) viewTeam(h.slice(5));
  else if (h === 'admin') viewAdmin();
  else if (h === 'import') viewImport();
  else if (h === 'add-match') { editing = { kind: 'match', m: null }; viewAdmin() }
  else if (h.startsWith('edit-')) {
    const m = data.matches.find(x => x.id === h.slice(5));
    if (m) { editing = { kind: 'match', m, from: m.id }; viewForm() } else viewHome();
  }
  else viewHome();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

// ---------- home ----------
function searchIndex(q) {
  q = q.trim().toLowerCase();
  if (!q) return { teams: [], matches: [] };
  const used = data.teams.filter(t => teamMatches(t.id).length);
  const teams = used.filter(t => [t.name, t.short].join(' ').toLowerCase().includes(q)).slice(0, 6);
  const matches = data.matches.filter(m => [team(m.home.team).name, team(m.away.team).name, m.round, m.competition, m.stadium, m.date, fmtDate(m.date)].join(' ').toLowerCase().includes(q)).slice(0, 8);
  return { teams, matches };
}
function matchLabel(m) { return `${team(m.home.team).name} ${m.home.score}–${m.away.score} ${team(m.away.team).name}` }
function viewHome() {
  document.title = data.site.name;
  const nt = data.teams.filter(t => teamMatches(t.id).length).length;
  app.innerHTML = `
    <div class="hero">
      <h1>${esc(data.site.name)}</h1>
      <p class="muted">${esc(data.site.tagline || '')}</p>
      <form class="bigsearch" id="hs" role="search" autocomplete="off">
        <input id="q" type="search" placeholder="Search matches or teams" aria-label="Search matches or teams" aria-controls="sr">
        <button type="submit">Search</button>
        <div class="sr" id="sr" hidden></div>
      </form>
      <p class="homelinks"><a class="btn" href="#matches">Matches <span>${data.matches.length}</span></a><a class="btn" href="#teams">Teams <span>${nt}</span></a></p>
    </div>`;
  const q = app.querySelector('#q'), sr = app.querySelector('#sr');
  const draw = () => {
    const r = searchIndex(q.value);
    if (!q.value.trim()) { sr.hidden = true; return }
    sr.hidden = false;
    sr.innerHTML = (r.teams.length ? `<div class="srh">Teams</div>${r.teams.map(t => `<a href="#team-${esc(t.id)}">${dot(t)} ${esc(t.name)} <span class="muted">${teamMatches(t.id).length} matches</span></a>`).join('')}` : '')
      + (r.matches.length ? `<div class="srh">Matches</div>${r.matches.map(m => `<a href="#match-${esc(m.id)}">${esc(matchLabel(m))} <span class="muted">${esc(fmtDate(m.date))}</span></a>`).join('')}` : '')
      + (!r.teams.length && !r.matches.length ? `<p class="muted">Nothing found for “${esc(q.value)}”.</p>` : '');
  };
  q.addEventListener('input', draw);
  app.querySelector('#hs').addEventListener('submit', e => {
    e.preventDefault();
    const first = sr.querySelector('a');
    if (first) location.hash = first.getAttribute('href').slice(1); else { mfilt.q = q.value; location.hash = 'matches' }
  });
  q.focus();
}

// ---------- matches table ----------
let mfilt = { q: '', team: '', season: '', type: '', sort: 'date', dir: -1, page: 0 };
const PAGE = 25;
function matchTable(ms, opts = {}) {
  const cols = [['date', 'Date'], ['home', 'Home', 'r'], ['score', 'Score', 'c'], ['away', 'Away'], ['round', 'Round'], ['type', 'Type']];
  return `<div class="tablewrap scroll"><table class="tbl">
    <thead><tr>${cols.map(([k, l, al]) => opts.sortable ? `<th class="${al || ''}"><button type="button" class="sortb${mfilt.sort === k ? ' on' : ''}" data-sort="${k}">${l}${mfilt.sort === k ? (mfilt.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>` : `<th class="${al || ''}">${l}</th>`).join('')}</tr></thead>
    <tbody>${ms.map(m => { const h = team(m.home.team), a = team(m.away.team); return `<tr>
      <td class="nowrap">${esc(fmtDate(m.date))}</td>
      <td class="r"><a href="#team-${esc(h.id)}">${esc(h.name)}</a></td>
      <td class="c"><a class="scorelink" href="#match-${esc(m.id)}">${esc(m.home.score)}–${esc(m.away.score)}</a></td>
      <td><a href="#team-${esc(a.id)}">${esc(a.name)}</a></td>
      <td class="muted">${esc(m.round || '')}</td>
      <td class="muted">${esc(m.perspective || '')}</td></tr>` }).join('') || `<tr><td colspan="6" class="muted">No matches found.</td></tr>`}</tbody></table></div>`;
}
function viewMatches() {
  document.title = 'Matches · ' + data.site.name;
  const seasons = [...new Set(data.matches.map(m => m.season).filter(Boolean))].sort().reverse();
  const teams = data.teams.filter(t => teamMatches(t.id).length).sort((a, b) => a.name.localeCompare(b.name));
  app.innerHTML = `
    <div class="crumbs"><a href="#">Home</a> / Matches</div>
    <h1>Matches</h1>
    <div class="filters">
      <input id="f-q" type="search" placeholder="Search" aria-label="Search matches">
      <select id="f-team" aria-label="Team"><option value="">All teams</option>${teams.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select>
      <select id="f-season" aria-label="Season"><option value="">All seasons</option>${seasons.map(s => `<option>${esc(s)}</option>`).join('')}</select>
      <select id="f-type" aria-label="Type of analysis"><option value="">All types</option>${PERSPECTIVES.map(p => `<option>${esc(p)}</option>`).join('')}</select>
    </div>
    <div id="mt"></div>`;
  const el = id => app.querySelector(id);
  el('#f-q').value = mfilt.q; el('#f-team').value = mfilt.team; el('#f-season').value = mfilt.season; el('#f-type').value = mfilt.type;
  const key = (m, k) => k === 'home' ? team(m.home.team).name : k === 'away' ? team(m.away.team).name : k === 'score' ? (+m.home.score || 0) + (+m.away.score || 0)
    : k === 'round' ? (parseInt(String(m.round).replace(/\D+/g, '')) || 0) : k === 'type' ? (m.perspective || '') : (m.date || '');
  const draw = () => {
    const q = mfilt.q.trim().toLowerCase();
    let ms = data.matches.filter(m => (!mfilt.team || m.home.team === mfilt.team || m.away.team === mfilt.team) && (!mfilt.season || m.season === mfilt.season) && (!mfilt.type || m.perspective === mfilt.type)
      && (!q || [team(m.home.team).name, team(m.away.team).name, m.round, m.stadium, m.competition].join(' ').toLowerCase().includes(q)));
    ms.sort((a, b) => { const x = key(a, mfilt.sort), y = key(b, mfilt.sort); return (x > y ? 1 : x < y ? -1 : 0) * mfilt.dir });
    const pages = Math.max(1, Math.ceil(ms.length / PAGE)); mfilt.page = Math.min(mfilt.page, pages - 1);
    el('#mt').innerHTML = `<p class="muted small">${ms.length} ${ms.length === 1 ? 'match' : 'matches'}</p>` + matchTable(ms.slice(mfilt.page * PAGE, (mfilt.page + 1) * PAGE), { sortable: true })
      + (pages > 1 ? `<div class="pager">${Array.from({ length: pages }, (_, i) => `<button type="button" class="${i === mfilt.page ? 'on' : 'ghost'}" data-page="${i}">${i + 1}</button>`).join('')}</div>` : '');
  };
  const upd = () => { mfilt.q = el('#f-q').value; mfilt.team = el('#f-team').value; mfilt.season = el('#f-season').value; mfilt.type = el('#f-type').value; mfilt.page = 0; draw() };
  ['#f-team', '#f-season', '#f-type'].forEach(s => el(s).addEventListener('change', upd)); el('#f-q').addEventListener('input', upd);
  el('#mt').addEventListener('click', e => {
    const s = e.target.closest('[data-sort]'), p = e.target.closest('[data-page]');
    if (s) { if (mfilt.sort === s.dataset.sort) mfilt.dir *= -1; else { mfilt.sort = s.dataset.sort; mfilt.dir = s.dataset.sort === 'date' ? -1 : 1 } draw() }
    if (p) { mfilt.page = +p.dataset.page; draw() }
  });
  draw();
}

// ---------- match ----------
function colorPair(h, a) {
  const hex = c => { const v = String(c || '#888').replace('#', ''); return [0, 2, 4].map(i => parseInt(v.substr(i, 2), 16) || 0) };
  const d = (x, y) => Math.hypot(...hex(x).map((v, i) => v - hex(y)[i]));
  const light = c => { const [r, g, b] = hex(c); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.85 };
  const hc = [h.color, h.color2, '#15233B'].find(c => c && !light(c));
  const ac = [a.color, a.color2, '#1a62c8', '#5B6474'].find(c => c && !light(c) && d(c, hc) > 90);
  return [hc, ac];
}
function viewMatch(id) {
  const m = data.matches.find(x => x.id === id);
  if (!m) { app.innerHTML = '<p>Match not found. <a href="#">Back to matches</a></p>'; return }
  const h = team(m.home.team), a = team(m.away.team);
  const [hc, ac] = colorPair(h, a);
  document.documentElement.style.setProperty('--home', hc);
  document.documentElement.style.setProperty('--away', ac);
  document.title = `${h.name} ${m.home.score}–${m.away.score} ${a.name} · ${data.site.name}`;
  const facts = [
    ['Date', [fmtDate(m.date), m.kickoff].filter(Boolean).join(', ')],
    ['Stadium', [m.stadium, m.city].filter(Boolean).join(', ')],
    ['Attendance', m.attendance ? Number(m.attendance).toLocaleString('en-GB') : ''],
    ['Referee', m.referee], ['Season', m.season]
  ].filter(f => f[1]);
  const stats = STATS.filter(([k]) => m.stats && m.stats[k] && (num(m.stats[k][0]) != null || num(m.stats[k][1]) != null));
  const canWrite = !!gh().token;
  const noteBox = (key, label, val) => canWrite
    ? `<div class="notebox"><label for="n-${key}">${esc(label)}</label>
        <textarea id="n-${key}" data-note="${key}" rows="5" placeholder="Write anything here. It saves when you press Save notes.">${esc(val || '')}</textarea>
        <div class="actions"><button type="button" class="ghost" data-save="${key}">Save notes</button><span class="muted small" data-st="${key}"></span></div></div>`
    : (val ? `<div class="notebox"><h4>${esc(label)}</h4><p class="notes">${esc(val)}</p></div>` : '');
  const teamCol = (t, s, c, key) => `
    <section class="tcol" style="--c1:${esc(c)}">
      <h2 class="colhead"><i class="sw"></i><a href="#team-${esc(t.id)}">${esc(t.name)}</a> <span class="shape" data-shape="${key}"></span></h2>
      <div class="vpitch"><svg data-pitch="${key}" viewBox="0 0 68 105" role="img" aria-label="${esc(t.name)} shape"></svg></div>
      ${s.shapeNote ? `<p class="muted small">${esc(s.shapeNote)}</p>` : ''}
      ${s.summary ? `<div class="sum"><h4>Summary</h4><p>${esc(s.summary)}</p></div>` : ''}
      ${noteBox(key, 'Notes on ' + t.name, s.notes)}
    </section>`;
  app.innerHTML = `
    ${flash ? `<p class="msg ${flash[0]}" style="margin-top:16px">${esc(flash[1])}</p>` : ''}
    <div class="crumbs"><a href="#matches">Matches</a> / ${esc([m.competition, m.round].filter(Boolean).join(', ') || 'Match')}</div>
    <div class="mhead">
      <h1 class="mtitle">
        <a href="#team-${esc(h.id)}"><i class="sw" style="--c1:${esc(hc)}"></i>${esc(h.name)}</a>
        <span class="res">${esc(m.home.score)}–${esc(m.away.score)}</span>
        <a href="#team-${esc(a.id)}"><i class="sw" style="--c1:${esc(ac)}"></i>${esc(a.name)}</a>
      </h1>
    </div>
    <p class="ht">${m.home.ht != null && m.home.ht !== '' ? `Half time ${esc(m.home.ht)}–${esc(m.away.ht)}. ` : ''}${esc(m.perspective || '')}</p>
    <dl class="facts">${facts.map(f => `<div><dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>

    <div class="seg" id="seg" role="group" aria-label="Shape shown">
      <button data-v="formation" class="on" type="button">Line-up</button>
      <button data-v="inPossession" type="button">In possession</button>
      <button data-v="outOfPossession" type="button">Out of possession</button>
    </div>
    <div class="board3">
      ${teamCol(h, m.home, hc, 'home')}
      <section class="mid">
        <h2 class="colhead">Match statistics</h2>
        ${stats.length ? `<div class="stats">
          <div class="st"><b>${esc(h.short || h.name)}</b><span></span><b class="n r">${esc(a.short || a.name)}</b></div>
          ${stats.map(([k, label, unit]) => {
            const [x, y] = m.stats[k].map(v => num(v) ?? 0), t = x + y || 1;
            return `<div class="st"><span class="n">${esc(x)}${unit}</span>
              <div><div class="lab">${esc(label)}</div><div class="bars"><i class="h" style="width:${x / t * 100}%"></i><i class="a" style="width:${y / t * 100}%"></i></div></div>
              <span class="n r">${esc(y)}${unit}</span></div>`
          }).join('')}
        </div>` : '<p class="muted">No statistics yet.</p>'}
      </section>
      ${teamCol(a, m.away, ac, 'away')}
    </div>

    ${canWrite || m.findings?.length ? `<section class="kf"><h2>Key findings</h2>${m.findings?.length ? `<ul class="findings">${m.findings.map(f => `<li><span><mark>${esc(f)}</mark></span></li>`).join('')}</ul>` : ''}
      ${canWrite ? `<div class="notebox"><label for="n-findings">Edit key findings, one per line</label><textarea id="n-findings" data-note="findings" rows="4">${esc((m.findings || []).join('\n'))}</textarea><div class="actions"><button type="button" class="ghost" data-save="findings">Save key findings</button><span class="muted small" data-st="findings"></span></div></div>` : ''}</section>` : ''}
    ${canWrite ? `<h2>Match notes</h2>${noteBox('match', 'Notes on the whole match', m.notes)}` : (m.notes ? `<h2>Match notes</h2><p class="notes">${esc(m.notes)}</p>` : '')}
    ${m.videos?.length ? `<h2>Video</h2><div class="links">${m.videos.map(v => `<a href="${esc(/^https?:\/\//.test(v.url) ? v.url : '#')}" target="_blank" rel="noopener">${esc(v.title || v.url)}</a>`).join('')}</div>` : ''}
    ${m.source?.url ? `<p class="muted small" style="margin-top:32px">Match data and line-ups: <a href="${esc(/^https:\/\/www\.fotmob\.com\//.test(m.source.url) ? m.source.url : '#')}" target="_blank" rel="noopener">FotMob</a>.</p>` : ''}
  `;
  flash = null;
  const seg = app.querySelector('#seg');
  const show = v => {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    [['home', m.home, hc], ['away', m.away, ac]].forEach(([k, s, c]) => {
      app.querySelector(`[data-pitch="${k}"]`).innerHTML = vPitchSvg(s, v, c);
      app.querySelector(`[data-shape="${k}"]`).textContent = s[v] || s.formation || '';
    });
  };
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.v) });
  show('formation');
  app.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.save, val = app.querySelector(`[data-note="${k}"]`).value.trim(), st = app.querySelector(`[data-st="${k}"]`);
    if (k === 'match') m.notes = val; else if (k === 'findings') m.findings = val.split('\n').map(s => s.trim()).filter(Boolean); else m[k].notes = val;
    b.disabled = true; st.textContent = 'Saving…';
    await persist(`Update notes: ${h.name} – ${a.name}`);
    const msg = flash ? flash[1] : ''; flash = null; b.disabled = false;
    if (k === 'findings') { viewMatch(m.id); const s2 = app.querySelector('[data-st="findings"]'); if (s2) s2.textContent = msg } else st.textContent = msg;
  }));
}
function vPitchSvg(side, view, c) {
  const L = 'fill="none" stroke="var(--pitchline)" stroke-width=".3"';
  let s = `<rect x=".5" y=".5" width="67" height="104" ${L}/><line x1=".5" y1="52.5" x2="67.5" y2="52.5" ${L}/>
    <circle cx="34" cy="52.5" r="9.15" ${L}/><rect x="13.85" y=".5" width="40.3" height="16.5" ${L}/><rect x="13.85" y="88" width="40.3" height="16.5" ${L}/>
    <rect x="24.85" y=".5" width="18.3" height="5.5" ${L}/><rect x="24.85" y="99" width="18.3" height="5.5" ${L}/>`;
  let ps;
  if (view === 'formation' && side.positions?.length) {
    ps = side.positions.map(([px, py], i) => ({ x: py * 68, y: 103 - px * 100, name: side.lineup?.[i], shirt: side.shirts?.[i] }));
  } else {
    const lines = linesOf(side[view] || side.formation);
    ps = [{ x: 34, y: 96, name: view === 'formation' ? side.lineup?.[0] : '' }];
    let k = 1;
    lines.forEach((n, i) => {
      const y = 96 - (i + 1) * (78 / lines.length);
      for (let j = 0; j < n; j++) { ps.push({ x: 68 * (j + 1) / (n + 1), y, name: view === 'formation' ? side.lineup?.[k] : '' }); k++ }
    });
  }
  const names = view === 'formation';
  for (const p of ps) {
    s += `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="2.6" fill="${esc(c)}" stroke="var(--paper)" stroke-width=".5"/>`;
    if (names && p.shirt) s += `<text x="${p.x.toFixed(2)}" y="${(p.y + 0.95).toFixed(2)}" text-anchor="middle" font-size="2.6" font-family="Helvetica, Arial, sans-serif" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width=".3" paint-order="stroke">${esc(p.shirt)}</text>`;
    if (names && p.name) s += `<text x="${p.x.toFixed(2)}" y="${(p.y + 5.6).toFixed(2)}" text-anchor="middle" font-size="2.35" font-family="Helvetica, Arial, sans-serif" font-weight="600" fill="var(--ink)">${esc(p.name)}</text>`;
  }
  return s;
}
function linesOf(f) { return String(f || '').split('-').map(Number).filter(n => n > 0) }
// ---------- teams ----------
function teamMatches(id) { return data.matches.filter(m => m.home.team === id || m.away.team === id) }
function viewTeams() {
  document.title = 'Teams · ' + data.site.name;
  const ts = data.teams.map(t => { const ms = teamMatches(t.id); return { t, n: ms.length, last: ms.map(m => m.date).sort().pop() } }).filter(x => x.n).sort((a, b) => b.n - a.n || a.t.name.localeCompare(b.t.name));
  app.innerHTML = `<div class="crumbs"><a href="#">Home</a> / Teams</div><h1>Teams</h1>
    <div class="tablewrap scroll"><table class="tbl"><thead><tr><th>Team</th><th class="num">Matches analysed</th><th>Last match</th><th>Team summary</th></tr></thead>
    <tbody>${ts.map(({ t, n, last }) => `<tr><td><a href="#team-${esc(t.id)}">${dot(t)} ${esc(t.name)}</a></td><td class="num">${n}</td><td class="nowrap">${esc(fmtDate(last))}</td><td class="muted">${t.summary ? 'Written' : n >= (data.site.teamSummaryMin || 3) ? 'Not written yet' : `After ${data.site.teamSummaryMin || 3} matches`}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No teams yet.</td></tr>'}</tbody></table></div>`;
}
function viewTeam(id) {
  const t = data.teams.find(x => x.id === id);
  if (!t) { app.innerHTML = '<p>Team not found. <a href="#teams">All teams</a></p>'; return }
  document.title = t.name + ' · ' + data.site.name;
  const ms = teamMatches(id), min = data.site.teamSummaryMin || 3;
  const persp = ms.map(m => { const home = m.home.team === id; const me = home ? m.home : m.away, op = home ? m.away : m.home; return { m, home, me, op } });
  let w = 0, d = 0, l = 0, gf = 0, ga = 0;
  persp.forEach(({ me, op }) => { gf += +me.score || 0; ga += +op.score || 0; if (+me.score > +op.score) w++; else if (+me.score < +op.score) l++; else d++ });
  const avg = (k, mine) => { const v = persp.map(({ m, home }) => num(m.stats?.[k]?.[home === mine ? 0 : 1])).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null };
  const fmt = (v, k) => v == null ? '–' : (k === 'xg' ? v.toFixed(2) : (Math.round(v * 10) / 10).toString());
  const forms = {}; persp.forEach(({ me }) => { if (me.formation) forms[me.formation] = (forms[me.formation] || 0) + 1 });
  const summary = ms.length >= min
    ? (t.summary ? `<p class="summary">${esc(t.summary)}</p>${t.summaryUpdated ? `<p class="muted small">Based on ${ms.length} analysed matches. Updated ${esc(fmtDate(t.summaryUpdated))}.</p>` : ''}` : `<p class="pending">${ms.length} matches analysed. The team summary has not been written yet.</p>`)
    : `<p class="pending">The team summary appears after ${min} analysed matches. So far: ${ms.length} of ${min}.</p>`;
  app.innerHTML = `
    <div class="crumbs"><a href="#teams">Teams</a> / ${esc(t.name)}</div>
    <h1 class="ttitle"><i class="sw" style="--c1:${esc(t.color)}"></i>${esc(t.name)}</h1>
    <div class="kpis">
      <div class="kpi"><div class="big">${ms.length}</div><div class="muted">Matches analysed</div></div>
      <div class="kpi"><div class="big">${w}-${d}-${l}</div><div class="muted">Won, drawn, lost</div></div>
      <div class="kpi"><div class="big">${gf}–${ga}</div><div class="muted">Goals for and against</div></div>
      <div class="kpi"><div class="big">${fmt(avg('xg', true), 'xg')} / ${fmt(avg('xg', false), 'xg')}</div><div class="muted">Average xG for / against</div></div>
      <div class="kpi"><div class="big">${Object.entries(forms).sort((a, b) => b[1] - a[1]).map(f => esc(f[0])).slice(0, 2).join(', ') || '–'}</div><div class="muted">Formations used</div></div>
    </div>
    <h2>How they play</h2>${summary}
    <h2>Analysed matches</h2>
    ${matchTable(persp.map(({ m }) => m))}
    <h2>Match by match</h2>
    ${persp.map(({ m, op, me }) => `<div class="card" style="--c1:${esc(t.color)};margin-bottom:22px"><h3><a href="#match-${esc(m.id)}">${esc(fmtDate(m.date))} vs ${esc(team(op.team).name)}, ${esc(me.score)}–${esc(op.score)}</a></h3><p>${esc(me.summary || 'No summary for this match.')}</p></div>`).join('')}
    <h2>Average statistics</h2>
    <div class="tablewrap scroll"><table class="tbl"><thead><tr><th>Statistic</th><th class="num">${esc(t.short || t.name)}</th><th class="num">Opponents</th></tr></thead>
      <tbody>${STATS.map(([k, label, unit]) => `<tr><td>${esc(label)}</td><td class="num">${fmt(avg(k, true), k)}${avg(k, true) != null ? unit : ''}</td><td class="num">${fmt(avg(k, false), k)}${avg(k, false) != null ? unit : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------- admin ----------
function gh() { return store.get(GH_KEY) || {} }
function b64(s) { const b = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(r) }
async function ghSave(msg) {
  const c = gh();
  if (!c.owner || !c.repo || !c.token) return false;
  const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/matches/data/matches.json`;
  const head = { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' };
  const br = c.branch || 'main';
  const cur = await fetch(`${url}?ref=${encodeURIComponent(br)}`, { headers: head });
  if (!cur.ok) throw new Error(`GitHub read failed (${cur.status})`);
  const { sha } = await cur.json();
  const put = await fetch(url, { method: 'PUT', headers: head, body: JSON.stringify({ message: msg, content: b64(JSON.stringify(cleanData(), null, 2) + '\n'), sha, branch: br }) });
  if (!put.ok) throw new Error(`GitHub save failed (${put.status})`);
  return true;
}
async function persist(msg) {
  data.matches.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  try {
    if (await ghSave(msg)) {
      store.del(LOCAL_KEY);
      base = JSON.parse(JSON.stringify(cleanData()));
      flash = ['ok', 'Saved to GitHub. The public site updates in about a minute.'];
      return;
    }
  } catch (e) {
    store.set(LOCAL_KEY, cleanData());
    flash = ['err', e.message + '. Kept the change in this browser instead.'];
    return;
  }
  store.set(LOCAL_KEY, cleanData());
  flash = ['ok', 'Saved in this browser only. To publish it, connect GitHub on the Admin page (link at the bottom).'];
}

function viewAdmin() {
  document.title = 'Admin · ' + data.site.name;
  if (editing) return viewForm();
  const c = gh();
  app.innerHTML = `
    <h1>Admin</h1>
    ${flash ? `<p class="msg ${flash[0]}">${esc(flash[1])}</p>` : ''}
    ${data.localDraft ? `<p class="msg">This browser has unpublished changes. <button class="ghost" id="discard" type="button">Discard them</button></p>` : ''}
    <div class="actions" style="margin:12px 0 24px"><button id="add" type="button">Add match</button><button class="ghost" id="copy" type="button">Copy data as JSON</button></div>
    <h2>Matches</h2>
    <div class="adminlist">${data.matches.map(m => `<div><span>${esc(fmtDate(m.date))}, ${esc(team(m.home.team).name)} ${esc(m.home.score)}–${esc(m.away.score)} ${esc(team(m.away.team).name)}</span>
      <span class="actions"><button class="ghost" data-edit="${esc(m.id)}" type="button">Edit</button><button class="ghost" data-del="${esc(m.id)}" type="button">Delete</button></span></div>`).join('') || '<p class="muted">No matches.</p>'}</div>
    <h2>Teams</h2>
    <div class="adminlist">${data.teams.map(t => `<div><span>${dot(t)} ${esc(t.name)} <span class="muted small">${teamMatches(t.id).length} matches${t.summary ? ', summary written' : ''}</span></span>
      <button class="ghost" data-team="${esc(t.id)}" type="button">Edit team</button></div>`).join('')}</div>
    <h2>Publishing</h2>
    <p class="muted">Changes are saved straight to the GitHub repository that hosts the site. Use a fine-grained token with access to this one repository only and the permission Contents: read and write. The token stays in this browser.</p>
    <form id="ghf" class="grid">
      <label>GitHub user<input name="owner" value="${esc(c.owner || '')}" autocomplete="off"></label>
      <label>Repository<input name="repo" value="${esc(c.repo || '')}" autocomplete="off"></label>
      <label>Branch<input name="branch" value="${esc(c.branch || 'main')}" autocomplete="off"></label>
      <label>Token<input name="token" type="password" value="${esc(c.token || '')}" autocomplete="off"></label>
      <div class="actions"><button type="submit">Save connection</button></div>
    </form>
    <p id="ghs" class="muted small">${c.token ? 'Connected: ' + esc(c.owner) + '/' + esc(c.repo) : 'Not connected. Changes stay in this browser.'}</p>`;
  flash = null;
  const on = (sel, f) => app.querySelector(sel)?.addEventListener('click', f);
  on('#add', () => { editing = { kind: 'match', m: null }; viewForm() });
  on('#discard', () => { store.del(LOCAL_KEY); merge(); viewAdmin() });
  on('#copy', async e => { try { await navigator.clipboard.writeText(JSON.stringify(cleanData(), null, 2)); e.target.textContent = 'Copied' } catch { e.target.textContent = 'Copy failed' } });
  app.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => { editing = { kind: 'match', m: data.matches.find(m => m.id === b.dataset.edit) }; viewForm() }));
  app.querySelectorAll('[data-team]').forEach(b => b.addEventListener('click', () => { editing = { kind: 'team', t: data.teams.find(t => t.id === b.dataset.team) }; viewForm() }));
  app.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Click again to delete'; return }
    data.matches = data.matches.filter(m => m.id !== b.dataset.del);
    await persist('Delete match ' + b.dataset.del); viewAdmin();
  }));
  app.querySelector('#ghf').addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    store.set(GH_KEY, { owner: f.owner.trim(), repo: f.repo.trim(), branch: f.branch.trim() || 'main', token: f.token.trim() });
    flash = ['ok', 'Connection saved.']; viewAdmin();
  });
}

function viewForm() {
  if (editing.kind === 'team') return teamForm(editing.t);
  const m = editing.m || { home: {}, away: {}, stats: {}, findings: [], videos: [], competition: 'Jupiler Pro League', season: '2026/27', perspective: 'Post-match' };
  const isNew = !editing.m || editing.isNew;
  const tn = id => id ? team(id).name : '';
  const sideData = (k, label) => {
    const s = m[k] || {};
    return `<fieldset><legend>${label}</legend><div class="grid">
      <label>Team<input name="${k}.team" list="teamlist" value="${esc(tn(s.team))}" required></label>
      <label>Goals<input name="${k}.score" type="number" min="0" value="${esc(s.score ?? '')}" required></label>
      <label>Goals at half-time<input name="${k}.ht" type="number" min="0" value="${esc(s.ht ?? '')}"></label>
      <label>Formation<small>e.g. 4-3-3</small><input name="${k}.formation" value="${esc(s.formation || '')}" pattern="[0-9]+(-[0-9]+)+"></label>
    </div>
    <label style="margin-top:12px">Starting XI<small>One name per line: goalkeeper first, then each line from defence to attack, left to right</small><textarea name="${k}.lineup" rows="6">${esc((s.lineup || []).join('\n'))}</textarea></label>
    </fieldset>`;
  };
  const sideMine = (k, label) => {
    const s = m[k] || {};
    return `<fieldset><legend>${esc(s.team ? tn(s.team) : label)}</legend>
    ${s.formation ? `<p class="muted small" style="margin:0 0 10px">Line-up: ${esc(s.formation)}</p>` : ''}
    <label>Summary<textarea name="${k}.summary" rows="5">${esc(s.summary || '')}</textarea></label>
    <div class="grid" style="margin-top:12px">
      <label>Shape in possession<small>e.g. 3-2-5</small><input name="${k}.inPossession" value="${esc(s.inPossession || '')}" pattern="[0-9]+(-[0-9]+)+"></label>
      <label>Shape out of possession<small>e.g. 4-4-2</small><input name="${k}.outOfPossession" value="${esc(s.outOfPossession || '')}" pattern="[0-9]+(-[0-9]+)+"></label>
    </div>
    <label style="margin-top:12px">Shape note<input name="${k}.shapeNote" value="${esc(s.shapeNote || '')}"></label>
    <label style="margin-top:12px">Notes on this team<textarea name="${k}.notes" rows="4">${esc(s.notes || '')}</textarea></label>
    </fieldset>`;
  };
  const imported = !!m.source;
  const srcName = m.source?.name || 'FotMob';
  const dataLine = imported ? `${esc(tn(m.home.team))} ${esc(m.home.score)}–${esc(m.away.score)} ${esc(tn(m.away.team))}, ${esc(fmtDate(m.date))}, ${esc([m.competition, m.round].filter(Boolean).join(', '))}. Stats and line-ups included.` : '';
  app.innerHTML = `
    <div class="crumbs"><a href="${editing.from ? '#match-' + esc(editing.from) : '#admin'}" id="back">${editing.from ? 'Back to match' : 'Admin'}</a> / ${isNew ? 'Add match' : 'Edit analysis'}</div>
    <h1>${isNew ? 'Add match' : `Edit analysis: ${esc(team(m.home.team).name)} ${esc(m.home.score)}–${esc(m.away.score)} ${esc(team(m.away.team).name)}`}</h1>
    ${imported || !isNew ? '' : `<p class="msg">Open the match on FotMob and press the <b>Send to Renuki</b> bookmark: everything but your own notes is filled in for you. <a href="#import">Set it up</a></p>`}
    <datalist id="teamlist">${data.teams.map(t => `<option value="${esc(t.name)}">`).join('')}</datalist>
    <form class="form" id="mf">
      <details class="srcbox" ${imported ? '' : 'open'}>
        <summary>${imported ? `<b>From ${esc(srcName)}:</b> ${dataLine} <span class="muted">(open to check or correct)</span>` : '<b>Match data</b> <span class="muted">(fill in by hand)</span>'}</summary>
        <div class="form" style="margin-top:16px">
      <fieldset><legend>Match</legend><div class="grid">
        <label>Date<input name="date" type="date" value="${esc(m.date || '')}" required></label>
        <label>Kick-off<input name="kickoff" type="time" value="${esc(m.kickoff || '')}"></label>
        <label>Competition<input name="competition" value="${esc(m.competition || '')}"></label>
        <label>Round<small>e.g. Matchday 18</small><input name="round" value="${esc(m.round || '')}"></label>
        <label>Season<input name="season" value="${esc(m.season || '')}"></label>
        <label>Stadium<input name="stadium" value="${esc(m.stadium || '')}"></label>
        <label>City<input name="city" value="${esc(m.city || '')}"></label>
        <label>Attendance<input name="attendance" type="number" min="0" value="${esc(m.attendance || '')}"></label>
        <label>Referee<input name="referee" value="${esc(m.referee || '')}"></label>
      </div></fieldset>
      ${sideData('home', 'Home team')}
      ${sideData('away', 'Away team')}
      <fieldset><legend>Statistics</legend>
        <div class="sgrid"><span class="h">Statistic</span><span class="h">Home</span><span class="h">Away</span>
        ${STATS.map(([k, label, unit]) => `<span>${esc(label)}${unit ? ' (' + unit + ')' : ''}</span>
          <input name="s.${k}.0" type="number" step="any" min="0" value="${esc(m.stats?.[k]?.[0] ?? '')}" aria-label="${esc(label)} home">
          <input name="s.${k}.1" type="number" step="any" min="0" value="${esc(m.stats?.[k]?.[1] ?? '')}" aria-label="${esc(label)} away">`).join('')}
        </div></fieldset>
        </div>
      </details>
      <label style="max-width:320px">Type of analysis<select name="perspective">${PERSPECTIVES.map(p => `<option ${p === m.perspective ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <div class="two">${sideMine('home', 'Home team')}${sideMine('away', 'Away team')}</div>
      <fieldset><legend>Analysis</legend>
        <label>Key findings<small>One finding per line, 3 to 5 is best</small><textarea name="findings" rows="5">${esc((m.findings || []).join('\n'))}</textarea></label>
        <label style="margin-top:12px">Match notes<textarea name="notes" rows="3">${esc(m.notes || '')}</textarea></label>
        <label style="margin-top:12px">Video links<small>One per line: title | https://link</small><textarea name="videos" rows="3">${esc((m.videos || []).map(v => `${v.title} | ${v.url}`).join('\n'))}</textarea></label>
      </fieldset>
      <p id="ferr" class="msg err" hidden></p>
      <div class="actions"><button type="submit">Save match</button><button class="ghost" type="button" id="cancel">Cancel</button></div>
    </form>`;
  app.querySelector('#mf').addEventListener('invalid', e => { const d = e.target.closest('details'); if (d) d.open = true }, true);
  const from = editing.from;
  const back = () => { editing = null; if (from) location.hash = 'match-' + from; else location.hash === '#admin' ? viewAdmin() : (location.hash = 'admin') };
  app.querySelector('#cancel').addEventListener('click', back);
  app.querySelector('#back').addEventListener('click', e => { e.preventDefault(); back() });
  app.querySelector('#mf').addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const err = app.querySelector('#ferr');
    const teamId = name => {
      name = name.trim();
      const ex = data.teams.find(t => t.name.toLowerCase() === name.toLowerCase());
      if (ex) return ex.id;
      const t = { id: slug(name), name, short: name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), color: '#777777', color2: '#ffffff', summary: '' };
      data.teams.push(t); return t.id;
    };
    if (f['home.team'].trim().toLowerCase() === f['away.team'].trim().toLowerCase()) { err.hidden = false; err.textContent = 'Home and away team must be different.'; return }
    const sideOf = k => ({
      team: teamId(f[k + '.team']), score: +f[k + '.score'], ht: f[k + '.ht'] === '' ? '' : +f[k + '.ht'],
      formation: f[k + '.formation'].trim(), inPossession: f[k + '.inPossession'].trim(), outOfPossession: f[k + '.outOfPossession'].trim(),
      lineup: f[k + '.lineup'].split('\n').map(s => s.trim()).filter(Boolean),
      shapeNote: f[k + '.shapeNote'].trim(), summary: f[k + '.summary'].trim(), notes: (f[k + '.notes'] || '').trim()
    });
    const keepFm = (k, side) => {
      const old = m[k] || {};
      if (old.positions && old.positions.length === side.lineup.length && old.lineup?.join('|') === side.lineup.join('|')) { side.positions = old.positions; side.shirts = old.shirts }
      return side;
    };
    const home = keepFm('home', sideOf('home')), away = keepFm('away', sideOf('away'));
    const stats = {};
    STATS.forEach(([k]) => { const a = f[`s.${k}.0`], b = f[`s.${k}.1`]; if (a !== '' || b !== '') stats[k] = [num(a), num(b)] });
    const rec = {
      id: isNew ? `${f.date}-${home.team}-${away.team}` : editing.m.id,
      date: f.date, kickoff: f.kickoff, competition: f.competition.trim(), round: f.round.trim(), season: f.season.trim(),
      stadium: f.stadium.trim(), city: f.city.trim(), attendance: f.attendance === '' ? '' : +f.attendance, referee: f.referee.trim(),
      perspective: f.perspective, home, away, stats,
      findings: f.findings.split('\n').map(s => s.trim()).filter(Boolean),
      videos: f.videos.split('\n').map(s => s.trim()).filter(Boolean).map(l => { const i = l.lastIndexOf('|'); return i < 0 ? { title: l, url: l } : { title: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } }),
      notes: f.notes.trim()
    };
    if (m.source) rec.source = m.source;
    if (isNew && data.matches.some(x => x.id === rec.id)) { err.hidden = false; err.textContent = 'This match is already on the site.'; return }
    const i = data.matches.findIndex(x => x.id === rec.id);
    if (i >= 0) data.matches[i] = rec; else data.matches.push(rec);
    e.submitter && (e.submitter.disabled = true);
    await persist(`${isNew ? 'Add' : 'Update'} match ${rec.id}`);
    editing = null; location.hash = 'match-' + rec.id;
  });
}

// ---------- FotMob import ----------
// Runs on a FotMob match page as a bookmarklet: reads the page's own data and hands it to this site.
function fotmobBookmarklet(S) {
  const w = window.open(S + '#import', '_blank');
  let ready = 0, d = null;
  const go = () => { if (ready && d && w) w.postMessage({ rbvImport: d }, new URL(S).origin) };
  addEventListener('message', e => { if (e.source === w && e.data === 'rbv-ready') { ready = 1; go() } });
  (async () => {
    try {
      const h = await (await fetch(location.href)).text();
      const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      const p = JSON.parse(m[1]).props.pageProps, c = p.content || {};
      if (!p.general || !p.general.matchId) throw new Error('Open a match page on FotMob first');
      const lu = t => t && { formation: t.formation, starters: (t.starters || []).map(s => ({ name: s.name, lastName: s.lastName, shirt: s.shirtNumber, x: s.horizontalLayout && s.horizontalLayout.x, y: s.horizontalLayout && s.horizontalLayout.y })) };
      const mf = c.matchFacts || {}, all = c.stats && c.stats.Periods && c.stats.Periods.All;
      d = {
        url: location.href.split('#')[0], general: p.general,
        header: { teams: (p.header.teams || []).map(t => ({ name: t.name, id: t.id, score: t.score })), status: { utcTime: p.header.status && p.header.status.utcTime } },
        info: mf.infoBox,
        halves: ((mf.events && mf.events.events) || []).filter(e => e.type === 'Half').map(e => ({ halfStrShort: e.halfStrShort, homeScore: e.homeScore, awayScore: e.awayScore })),
        stats: ((all && all.stats) || []).map(g => ({ key: g.key, stats: g.stats.map(s => ({ key: s.key, stats: s.stats })) })),
        lineup: c.lineup && { type: c.lineup.lineupType, home: lu(c.lineup.homeTeam), away: lu(c.lineup.awayTeam) }
      };
    } catch (x) { d = { error: String(x.message || x) } }
    go();
  })();
}
const bookmarkletHref = () => 'javascript:' + encodeURIComponent(`(${fotmobBookmarklet.toString()})(${JSON.stringify(location.origin + location.pathname)})`);

const fmNum = v => { const m = String(v ?? '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null };
const fmPct = v => { const m = String(v ?? '').match(/\((\d+)%\)/); return m ? +m[1] : null };
function fromFotmob(d) {
  const g = d.general || {}, info = d.info || {}, teams = d.header?.teams || [];
  const all = {};
  (d.stats || []).forEach(gr => (gr.stats || []).forEach(s => { if (s.stats && s.stats[0] != null && !(s.key in all)) all[s.key] = s.stats }));
  const stats = {};
  const set = (k, key, f = fmNum) => { const v = all[key]; if (v) { const r = [f(v[0]), f(v[1])]; if (r[0] != null || r[1] != null) stats[k] = r } };
  set('possession', 'BallPossesion'); set('xg', 'expected_goals'); set('shots', 'total_shots'); set('shotsOnTarget', 'ShotsOnTarget');
  set('bigChances', 'big_chance'); set('touchesBox', 'touches_opp_box'); set('passes', 'passes'); set('passAccuracy', 'accurate_passes', fmPct);
  set('corners', 'corners'); set('fouls', 'fouls'); set('yellow', 'yellow_cards'); set('red', 'red_cards'); set('offsides', 'Offsides');
  const utc = g.matchTimeUTCDate || d.header?.status?.utcTime;
  let date = '', kickoff = '', season = '';
  if (utc) {
    const pt = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(utc)).map(p => [p.type, p.value]));
    date = `${pt.year}-${pt.month}-${pt.day}`; kickoff = `${pt.hour}:${pt.minute}`;
    const y = +pt.year; season = +pt.month >= 7 ? `${y}/${String(y + 1).slice(2)}` : `${y - 1}/${String(y).slice(2)}`;
  }
  const ht = (d.halves || []).find(h => h.halfStrShort === 'HT');
  const side = (i, lu, ck) => {
    const t = teams[i] || {}, st = lu?.starters || [];
    const s = {
      fm: { id: t.id, name: t.name, color: g.teamColors?.lightMode?.[ck] },
      score: t.score ?? '', ht: ht ? (i ? ht.awayScore : ht.homeScore) : '',
      formation: lu?.formation || '', inPossession: '', outOfPossession: '',
      lineup: st.map(p => p.lastName || p.name), shirts: st.map(p => p.shirt || ''), shapeNote: '', summary: ''
    };
    if (st.length && st.every(p => p.x != null && p.y != null)) s.positions = st.map(p => [p.x, p.y]);
    return s;
  };
  const rn = String(g.leagueRoundName || g.matchRound || '');
  return {
    date, kickoff, season,
    competition: g.leagueId === 40 || g.parentLeagueId === 40 ? 'Jupiler Pro League' : (g.leagueName || ''),
    round: /^\d+$/.test(rn) ? 'Matchday ' + rn : rn,
    stadium: info.Stadium?.name || '', city: String(info.Stadium?.city || '').replace(/\s*\(.*\)$/, ''),
    attendance: info.Attendance || '', referee: info.Referee?.text || '',
    perspective: 'Post-match',
    home: side(0, d.lineup?.home, 'home'), away: side(1, d.lineup?.away, 'away'),
    stats, findings: [], videos: [], notes: '',
    source: { name: 'FotMob', url: d.url, id: String(g.matchId || '') },
    _finished: !!g.finished, _predicted: !!d.lineup && d.lineup.type !== 'standard'
  };
}
function resolveTeam(fm) {
  const key = fm.key || 'fotmobId';
  let t = data.teams.find(x => fm.id && x[key] === fm.id) || data.teams.find(x => x.name.toLowerCase() === String(fm.name || '').toLowerCase());
  if (!t) {
    t = { id: slug(fm.name), name: fm.name, short: String(fm.name).replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), color: fm.color || '#777777', color2: '#ffffff', summary: '' };
    data.teams.push(t);
  }
  if (fm.id && !t[key]) t[key] = fm.id;
  return t.id;
}
function finishDraft(dr) {
  const m = JSON.parse(JSON.stringify(dr));
  ['home', 'away'].forEach(k => { m[k].team = resolveTeam(m[k].fm); delete m[k].fm });
  delete m._finished; delete m._predicted;
  return m;
}

let importMsg = null, importListening = false;
function viewImport() {
  document.title = 'Import from FotMob · ' + data.site.name;
  if (!importListening) {
    importListening = true;
    addEventListener('message', e => {
      if (!/^https:\/\/(www\.)?fotmob\.com$/.test(e.origin) || !e.data || typeof e.data !== 'object' || !e.data.rbvImport) return;
      importMsg = e.data.rbvImport;
      if (location.hash === '#import') viewImport();
    });
  }
  if (window.opener && !importMsg) {
    let n = 0;
    const ping = setInterval(() => {
      if (importMsg || n++ > 30) return clearInterval(ping);
      try { window.opener.postMessage('rbv-ready', '*') } catch { clearInterval(ping) }
    }, 300);
  }
  if (importMsg) return importPreview(importMsg);
  app.innerHTML = `
    <h1>Import matches from FotMob</h1>
    ${window.opener ? '<p class="msg">Getting the match from FotMob…</p>' : ''}
    <p class="summary">FotMob doesn't let other websites read its pages, so the site can't open a pasted link by itself. A bookmark does it instead: it reads the FotMob match page that you have open and sends it here.</p>
    <h2>Set it up once</h2>
    <ol class="steps">
      <li><span>Show the bookmarks bar in your browser (Ctrl+Shift+B, or Cmd+Shift+B on a Mac).</span></li>
      <li><span>Drag this button onto the bookmarks bar: <a class="btn" id="bm" href="#" style="margin-inline-start:8px">Send to Renuki</a></span></li>
    </ol>
    <h2>Every time you add a match</h2>
    <ol class="steps">
      <li><span>Open the match on <a href="https://www.fotmob.com" target="_blank" rel="noopener">fotmob.com</a>.</span></li>
      <li><span>Press <b>Send to Renuki</b> in the bookmarks bar.</span></li>
      <li><span>This site opens in a new tab and shows the match. Press <b>OK</b>, then add your summaries, key findings and shapes.</span></li>
    </ol>`;
  const bm = app.querySelector('#bm');
  bm.setAttribute('href', bookmarkletHref());
  bm.addEventListener('click', e => { e.preventDefault(); bm.textContent = 'Drag me to the bookmarks bar' });
}
function importPreview(raw) {
  if (raw.error) {
    app.innerHTML = `<h1>Couldn't read the match</h1><p class="msg err">${esc(raw.error)}</p><p>Open a single match page on FotMob and press the bookmark again.</p><p><a href="#">Back to matches</a></p>`;
    importMsg = null; return;
  }
  let dr;
  try { dr = fromFotmob(raw) } catch (e) { app.innerHTML = `<h1>Couldn't read the match</h1><p class="msg err">FotMob's page looks different from what the site expects (${esc(e.message)}).</p>`; importMsg = null; return }
  draftPreview(dr, () => { importMsg = null; location.hash = '' });
}
function draftPreview(dr, onCancel) {
  const ex = data.matches.find(x => x.source?.id && x.source.id === dr.source.id && (x.source.name || 'FotMob') === dr.source.name)
    || data.matches.find(x => x.date === dr.date && team(x.home.team).name === dr.home.fm.name);
  const hn = dr.home.fm.name, an = dr.away.fm.name;
  const warn = [!dr._finished && 'This match has not finished yet, so the score and statistics are not final.', dr._predicted && 'FotMob shows predicted line-ups for this match, not the real ones.'].filter(Boolean);
  app.innerHTML = `
    <h1>${ex ? 'This match is already on the site' : 'Add this match?'}</h1>
    <div class="board">
      <span class="team r">${esc(hn)}</span>
      <div><div class="score">${esc(dr.home.score)} – ${esc(dr.away.score)}</div>${dr.home.ht !== '' ? `<div class="ht">HT ${esc(dr.home.ht)} – ${esc(dr.away.ht)}</div>` : ''}</div>
      <span class="team">${esc(an)}</span>
    </div>
    <dl class="facts">${[['Date', [fmtDate(dr.date), dr.kickoff].filter(Boolean).join(', ')], ['Competition', [dr.competition, dr.round].filter(Boolean).join(', ')], ['Stadium', [dr.stadium, dr.city].filter(Boolean).join(', ')], ['Attendance', dr.attendance ? Number(dr.attendance).toLocaleString('en-GB') : ''], ['Line-ups', [dr.home.formation, dr.away.formation].filter(Boolean).join(' v ')], ['Statistics', Object.keys(dr.stats).length + ' figures']].filter(f => f[1]).map(f => `<div><dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>
    ${warn.map(w => `<p class="msg err">${esc(w)}</p>`).join('')}
    <div class="actions" style="margin-top:20px">
      ${ex ? `<button id="upd" type="button">Update match data</button><a class="btn ghost" href="#match-${esc(ex.id)}">Open match</a>` : '<button id="ok" type="button">OK, add match</button>'}
      <button class="ghost" id="no" type="button">Cancel</button>
    </div>
    ${ex ? '<p class="muted small">Updating replaces the match info, statistics and line-ups. Your summaries, findings, shapes and notes stay as they are.</p>' : ''}
    <p class="muted small">Source: ${esc(dr.source.name)}.</p>`;
  app.querySelector('#no').addEventListener('click', onCancel);
  app.querySelector('#ok')?.addEventListener('click', () => {
    importMsg = null;
    editing = { kind: 'match', m: finishDraft(dr), isNew: true };
    if (location.hash === '#admin') viewForm(); else location.hash = 'admin';
  });
  app.querySelector('#upd')?.addEventListener('click', async e => {
    e.target.disabled = true;
    const nm = finishDraft(dr);
    ['date', 'kickoff', 'season', 'competition', 'round', 'stadium', 'city', 'attendance', 'referee', 'stats', 'source'].forEach(k => { if (nm[k] !== '' || !ex[k]) ex[k] = nm[k] });
    ['home', 'away'].forEach(k => ['team', 'score', 'ht', 'formation', 'lineup', 'shirts', 'positions'].forEach(f => { if (nm[k][f] !== undefined) ex[k][f] = nm[k][f] }));
    await persist('Update FotMob data for ' + ex.id);
    importMsg = null; location.hash = 'match-' + ex.id;
  });
}

function teamForm(t) {
  app.innerHTML = `
    <div class="crumbs"><a href="#admin" id="back">Admin</a> / Edit team</div>
    <h1>${esc(t.name)}</h1>
    <form class="form" id="tf"><fieldset><legend>Team</legend><div class="grid">
      <label>Name<input name="name" value="${esc(t.name)}" required></label>
      <label>Short name<small>3 letters</small><input name="short" value="${esc(t.short || '')}" maxlength="4"></label>
      <label>Main colour<input name="color" type="color" value="${esc(t.color || '#777777')}"></label>
      <label>Second colour<input name="color2" type="color" value="${esc(t.color2 || '#ffffff')}"></label>
    </div>
    <label style="margin-top:12px">Team summary<small>Shown on the team page once there are ${data.site.teamSummaryMin || 3} analysed matches</small><textarea name="summary" rows="8">${esc(t.summary || '')}</textarea></label>
    </fieldset>
    <div class="actions"><button type="submit">Save team</button><button class="ghost" type="button" id="cancel">Cancel</button></div></form>`;
  const back = () => { editing = null; viewAdmin() };
  app.querySelector('#cancel').addEventListener('click', back);
  app.querySelector('#back').addEventListener('click', e => { e.preventDefault(); back() });
  app.querySelector('#tf').addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const changed = (f.summary.trim() !== (t.summary || ''));
    Object.assign(t, { name: f.name.trim(), short: f.short.trim().toUpperCase(), color: f.color, color2: f.color2, summary: f.summary.trim() });
    if (changed) { const d = new Date(); t.summaryUpdated = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    await persist('Update team ' + t.id);
    editing = null; viewAdmin();
  });
}

store.del('rbv-apifootball-v1');
load();
}
