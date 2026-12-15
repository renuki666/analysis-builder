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
    (a.dataset.nav === 'home' && (h === '' || h.startsWith('match-'))) || (a.dataset.nav === 'teams' && h.startsWith('team'))));
  if (h.startsWith('match-')) viewMatch(h.slice(6));
  else if (h === 'teams') viewTeams();
  else if (h.startsWith('team-')) viewTeam(h.slice(5));
  else if (h === 'admin') viewAdmin();
  else if (h === 'import') viewImport();
  else if (h === 'add-match') { editing = { kind: 'match', m: null }; viewAdmin() }
  else viewHome();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

// ---------- home ----------
let filt = { team: '', comp: '', q: '' };
function viewHome() {
  const comps = [...new Set(data.matches.map(m => m.competition).filter(Boolean))];
  const teams = data.teams.filter(t => data.matches.some(m => m.home.team === t.id || m.away.team === t.id)).sort((a, b) => a.name.localeCompare(b.name));
  document.title = data.site.name;
  app.innerHTML = `
    <h1>Analysed matches</h1>
    <p class="muted">${esc(data.site.tagline || '')}</p>
    <div class="filters">
      <select id="f-team" aria-label="Team"><option value="">All teams</option>${teams.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select>
      <select id="f-comp" aria-label="Competition"><option value="">All competitions</option>${comps.map(c => `<option>${esc(c)}</option>`).join('')}</select>
      <input id="f-q" type="search" placeholder="Search" aria-label="Search">
    </div>
    <div class="list" id="list"></div>`;
  const ft = app.querySelector('#f-team'), fc = app.querySelector('#f-comp'), fq = app.querySelector('#f-q');
  ft.value = filt.team; fc.value = filt.comp; fq.value = filt.q;
  const draw = () => {
    filt = { team: ft.value, comp: fc.value, q: fq.value.trim().toLowerCase() };
    const ms = data.matches.filter(m =>
      (!filt.team || m.home.team === filt.team || m.away.team === filt.team) &&
      (!filt.comp || m.competition === filt.comp) &&
      (!filt.q || [team(m.home.team).name, team(m.away.team).name, m.stadium, m.round, m.competition].join(' ').toLowerCase().includes(filt.q)));
    app.querySelector('#list').innerHTML = ms.length ? ms.map(rowHtml).join('') : '<p class="muted" style="padding:16px 4px">No matches yet.</p>';
  };
  [ft, fc].forEach(e => e.addEventListener('change', draw)); fq.addEventListener('input', draw);
  draw();
}
function rowHtml(m) {
  const h = team(m.home.team), a = team(m.away.team);
  return `<a class="row" href="#match-${esc(m.id)}">
    <span class="date">${esc(fmtDate(m.date))}</span>
    <span class="t r">${esc(h.name)} ${dot(h)}</span>
    <span class="sc">${esc(m.home.score)} – ${esc(m.away.score)}</span>
    <span class="t">${dot(a)} ${esc(a.name)}</span>
    <span class="tag">${esc([m.competition, m.round].filter(Boolean).join(' · '))}<br>${esc(m.perspective || '')}</span>
  </a>`;
}

// ---------- match ----------
function colorPair(h, a) {
  const hex = c => { const v = String(c || '#888').replace('#', ''); return [0, 2, 4].map(i => parseInt(v.substr(i, 2), 16) || 0) };
  const d = (x, y) => Math.hypot(...hex(x).map((v, i) => v - hex(y)[i]));
  let hc = h.color, ac = a.color;
  if (d(hc, ac) < 90) ac = d(hc, a.color2) > 90 ? a.color2 : '#1a62c8';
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
    ['Competition', [m.competition, m.round].filter(Boolean).join(' · ')],
    ['Season', m.season], ['Stadium', [m.stadium, m.city].filter(Boolean).join(', ')],
    ['Attendance', m.attendance ? Number(m.attendance).toLocaleString('en-GB') : ''],
    ['Referee', m.referee], ['Analysis', m.perspective]
  ].filter(f => f[1]);
  const stats = STATS.filter(([k]) => m.stats && m.stats[k] && (num(m.stats[k][0]) != null || num(m.stats[k][1]) != null));
  app.innerHTML = `
    ${flash ? `<p class="msg ${flash[0]}" style="margin-top:16px">${esc(flash[1])}</p>` : ''}
    <div class="crumbs"><a href="#">Matches</a> / ${esc(h.name)} vs ${esc(a.name)}</div>
    <div class="board">
      <a class="team r" href="#team-${esc(h.id)}">${esc(h.name)} ${dot({ color: hc, color2: h.color2 })}</a>
      <div><div class="score">${esc(m.home.score)} – ${esc(m.away.score)}</div>
        ${m.home.ht != null && m.home.ht !== '' ? `<div class="ht">HT ${esc(m.home.ht)} – ${esc(m.away.ht)}</div>` : ''}</div>
      <a class="team" href="#team-${esc(a.id)}">${dot({ color: ac, color2: a.color2 })} ${esc(a.name)}</a>
    </div>
    <div class="facts">${facts.map(f => `<div><span>${esc(f[0])}</span> <b>${esc(f[1])}</b></div>`).join('')}</div>

    <h2>Shapes</h2>
    <div class="seg" id="seg">
      <button data-v="formation" class="on">Line-up</button>
      <button data-v="inPossession">In possession</button>
      <button data-v="outOfPossession">Out of possession</button>
    </div>
    <div class="pitchbox"><svg id="pitch" viewBox="0 0 105 68" role="img" aria-label="Team shapes on a pitch"></svg></div>
    <div class="shapes" id="shapes"></div>

    ${m.findings?.length ? `<h2>Key findings</h2><ol class="findings">${m.findings.map(f => `<li><span>${esc(f)}</span></li>`).join('')}</ol>` : ''}

    <h2>Team summaries</h2>
    <div class="two">
      ${[[h, m.home, hc], [a, m.away, ac]].map(([t, s, c]) => `
        <div class="card" style="--c1:${esc(c)}"><h3>${esc(t.name)}</h3>
          <p>${esc(s.summary || 'No summary yet.')}</p>
          ${s.shapeNote ? `<p class="muted small">${esc(s.shapeNote)}</p>` : ''}
        </div>`).join('')}
    </div>

    ${stats.length ? `<h2>Match statistics</h2>
    <div class="stats">
      <div class="st"><b>${esc(h.short || h.name)}</b><span></span><b class="n r">${esc(a.short || a.name)}</b></div>
      ${stats.map(([k, label, unit]) => {
        const [x, y] = m.stats[k].map(v => num(v) ?? 0), t = x + y || 1;
        return `<div class="st"><span class="n">${esc(x)}${unit}</span>
          <div><div class="lab">${esc(label)}</div><div class="bars"><i class="h" style="width:${x / t * 100}%"></i><i class="a" style="width:${y / t * 100}%"></i></div></div>
          <span class="n r">${esc(y)}${unit}</span></div>`
      }).join('')}
      <p class="muted small">Source: FotMob.</p>
    </div>` : ''}

    ${m.videos?.length ? `<h2>Video</h2><div class="links">${m.videos.map(v => `<a href="${esc(/^https?:\/\//.test(v.url) ? v.url : '#')}" target="_blank" rel="noopener">${esc(v.title || v.url)}</a>`).join('')}</div>` : ''}
    ${m.notes ? `<h2>Notes</h2><p>${esc(m.notes)}</p>` : ''}
    ${m.source?.name === 'API-Football' ? '<p class="muted small" style="margin-top:32px">Match data and line-ups: API-Football.</p>' : ''}
    ${m.source?.url ? `<p class="muted small" style="margin-top:32px">Match data and line-ups: <a href="${esc(/^https:\/\/www\.fotmob\.com\//.test(m.source.url) ? m.source.url : '#')}" target="_blank" rel="noopener">FotMob</a>.</p>` : ''}
  `;
  flash = null;
  const seg = app.querySelector('#seg');
  const show = v => {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    app.querySelector('#pitch').innerHTML = pitchSvg(m, v, hc, ac);
    const lab = s => s[v] || s.formation || '–';
    app.querySelector('#shapes').innerHTML = `<span><b>${esc(h.name)}</b> ${esc(lab(m.home))}</span><span class="r"><b>${esc(a.name)}</b> ${esc(lab(m.away))}</span>`;
  };
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.v) });
  show('formation');
}
function linesOf(f) { return String(f || '').split('-').map(Number).filter(n => n > 0) }
function sidePlayers(side, view, isHome) {
  if (view === 'formation' && side.positions?.length) {
    return side.positions.map(([px, py], i) => {
      const x = px * 52.5, y = py * 68;
      return { x: isHome ? x : 105 - x, y: isHome ? y : 68 - y, name: side.lineup?.[i], shirt: side.shirts?.[i] };
    });
  }
  const lines = linesOf(side[view] || side.formation);
  const out = [{ x: 5, y: 34, name: side.lineup?.[0] }];
  let k = 1;
  lines.forEach((n, i) => {
    const x = 5 + (i + 1) * (38 / lines.length);
    for (let j = 0; j < n; j++) {
      let y = 68 * (j + 1) / (n + 1);
      out.push({ x, y: isHome ? y : 68 - y, name: side.lineup?.[k] });
      k++;
    }
  });
  return out.map(p => isHome ? p : { ...p, x: 105 - p.x });
}
function pitchSvg(m, view, hc, ac) {
  const L = 'fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".35"';
  let s = `<rect x=".5" y=".5" width="104" height="67" ${L}/><line x1="52.5" y1=".5" x2="52.5" y2="67.5" ${L}/>
    <circle cx="52.5" cy="34" r="9.15" ${L}/><rect x=".5" y="13.85" width="16.5" height="40.3" ${L}/><rect x="88" y="13.85" width="16.5" height="40.3" ${L}/>
    <rect x=".5" y="24.85" width="5.5" height="18.3" ${L}/><rect x="99" y="24.85" width="5.5" height="18.3" ${L}/>`;
  const names = view === 'formation';
  [[m.home, true, hc], [m.away, false, ac]].forEach(([side, isHome, c]) => {
    for (const p of sidePlayers(side, view, isHome)) {
      s += `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="1.9" fill="${esc(c)}" stroke="#fff" stroke-width=".4"/>`;
      if (names && p.shirt) s += `<text x="${p.x.toFixed(2)}" y="${(p.y + 0.75).toFixed(2)}" text-anchor="middle" font-size="2" font-family="Barlow, sans-serif" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width=".25" paint-order="stroke">${esc(p.shirt)}</text>`;
      if (names && p.name) s += `<text x="${p.x.toFixed(2)}" y="${(p.y + 4.6).toFixed(2)}" text-anchor="middle" font-size="2.1" font-family="Barlow, sans-serif" font-weight="600" fill="#fff">${esc(p.name)}</text>`;
    }
  });
  return s;
}

// ---------- teams ----------
function teamMatches(id) { return data.matches.filter(m => m.home.team === id || m.away.team === id) }
function viewTeams() {
  document.title = 'Teams · ' + data.site.name;
  const ts = data.teams.map(t => ({ t, n: teamMatches(t.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n || a.t.name.localeCompare(b.t.name));
  app.innerHTML = `<h1>Teams</h1><p class="muted">Every team that appears in an analysed match.</p>
    <div class="tgrid">${ts.map(({ t, n }) => `<a class="tcard" href="#team-${esc(t.id)}" style="--c1:${esc(t.color)}"><b>${esc(t.name)}</b><span class="muted">${n} ${n === 1 ? 'match' : 'matches'}</span></a>`).join('')}</div>`;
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
    <h1 style="display:flex;align-items:center;gap:12px">${dot(t)} ${esc(t.name)}</h1>
    <div class="kpis">
      <div class="kpi"><div class="big">${ms.length}</div><div class="muted">Matches analysed</div></div>
      <div class="kpi"><div class="big">${w}-${d}-${l}</div><div class="muted">Won, drawn, lost</div></div>
      <div class="kpi"><div class="big">${gf}–${ga}</div><div class="muted">Goals for and against</div></div>
      <div class="kpi"><div class="big">${fmt(avg('xg', true), 'xg')} / ${fmt(avg('xg', false), 'xg')}</div><div class="muted">Average xG for / against</div></div>
      <div class="kpi"><div class="big">${Object.entries(forms).sort((a, b) => b[1] - a[1]).map(f => esc(f[0])).slice(0, 2).join(', ') || '–'}</div><div class="muted">Formations used</div></div>
    </div>
    <h2>How they play</h2>${summary}
    <h2>Analysed matches</h2>
    <div class="list">${persp.map(({ m }) => rowHtml(m)).join('')}</div>
    <h2>Match by match</h2>
    ${persp.map(({ m, op, me }) => `<div class="card" style="--c1:${esc(t.color)};margin-bottom:22px"><h3><a href="#match-${esc(m.id)}">${esc(fmtDate(m.date))} vs ${esc(team(op.team).name)}, ${esc(me.score)}–${esc(op.score)}</a></h3><p>${esc(me.summary || 'No summary for this match.')}</p></div>`).join('')}
    <h2>Average statistics</h2>
    <div class="tablewrap scroll"><table><thead><tr><th>Statistic</th><th class="num">${esc(t.short || t.name)}</th><th class="num">Opponents</th></tr></thead>
      <tbody>${STATS.map(([k, label, unit]) => `<tr><td>${esc(label)}</td><td class="num">${fmt(avg(k, true), k)}${avg(k, true) != null ? unit : ''}</td><td class="num">${fmt(avg(k, false), k)}${avg(k, false) != null ? unit : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------- admin ----------
function gh() { return store.get(GH_KEY) || {} }
function b64(s) { const b = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(r) }
async function ghSave(msg) {
  const c = gh();
  if (!c.owner || !c.repo || !c.token) return false;
  const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/data/matches.json`;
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
  flash = ['ok', 'Saved in this browser only. Connect GitHub below to publish it to the site.'];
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
    <div class="adminlist">${data.matches.map(m => `<div><span>${esc(fmtDate(m.date))} · ${esc(team(m.home.team).name)} ${esc(m.home.score)}–${esc(m.away.score)} ${esc(team(m.away.team).name)}</span>
      <span class="actions"><button class="ghost" data-edit="${esc(m.id)}" type="button">Edit</button><button class="ghost" data-del="${esc(m.id)}" type="button">Delete</button></span></div>`).join('') || '<p class="muted">No matches.</p>'}</div>
    <h2>Teams</h2>
    <div class="adminlist">${data.teams.map(t => `<div><span>${dot(t)} ${esc(t.name)} <span class="muted small">${teamMatches(t.id).length} matches${t.summary ? ', summary written' : ''}</span></span>
      <button class="ghost" data-team="${esc(t.id)}" type="button">Edit team</button></div>`).join('')}</div>
    <h2>Match data</h2>
    <p class="muted">Key for searching matches by team (API-Football, free plan: 100 requests a day, about 3 per match). It stays in this browser.</p>
    <form id="aff" class="actions"><input name="key" type="password" value="${esc(afKey())}" placeholder="API-Football key" autocomplete="off" style="flex:1;min-width:220px"><button type="submit">Save key</button></form>
    <p class="muted small">${afKey() ? 'Key saved.' : 'No key yet. Get one free at dashboard.api-football.com.'}</p>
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
  app.querySelector('#aff').addEventListener('submit', e => {
    e.preventDefault();
    store.set(AF_KEY, { key: new FormData(e.target).get('key').trim() });
    flash = ['ok', 'API-Football key saved. Use + Add match to search for a match.']; viewAdmin();
  });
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
    </fieldset>`;
  };
  const imported = !!m.source;
  const srcName = m.source?.name || 'FotMob';
  const dataLine = imported ? `${esc(tn(m.home.team))} ${esc(m.home.score)}–${esc(m.away.score)} ${esc(tn(m.away.team))} · ${esc(fmtDate(m.date))} · ${esc([m.competition, m.round].filter(Boolean).join(', '))} · stats and line-ups` : '';
  app.innerHTML = `
    <div class="crumbs"><a href="#admin" id="back">Admin</a> / ${isNew ? 'Add match' : 'Edit match'}</div>
    <h1>${isNew ? 'Add match' : 'Edit match'}</h1>
    ${imported || !isNew ? '' : findBox()}
    <datalist id="teamlist">${data.teams.map(t => `<option value="${esc(t.name)}">`).join('')}</datalist>
    <form class="form" id="mf">
      <details class="srcbox" ${imported || (isNew && afKey()) ? '' : 'open'}>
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
        <label style="margin-top:12px">Notes<textarea name="notes" rows="3">${esc(m.notes || '')}</textarea></label>
        <label style="margin-top:12px">Video links<small>One per line: title | https://link</small><textarea name="videos" rows="3">${esc((m.videos || []).map(v => `${v.title} | ${v.url}`).join('\n'))}</textarea></label>
      </fieldset>
      <p id="ferr" class="msg err" hidden></p>
      <div class="actions"><button type="submit">Save match</button><button class="ghost" type="button" id="cancel">Cancel</button></div>
    </form>`;
  if (!imported && isNew) bindFind(viewForm);
  app.querySelector('#mf').addEventListener('invalid', e => { const d = e.target.closest('details'); if (d) d.open = true }, true);
  const back = () => { editing = null; location.hash === '#admin' ? viewAdmin() : (location.hash = 'admin') };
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
      shapeNote: f[k + '.shapeNote'].trim(), summary: f[k + '.summary'].trim()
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
    <ol class="findings">
      <li><span>Show the bookmarks bar in your browser (Ctrl+Shift+B, or Cmd+Shift+B on a Mac).</span></li>
      <li><span>Drag this button onto the bookmarks bar: <a class="btn" id="bm" href="#" style="margin-inline-start:8px">Send to Renuki</a></span></li>
    </ol>
    <h2>Every time you add a match</h2>
    <ol class="findings">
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
    <div class="facts">${[['Date', [fmtDate(dr.date), dr.kickoff].filter(Boolean).join(', ')], ['Competition', [dr.competition, dr.round].filter(Boolean).join(' · ')], ['Stadium', [dr.stadium, dr.city].filter(Boolean).join(', ')], ['Attendance', dr.attendance ? Number(dr.attendance).toLocaleString('en-GB') : ''], ['Line-ups', [dr.home.formation, dr.away.formation].filter(Boolean).join(' v ')], ['Statistics', Object.keys(dr.stats).length + ' figures']].filter(f => f[1]).map(f => `<div><span>${esc(f[0])}</span> <b>${esc(f[1])}</b></div>`).join('')}</div>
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

// ---------- API-Football search ----------
const AF_KEY = 'rbv-apifootball-v1';
const afKey = () => (store.get(AF_KEY) || {}).key || '';
async function af(path) {
  const r = await fetch('https://v3.football.api-sports.io/' + path, { headers: { 'x-apisports-key': afKey() } });
  const j = await r.json().catch(() => ({}));
  const errs = j.errors && (Array.isArray(j.errors) ? j.errors : Object.values(j.errors));
  if (!r.ok || (errs && errs.length)) throw new Error((errs && errs.join(' ')) || `API-Football error (${r.status})`);
  return j.response || [];
}
function brusselsParts(ts) {
  const pt = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts)).map(p => [p.type, p.value]));
  return { date: `${pt.year}-${pt.month}-${pt.day}`, time: `${pt.hour}:${pt.minute}` };
}
function fromApiFootball(fx) {
  const f = fx.fixture || {}, lg = fx.league || {}, tm = fx.teams || {};
  const when = brusselsParts((f.timestamp ? f.timestamp * 1000 : f.date));
  const st = {};
  (fx.statistics || []).forEach((s, i) => (s.statistics || []).forEach(x => { (st[x.type] = st[x.type] || [null, null])[s.team?.id === tm.away?.id ? 1 : 0] = x.value }));
  const stats = {};
  const set = (k, type) => { const v = st[type]; if (v) { const r = [fmNum(v[0]), fmNum(v[1])]; if (r[0] != null || r[1] != null) stats[k] = r } };
  set('possession', 'Ball Possession'); set('xg', 'expected_goals'); set('shots', 'Total Shots'); set('shotsOnTarget', 'Shots on Goal');
  set('passes', 'Total passes'); set('passAccuracy', 'Passes %'); set('corners', 'Corner Kicks'); set('fouls', 'Fouls');
  set('yellow', 'Yellow Cards'); set('red', 'Red Cards'); set('offsides', 'Offsides');
  const side = k => {
    const t = tm[k] || {}, lu = (fx.lineups || []).find(l => l.team?.id === t.id) || {};
    const xi = (lu.startXI || []).map(p => p.player || {});
    const s = {
      fm: { id: t.id, name: t.name, color: lu.team?.colors?.player?.primary ? '#' + lu.team.colors.player.primary : '', key: 'apifId' },
      score: fx.goals?.[k] ?? '', ht: fx.score?.halftime?.[k] ?? '',
      formation: lu.formation || '', inPossession: '', outOfPossession: '',
      lineup: xi.map(p => String(p.name || '').replace(/^[A-Z]\.\s*/, '')), shirts: xi.map(p => String(p.number ?? '')), shapeNote: '', summary: ''
    };
    if (xi.length && xi.every(p => /^\d+:\d+$/.test(p.grid || ''))) {
      const g = xi.map(p => p.grid.split(':').map(Number)), rows = Math.max(...g.map(x => x[0]));
      s.positions = g.map(([r, c]) => {
        const n = g.filter(x => x[0] === r).length;
        return [0.1 + (r - 1) * (0.77 / Math.max(rows - 1, 1)), c / (n + 1)];
      });
    }
    return s;
  };
  const season = lg.season ? `${lg.season}/${String(lg.season + 1).slice(2)}` : '';
  const rd = String(lg.round || '').match(/Regular Season - (\d+)/);
  return {
    date: when.date, kickoff: when.time, season,
    competition: lg.name || '', round: rd ? 'Matchday ' + rd[1] : (lg.round || ''),
    stadium: f.venue?.name || '', city: f.venue?.city || '', attendance: '', referee: String(f.referee || '').replace(/,.*$/, ''),
    perspective: 'Post-match', home: side('home'), away: side('away'),
    stats, findings: [], videos: [], notes: '',
    source: { name: 'API-Football', id: String(f.id || ''), url: '' },
    _finished: ['FT', 'AET', 'PEN'].includes(f.status?.short), _predicted: !(fx.lineups || []).length
  };
}

let afState = { q: '', teams: null, team: null, fixtures: null, err: '', busy: '' };
function findBox() {
  if (!afKey()) return `<div class="msg">Search for a match by team: add your free API-Football key in <a href="#admin">Admin</a>, under Match data.
    Or open the match on FotMob and press the <b>Send to Renuki</b> bookmark (<a href="#import">set it up</a>).</div>`;
  const s = afState;
  return `<p class="msg">Open the match on FotMob and press the <b>Send to Renuki</b> bookmark (<a href="#import">set it up</a>), or search below.</p><fieldset><legend>Find the match (API-Football)</legend>
    <form id="afq" class="actions"><input name="q" placeholder="Team, e.g. Mechelen" value="${esc(s.q)}" style="flex:1;min-width:200px" autocomplete="off"><button type="submit">Search</button></form>
    ${s.busy ? `<p class="muted">${esc(s.busy)}</p>` : ''}
    ${s.err ? `<p class="msg err">${esc(s.err)}</p>` : ''}
    ${s.teams && !s.team ? (s.teams.length ? `<div class="adminlist" style="margin:12px 0 0">${s.teams.map(t => `<div><span>${esc(t.team.name)} <span class="muted small">${esc(t.team.country || '')}</span></span><button class="ghost" type="button" data-aft="${esc(t.team.id)}">Show matches</button></div>`).join('')}</div>` : '<p class="muted">No team found.</p>') : ''}
    ${s.team && s.fixtures ? `<p style="margin:14px 0 6px"><b>${esc(s.team.name)}</b> · <a href="#" id="afback">another team</a></p>
      <div class="adminlist">${s.fixtures.map(fx => { const w = brusselsParts(fx.fixture.timestamp * 1000); const done = ['FT', 'AET', 'PEN'].includes(fx.fixture.status.short);
        return `<div><span>${esc(fmtDate(w.date))} · ${esc(fx.teams.home.name)} ${done ? esc(fx.goals.home) + '–' + esc(fx.goals.away) : 'v'} ${esc(fx.teams.away.name)} <span class="muted small">${esc(fx.league.name)}</span></span><button class="ghost" type="button" data-afx="${esc(fx.fixture.id)}">Choose</button></div>` }).join('') || '<p class="muted">No matches found.</p>'}</div>` : ''}
  </fieldset>`;
}
function bindFind(rerender) {
  const run = async (busy, fn) => { afState.busy = busy; afState.err = ''; rerender(); let done = false; try { done = await fn() } catch (e) { afState.err = e.message } afState.busy = ''; if (!done) rerender() };
  app.querySelector('#afq')?.addEventListener('submit', e => {
    e.preventDefault();
    const q = new FormData(e.target).get('q').trim();
    if (q.length < 3) { afState.err = 'Type at least 3 letters.'; return rerender() }
    afState = { q, teams: null, team: null, fixtures: null, err: '', busy: '' };
    run('Searching…', async () => { afState.teams = (await af('teams?search=' + encodeURIComponent(q))).slice(0, 8) });
  });
  app.querySelectorAll('[data-aft]').forEach(b => b.addEventListener('click', () => {
    const t = afState.teams.find(x => String(x.team.id) === b.dataset.aft).team;
    run('Loading matches…', async () => {
      const [last, next] = await Promise.all([af(`fixtures?team=${t.id}&last=10`), af(`fixtures?team=${t.id}&next=3`).catch(() => [])]);
      afState.team = t; afState.fixtures = [...next.reverse(), ...last];
    });
  }));
  app.querySelector('#afback')?.addEventListener('click', e => { e.preventDefault(); afState.team = null; afState.fixtures = null; rerender() });
  app.querySelectorAll('[data-afx]').forEach(b => b.addEventListener('click', () => run('Loading the match…', async () => {
    const fx = (await af('fixtures?id=' + b.dataset.afx))[0];
    if (!fx) throw new Error('Match not found.');
    afState.busy = '';
    draftPreview(fromApiFootball(fx), () => { editing = { kind: 'match', m: null }; viewForm() });
    return true;
  })));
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

load();
}
