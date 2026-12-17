// Analysis Builder: fill in a form, get a 1–2 page opposition report as a PDF.
// Everything runs in the browser. Reports are kept in this browser (localStorage) and can be saved to a file.
{
const STORE = 'ab-reports-v1';
const PRESETS = ['4-4-2', '4-3-3', '4-2-3-1', '4-1-4-1', '4-4-1-1', '4-3-1-2', '4-1-2-1-2', '4-2-2-2', '4-2-4', '3-5-2', '3-4-3', '3-4-2-1', '3-4-1-2', '3-1-4-2', '5-3-2', '5-4-1', '3-2-5', '2-3-5', '3-2-4-1', '2-3-2-3', '4-1-5'];
const SHAPES = [
  ['base', 'Base shape', '4-2-3-1'],
  ['inPos', 'In possession', '3-2-5'],
  ['outPos', 'Out of possession', '4-4-2']
];
const BLOCKS = { high: 'High block', mid: 'Mid block', low: 'Low block' };

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = o => JSON.parse(JSON.stringify(o));

function blank() {
  return {
    id: uid(), updated: Date.now(),
    match: { opponent: '', us: 'FCV Dender EH', competition: '', date: '', kickoff: '', venue: 'Home', preparedBy: '', basedOn: '' },
    summary: { inPos: '', outPos: '', chance: '' },
    kit: '#c8102e', labels: 'both',
    shapes: {
      base: { formation: '4-2-3-1', note: '', pos: null, order: null },
      inPos: { formation: '3-2-5', note: '', pos: null, order: null },
      outPos: { formation: '4-4-2', note: '', block: 'mid', pos: null, order: null }
    },
    squad: Array.from({ length: 11 }, () => ({ num: '', name: '' })),
    form: { results: '', goals: '', xg: '', possession: '', setPieces: '', note: '' },
    xi: '',
    phases: { buildUp: '', progression: '', creation: '', pressing: '', afterLoss: '', afterWin: '' },
    setPieces: { cornersA: '', cornersD: '', freeKicksA: '', freeKicksD: '', throwInsA: '', throwInsD: '' },
    strengths: '', weaknesses: '',
    threats: Array.from({ length: 3 }, () => ({ player: '', pos: '', danger: '', limit: '' })),
    hurt: Array.from({ length: 5 }, () => ({ weakness: '', evidence: '', idea: '' })),
    clips: { link: '', note: '' }
  };
}
// Fill fields missing from reports saved by an older version.
function upgrade(r) {
  const b = blank();
  const fill = (t, s) => { for (const k in s) { if (t[k] === undefined) t[k] = clone(s[k]); else if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && t[k] && typeof t[k] === 'object') fill(t[k], s[k]) } };
  fill(r, b);
  return r;
}

// ---------- storage ----------
let db = (() => { try { return JSON.parse(localStorage.getItem(STORE)) } catch { return null } })() || { current: null, list: {} };
let rep;
function save() {
  rep.updated = Date.now();
  db.list[rep.id] = rep; db.current = rep.id;
  try { localStorage.setItem(STORE, JSON.stringify(db)) } catch {}
}
function open(id) {
  rep = upgrade(db.list[id] || blank());
  save(); buildForm(); fillPicker(); render();
}
const repTitle = r => [r.match.opponent || 'Untitled report', r.match.date].filter(Boolean).join(' · ');
function fillPicker() {
  const items = Object.values(db.list).sort((a, b) => b.updated - a.updated);
  $('#pick').innerHTML = items.map(r => `<option value="${esc(r.id)}"${r.id === rep.id ? ' selected' : ''}>${esc(repTitle(r))}</option>`).join('');
}

// ---------- formations ----------
const lineCounts = f => String(f || '').split(/[^0-9]+/).map(Number).filter(n => n > 0);
function xs(n) {
  if (n === 1) return [34];
  const m = n >= 5 ? 6 : n === 4 ? 9 : n === 3 ? 15 : 22;
  return Array.from({ length: n }, (_, j) => m + (68 - 2 * m) * j / (n - 1));
}
function yRange(k, block) {
  if (k === 'base') return [80, 30];
  if (k === 'inPos') return [66, 20];
  return { high: [54, 26], mid: [70, 42], low: [84, 60] }[block || 'mid'];
}
function autoPos(k, sh) {
  const L = lineCounts(sh.formation), [a, b] = yRange(k, sh.block);
  const ps = [[34, 98]];
  L.forEach((n, i) => { const y = L.length === 1 ? (a + b) / 2 : a + (b - a) * i / (L.length - 1); xs(n).forEach(x => ps.push([x, y])) });
  while (ps.length < 11) ps.push([6 + (ps.length - 1) * 5.5, 104]);
  return ps.slice(0, 11);
}
const positions = k => { const sh = rep.shapes[k]; return sh.pos && sh.pos.length === 11 ? sh.pos : autoPos(k, sh) };
// Which player stands on which spot. The base shape defines the players; other shapes match each player to the closest spot.
function order(k) {
  const sh = rep.shapes[k];
  if (sh.order && sh.order.length === 11) return sh.order;
  if (k === 'base') return [...Array(11).keys()];
  const bp = positions('base'), bo = order('base'), tp = positions(k);
  const norm = ps => { const ys = ps.slice(1).map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys); return ps.map(([x, y]) => [x / 68, hi > lo ? (y - lo) / (hi - lo) : .5]) };
  const nb = norm(bp), nt = norm(tp);
  const res = Array(11).fill(null); res[0] = bo[0];
  const pairs = [];
  for (let t = 1; t < 11; t++) for (let s = 1; s < 11; s++) pairs.push([Math.hypot(nt[t][0] - nb[s][0], (nt[t][1] - nb[s][1]) * .8), t, bo[s]]);
  pairs.sort((p, q) => p[0] - q[0]);
  const used = new Set();
  for (const [, t, p] of pairs) if (res[t] === null && !used.has(p)) { res[t] = p; used.add(p) }
  // Improve the greedy match: swap two players whenever that shortens the total (squared) distance moved.
  const at = {}; for (let s = 1; s < 11; s++) at[bo[s]] = nb[s];
  const cost = (t, p) => { const a = nt[t], b = at[p]; return (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * .8) ** 2 };
  for (let pass = 0, better = true; better && pass < 50; pass++) {
    better = false;
    for (let i = 1; i < 11; i++) for (let j = i + 1; j < 11; j++)
      if (cost(i, res[j]) + cost(j, res[i]) < cost(i, res[i]) + cost(j, res[j]) - 1e-9) { [res[i], res[j]] = [res[j], res[i]]; better = true }
  }
  return res;
}
function slotLabels(f) {
  const L = lineCounts(f), out = ['GK'];
  const named = {
    def: { 1: ['CB'], 2: ['LCB', 'RCB'], 3: ['LCB', 'CB', 'RCB'], 4: ['LB', 'LCB', 'RCB', 'RB'], 5: ['LWB', 'LCB', 'CB', 'RCB', 'RWB'] },
    dm: { 1: ['DM'], 2: ['LDM', 'RDM'], 3: ['LCM', 'DM', 'RCM'] },
    mid: { 1: ['CM'], 2: ['LCM', 'RCM'], 3: ['LCM', 'CM', 'RCM'], 4: ['LM', 'LCM', 'RCM', 'RM'], 5: ['LWB', 'LCM', 'CM', 'RCM', 'RWB'] },
    am: { 1: ['AM'], 2: ['LAM', 'RAM'], 3: ['LW', 'AM', 'RW'], 4: ['LW', 'LAM', 'RAM', 'RW'], 5: ['LW', 'LIF', 'AM', 'RIF', 'RW'] },
    fw: { 1: ['ST'], 2: ['LS', 'RS'], 3: ['LW', 'ST', 'RW'], 4: ['LW', 'LS', 'RS', 'RW'], 5: ['LW', 'LIF', 'ST', 'RIF', 'RW'], 6: ['LW', 'LIF', 'LS', 'RS', 'RIF', 'RW'] }
  };
  L.forEach((n, i) => {
    const kind = i === 0 ? 'def' : i === L.length - 1 ? 'fw' : L.length >= 4 && i === 1 ? 'dm' : L.length >= 4 && i === L.length - 2 ? 'am' : 'mid';
    const names = named[kind][n] || Array.from({ length: n }, (_, j) => `P${out.length + j}`);
    out.push(...names);
  });
  while (out.length < 11) out.push('—');
  return out.slice(0, 11);
}

// ---------- pitch ----------
function pitchSvg(k, editable) {
  const ps = positions(k), ord = order(k), sh = rep.shapes[k];
  const kit = rep.kit || '#c8102e';
  const ink = (() => { const h = kit.replace('#', ''); const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16); const r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff' })();
  const W = 'stroke="#fff" stroke-opacity=".85" stroke-width=".35" fill="none"';
  let s = `<svg class="pitch" viewBox="-3 -3 74 111" xmlns="http://www.w3.org/2000/svg" data-shape="${k}" role="img" aria-label="${esc(SHAPES.find(x => x[0] === k)[1])}: ${esc(sh.formation)}">`;
  s += `<rect x="-3" y="-3" width="74" height="111" fill="#2f8a4e"/>`;
  for (let i = 0; i < 10; i += 2) s += `<rect x="0" y="${i * 10.5}" width="68" height="10.5" fill="#34924f"/>`;
  s += `<rect x="0" y="0" width="68" height="105" ${W}/><line x1="0" y1="52.5" x2="68" y2="52.5" ${W}/><circle cx="34" cy="52.5" r="9.15" ${W}/><circle cx="34" cy="52.5" r=".5" fill="#fff" fill-opacity=".85"/>
    <rect x="13.84" y="0" width="40.32" height="16.5" ${W}/><rect x="24.84" y="0" width="18.32" height="5.5" ${W}/><path d="M26.7 16.5 A9.15 9.15 0 0 0 41.3 16.5" ${W}/>
    <rect x="13.84" y="88.5" width="40.32" height="16.5" ${W}/><rect x="24.84" y="99.5" width="18.32" height="5.5" ${W}/><path d="M26.7 88.5 A9.15 9.15 0 0 1 41.3 88.5" ${W}/>`;
  if (k === 'outPos') {
    const ys = ps.slice(1).map(p => p[1]);
    const top = Math.min(...ys) - 4, bot = Math.max(...ys) + 4;
    s += `<rect x="1" y="${top.toFixed(1)}" width="66" height="${(bot - top).toFixed(1)}" fill="#fff" fill-opacity=".09" stroke="#fff" stroke-opacity=".5" stroke-width=".3" stroke-dasharray="1.2 1"/>`;
  }
  const showNum = rep.labels !== 'name', showName = rep.labels !== 'num';
  ps.forEach(([x, y], slot) => {
    const p = rep.squad[ord[slot]] || {};
    const num = p.num || (showName && p.name ? '' : slotLabels(rep.shapes.base.formation)[order('base').indexOf(ord[slot])] || '');
    const short = String(p.name || '').trim().split(/\s+/).pop();
    s += `<g class="pl${editable && sel && sel.k === k && sel.slot === slot ? ' sel' : ''}" data-slot="${slot}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})">`;
    s += `<circle r="3.3" fill="${esc(kit)}" stroke="#fff" stroke-width=".55"/>`;
    if (showNum && num) s += `<text y="1.05" text-anchor="middle" font-size="${String(num).length > 2 ? 2.2 : 2.9}" font-weight="700" fill="${ink}">${esc(num)}</text>`;
    if (showName && short) s += `<text y="6.7" text-anchor="middle" font-size="2.55" font-weight="600" fill="#fff" stroke="#0b3d1f" stroke-width=".55" stroke-opacity=".7" paint-order="stroke">${esc(short)}</text>`;
    s += `</g>`;
  });
  s += `</svg>`;
  return s;
}

// ---------- report ----------
const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const points = t => String(t || '').split('\n').map(l => l.trim().replace(/^[-•*–]\s*/, '')).filter(Boolean);
const ul = t => { const p = points(t); return p.length ? `<ul>${p.map(l => `<li>${inline(l)}</li>`).join('')}</ul>` : '' };
const fmtDate = d => { if (!d) return ''; const [y, m, day] = d.split('-').map(Number); return new Date(y, m - 1, day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) };
const usName = () => rep.match.us.trim() || 'Us';
const oppName = () => rep.match.opponent.trim() || '[Opponent]';

function render() {
  const m = rep.match, sh = rep.shapes;
  let n = 0;
  const section = (title, body, empty) => `<section class="rs${empty ? ' empty' : ''}"><h2><span class="no">${empty ? '' : ++n}</span>${esc(title)}</h2>${empty ? '<p class="ph">Empty: this part is left out of the PDF.</p>' : body}</section>`;
  const block = (title, t) => points(t).length ? `<div class="blk"><h3>${esc(title)}</h3>${ul(t)}</div>` : '';

  const fixture = m.venue === 'Away' ? `${oppName()} vs ${usName()}` : `${usName()} vs ${oppName()}`;
  const meta = [fixture, m.competition, [fmtDate(m.date), m.kickoff].filter(Boolean).join(', '), m.venue === 'Neutral' ? 'Neutral venue' : ''].filter(Boolean);
  let h = `<header class="rh">
    <div class="kicker">Opposition report</div>
    <h1>${esc(oppName())}</h1>
    <p class="meta">${meta.map(esc).join('<i>·</i>')}</p>
    ${m.preparedBy || m.basedOn ? `<p class="meta2">${m.preparedBy ? `<b>Prepared by</b> ${esc(m.preparedBy)}` : ''}${m.preparedBy && m.basedOn ? '<br>' : ''}${m.basedOn ? `<b>Based on</b> ${esc(m.basedOn)}` : ''}</p>` : ''}
  </header>`;

  const sum = [['In possession', rep.summary.inPos], ['Out of possession', rep.summary.outPos], [`Biggest opportunity for ${usName()}`, rep.summary.chance]].filter(x => x[1].trim());
  h += sum.length ? `<section class="sum"><h2>Summary</h2><dl>${sum.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${inline(v)}</dd></div>`).join('')}</dl></section>` : `<section class="sum empty"><h2>Summary</h2><p class="ph">Empty: this part is left out of the PDF.</p></section>`;

  // 1. Shape and form
  const shapeCap = k => {
    const s = sh[k], label = SHAPES.find(x => x[0] === k)[1];
    return `<figure><figcaption><b>${esc(label)}</b><span>${esc(s.formation)}${k === 'outPos' && s.block ? ` · ${esc(BLOCKS[s.block])}` : ''}</span></figcaption>${pitchSvg(k, true)}${s.note.trim() ? `<p class="fn">${inline(s.note)}</p>` : ''}</figure>`;
  };
  const shown = SHAPES.map(x => x[0]).filter(k => lineCounts(sh[k].formation).length);
  const f = rep.form;
  const formRows = [['Results', f.results], ['Goals for / against', f.goals], ['xG for / against per game', f.xg], ['Possession', f.possession], ['Goals from set pieces', f.setPieces]].filter(x => x[1].trim());
  let s1 = shown.length ? `<div class="pitches n${shown.length}">${shown.map(shapeCap).join('')}</div>` : '';
  if (formRows.length) s1 += `<table class="strip"><thead><tr><th class="lead">Last 5 league games</th>${formRows.map(r => `<th>${esc(r[0])}</th>`).join('')}</tr></thead><tbody><tr><td class="lead">${inline(f.note) || ''}</td>${formRows.map(r => `<td class="nw">${inline(r[1])}</td>`).join('')}</tr></tbody></table>`;
  if (rep.xi.trim()) s1 += `<p class="xi"><b>Likely XI and absences.</b> ${inline(rep.xi)}</p>`;
  h += section('Shape and form', s1, !s1);

  // 2. In possession
  const p = rep.phases;
  const s2 = [block('Build-up', p.buildUp), block('Progression', p.progression), block('Chance creation', p.creation)].filter(Boolean);
  h += section('In possession', `<div class="cols c${s2.length}">${s2.join('')}</div>`, !s2.length);

  // 3. Out of possession and transitions
  const s3 = [block('Pressing and block', p.pressing), block('After losing the ball', p.afterLoss), block('After winning the ball', p.afterWin)].filter(Boolean);
  h += section('Out of possession and transitions', `<div class="cols c${s3.length}">${s3.join('')}</div>`, !s3.length);

  // Set pieces
  const sp = rep.setPieces;
  const spRows = [['Corners', sp.cornersA, sp.cornersD], ['Free kicks', sp.freeKicksA, sp.freeKicksD], ['Throw-ins', sp.throwInsA, sp.throwInsD]].filter(r => r[1].trim() || r[2].trim());
  h += section('Set pieces', `<table class="tbl sp"><thead><tr><th></th><th>Attacking</th><th>Defending</th></tr></thead><tbody>${spRows.map(r => `<tr><th>${r[0]}</th><td>${inline(r[1])}</td><td>${inline(r[2])}</td></tr>`).join('')}</tbody></table>`, !spRows.length);

  // Strengths and weaknesses
  const sw = [points(rep.strengths).length ? `<div class="blk st"><h3>Strengths</h3>${ul(rep.strengths)}</div>` : '', points(rep.weaknesses).length ? `<div class="blk wk"><h3>Weaknesses</h3>${ul(rep.weaknesses)}</div>` : ''].filter(Boolean);
  h += section('Strengths and weaknesses', `<div class="cols c${sw.length}">${sw.join('')}</div>`, !sw.length);

  // Key threats
  const th = rep.threats.filter(t => t.player.trim() || t.danger.trim());
  h += section('Key threats', `<table class="tbl"><thead><tr><th style="width:20%">Player</th><th style="width:13%">Position, foot</th><th>What makes them dangerous</th><th>How to limit it</th></tr></thead><tbody>${th.map(t => `<tr><td><b>${inline(t.player)}</b></td><td>${inline(t.pos)}</td><td>${inline(t.danger)}</td><td>${inline(t.limit)}</td></tr>`).join('')}</tbody></table>`, !th.length);

  // How we can hurt them
  const hu = rep.hurt.filter(t => t.weakness.trim() || t.idea.trim());
  h += section(`How ${usName()} can hurt them`, `<table class="tbl hurt"><thead><tr><th style="width:5%">#</th><th style="width:30%">Weakness seen</th><th style="width:27%">Evidence</th><th>Suggestion for ${esc(usName())}</th></tr></thead><tbody>${hu.map((t, i) => `<tr><td class="no">${i + 1}</td><td>${inline(t.weakness)}</td><td>${inline(t.evidence)}</td><td>${inline(t.idea)}</td></tr>`).join('')}</tbody></table>`, !hu.length);

  if (rep.clips.link.trim() || rep.clips.note.trim()) {
    const link = rep.clips.link.trim();
    h += `<p class="clips"><b>Clips.</b> ${inline(rep.clips.note)}${link ? ` <a href="${esc(/^https?:\/\//i.test(link) ? link : 'https://' + link)}">${esc(link.replace(/^https?:\/\//i, ''))}</a>` : ''}</p>`;
  }
  $('#report').innerHTML = h;
  pageStyle();
  requestAnimationFrame(fit);
}

function pageStyle() {
  let el = $('#pagestyle');
  if (!el) { el = document.createElement('style'); el.id = 'pagestyle'; document.head.append(el) }
  const left = ['Opposition report: ' + oppName(), rep.match.preparedBy].filter(Boolean).join(' · ');
  el.textContent = `@page{@bottom-left{content:${JSON.stringify(left)}}}`;
}

// ---------- preview scale and page estimate ----------
const PAGE_H = (297 - 26) * 96 / 25.4; // printable height in CSS px (13 mm margins)
function fit() {
  const box = $('.pvscroll'), sc = $('#pvscale'), r = $('#report');
  const scale = Math.min(1, (box.clientWidth - 24) / r.offsetWidth);
  sc.style.setProperty('--s', scale);
  sc.style.height = r.offsetHeight * scale + 'px';
  r.querySelectorAll('.pb').forEach(e => e.remove());
  const content = r.scrollHeight - parseFloat(getComputedStyle(r).paddingTop) * 2;
  const pages = Math.max(1, Math.ceil(content / PAGE_H));
  for (let i = 1; i < pages; i++) { const d = document.createElement('div'); d.className = 'pb'; d.style.top = parseFloat(getComputedStyle(r).paddingTop) + i * PAGE_H + 'px'; d.textContent = `page ${i + 1}`; r.append(d) }
  const el = $('#pages');
  el.textContent = `≈ ${pages} page${pages > 1 ? 's' : ''}`;
  el.className = pages > 2 ? 'warn' : 'ok';
  el.title = pages > 2 ? 'Longer than 2 pages: shorten points or leave some parts empty' : '';
}

// ---------- form ----------
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
const set = (o, path, v) => { const ks = path.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v };
const inp = (path, label, ph = '', type = 'text', extra = '') => `<label><span>${label}</span><input type="${type}" name="${path}" value="${esc(get(rep, path))}" placeholder="${esc(ph)}" ${extra}></label>`;
const area = (path, label, ph = '', rows = 3, hint = '') => `<label><span>${label}${hint ? `<small>${hint}</small>` : ''}</span><textarea name="${path}" rows="${rows}" placeholder="${esc(ph)}">${esc(get(rep, path))}</textarea></label>`;

function squadRows() {
  const labs = slotLabels(rep.shapes.base.formation), bo = order('base');
  return rep.squad.map((_, i) => `<div class="sq"><b>${esc(labs[bo.indexOf(i)] || '')}</b><input name="squad.${i}.num" value="${esc(rep.squad[i].num)}" placeholder="#" inputmode="numeric" aria-label="Shirt number"><input name="squad.${i}.name" value="${esc(rep.squad[i].name)}" placeholder="Name" aria-label="Player name"></div>`).join('');
}

function buildForm() {
  const ONE = 'One point per line. **Bold** works.';
  $('#form').innerHTML = `
  <details open><summary>Match</summary>
    <div class="g2">${inp('match.opponent', 'Opponent', 'KAS Eupen')}${inp('match.us', 'Your team', 'FCV Dender EH')}</div>
    <div class="g2">${inp('match.competition', 'Competition, round', 'Challenger Pro League, round 17')}
      <label><span>Venue for your team</span><select name="match.venue">${['Home', 'Away', 'Neutral'].map(v => `<option${rep.match.venue === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="g2">${inp('match.date', 'Date', '', 'date')}${inp('match.kickoff', 'Kick-off', '20:00')}</div>
    ${inp('match.preparedBy', 'Prepared by', 'Name, independent analyst · email')}
    ${area('match.basedOn', 'Based on', 'Eupen vs Lommel (13 Dec, full match), highlights of 3 matches, FotMob data for the last 5 league games', 2)}
  </details>

  <details open><summary>Summary in three lines</summary>
    <p class="hint">Write this last: the one sentence a coach would remember from each part.</p>
    ${area('summary.inPos', 'In possession', 'They build short through the left centre-back and the 6; long ball to the 9 when pressed.', 2)}
    ${area('summary.outPos', 'Out of possession', '4-4-2 mid block, press triggered by passes to the full-back.', 2)}
    ${area('summary.chance', 'Biggest opportunity for your team', 'Space behind the right-back after their attacks break down.', 2)}
  </details>

  <details open><summary>Shape and form</summary>
    <datalist id="presets">${PRESETS.map(p => `<option value="${p}">`).join('')}</datalist>
    ${SHAPES.map(([k, label, ph]) => `<div class="shape"><div class="g3">
      <label><span>${label}</span><input name="shapes.${k}.formation" value="${esc(rep.shapes[k].formation)}" list="presets" placeholder="${esc(ph)}"></label>
      ${k === 'outPos' ? `<label><span>Block</span><select name="shapes.outPos.block">${Object.entries(BLOCKS).map(([v, l]) => `<option value="${v}"${rep.shapes.outPos.block === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : '<span></span>'}
      <button type="button" class="ghost small" data-reset="${k}" title="Undo dragging and swapping on this pitch">Reset pitch</button></div>
      ${inp(`shapes.${k}.note`, 'Note under the pitch', k === 'inPos' ? 'LB steps into midfield, wingers stay wide' : k === 'outPos' ? '9 and 10 press, wingers drop next to the 6s' : 'Usual line-up')}
    </div>`).join('')}
    <div class="g2"><label><span>Kit colour</span><input type="color" name="kit" value="${esc(rep.kit)}"></label>
      <label><span>On the dots</span><select name="labels">${[['both', 'Number and name'], ['num', 'Number only'], ['name', 'Name only']].map(([v, l]) => `<option value="${v}"${rep.labels === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <p class="hint">Players, by their spot in the base shape. The other two pitches place them automatically; drag a dot to move it, tap two dots to swap them.</p>
    <div class="squad" id="squad">${squadRows()}</div>
    <h4>Last 5 league games</h4>
    <div class="g2">${inp('form.results', 'Results', 'W-D-L-W-L')}${inp('form.goals', 'Goals for / against', '7 / 5')}</div>
    <div class="g3">${inp('form.xg', 'xG for / against per game', '1.4 / 1.1')}${inp('form.possession', 'Possession', '54%')}${inp('form.setPieces', 'Goals from set pieces', '3 of 7')}</div>
    ${inp('form.note', 'Note', 'Source: FotMob')}
    ${area('xi', 'Likely XI and absences', 'Names; suspended or injured players and where you read it.', 2)}
  </details>

  <details open><summary>In possession</summary>
    <p class="hint">Two or three points per phase: what they do, how often, one example with the minute. ${ONE}</p>
    ${area('phases.buildUp', 'Build-up (goal kicks and from the back)', '6 of 8 goal kicks short to the LCB; when pressed, long to the 9 (12\', 34\')\nStart mostly down the left')}
    ${area('phases.progression', 'Progression (middle third)', 'Past the first line through the 6 or the LB stepping inside\nThe 10 receives most between the lines')}
    ${area('phases.creation', 'Chance creation (final third)', 'Early crosses from the right, 3 players attack the box\nCut-backs when the winger beats his man')}
  </details>

  <details open><summary>Out of possession and transitions</summary>
    ${area('phases.pressing', 'Pressing and block', 'Mid block 4-4-2, line around 35 m from goal\nPress trigger: pass to the full-back')}
    ${area('phases.afterLoss', 'After losing the ball', 'Counter-press for 5 seconds, then drop\nGap behind the RB when he has pushed on', 2)}
    ${area('phases.afterWin', 'After winning the ball', 'Fast and vertical, the 9 is the outlet', 2)}
    <h4>Set pieces</h4>
    <div class="spg"><span></span><b>Attacking</b><b>Defending</b>
      <b>Corners</b><input name="setPieces.cornersA" value="${esc(rep.setPieces.cornersA)}" placeholder="In-swing, near post, #4 heads"><input name="setPieces.cornersD" value="${esc(rep.setPieces.cornersD)}" placeholder="Zonal, 2 stay up">
      <b>Free kicks</b><input name="setPieces.freeKicksA" value="${esc(rep.setPieces.freeKicksA)}" placeholder="#10 shoots, left foot"><input name="setPieces.freeKicksD" value="${esc(rep.setPieces.freeKicksD)}" placeholder="High line">
      <b>Throw-ins</b><input name="setPieces.throwInsA" value="${esc(rep.setPieces.throwInsA)}" placeholder="Long throws from #3"><input name="setPieces.throwInsD" value="${esc(rep.setPieces.throwInsD)}" placeholder="">
    </div>
  </details>

  <details open><summary>Strengths and weaknesses</summary>
    <div class="g2">${area('strengths', 'Strengths', 'Quick counters down the right\nStrong in the air at set pieces', 4)}${area('weaknesses', 'Weaknesses', 'RB pushes high, CB slow to cover\nFar post free at corners', 4)}</div>
  </details>

  <details open><summary>Key threats</summary>
    <p class="hint">Two or three players only. What they do and how to stop it.</p>
    ${rep.threats.map((_, i) => `<div class="row4">${inp(`threats.${i}.player`, 'Player', i ? '#10 Name' : '#9 Name')}${inp(`threats.${i}.pos`, 'Position, foot', i ? 'AM, left' : 'ST, right')}${inp(`threats.${i}.danger`, 'What makes them dangerous', i ? 'Receives between the lines, turns on first touch' : '4 goals in last 5, attacks near post')}${inp(`threats.${i}.limit`, 'How to limit it', i ? '6 stays close, force him onto right foot' : 'CB tight on near post')}</div>`).join('')}
  </details>

  <details open><summary id="hurt-title">How your team can hurt them</summary>
    <p class="hint">The most valuable part. 3–5 points: weakness, evidence, what to do. Phrase them as options for the staff, not orders.</p>
    ${rep.hurt.map((_, i) => `<div class="row3"><b class="num">${i + 1}</b>${inp(`hurt.${i}.weakness`, 'Weakness seen', ['RB pushes high, CB slow to cover', 'Build-up breaks when the 6 is marked', 'Zonal corners leave the far post free', 'optional', 'optional'][i])}${inp(`hurt.${i}.evidence`, 'Evidence', ['3 chances conceded there in 2 games (23\', 67\')', '5 turnovers in own half when the 6 was screened', 'Goal conceded vs Lommel (81\')', '', ''][i])}${inp(`hurt.${i}.idea`, 'Suggestion', ['Quick switch to our LW after winning the ball', '9 screens their 6, press the LCB on his right foot', 'Far-post run on our corners', '', ''][i])}</div>`).join('')}
  </details>

  <details open><summary>Clips</summary>
    <div class="g2">${inp('clips.link', 'Link to clips', 'drive.google.com/…')}${inp('clips.note', 'Text before the link', '5 clips, one per point above:')}</div>
  </details>
  <p class="hint foot">Saved automatically in this browser. Use <b>Save file</b> to keep a copy or move it to another device.</p>`;
  hurtTitle();
}
function hurtTitle() { const e = $('#hurt-title'); if (e) e.textContent = `How ${usName()} can hurt them` }

let t;
$('#form').addEventListener('input', e => {
  const el = e.target; if (!el.name) return;
  set(rep, el.name, el.value);
  const shapeKey = el.name.match(/^shapes\.(\w+)\.(formation|block)$/)?.[1];
  if (shapeKey) {
    rep.shapes[shapeKey].pos = null; rep.shapes[shapeKey].order = null;
    if (shapeKey === 'base') { rep.shapes.inPos.order = null; rep.shapes.outPos.order = null; $('#squad').innerHTML = squadRows() }
  }
  if (el.name === 'match.us') hurtTitle();
  save();
  if (el.name === 'match.opponent' || el.name === 'match.date') fillPicker();
  clearTimeout(t); t = setTimeout(render, el.type === 'color' || el.tagName === 'SELECT' ? 0 : 120);
});
$('#form').addEventListener('click', e => {
  const k = e.target.dataset?.reset; if (!k) return;
  rep.shapes[k].pos = null; rep.shapes[k].order = null;
  if (k === 'base') { rep.shapes.inPos.order = null; rep.shapes.outPos.order = null; $('#squad').innerHTML = squadRows() }
  save(); render();
});

// ---------- drag and swap players on the preview ----------
let drag = null, sel = null;
const svgPt = (svg, e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()) };
$('#report').addEventListener('pointerdown', e => {
  const g = e.target.closest('g.pl'); if (!g) return;
  const svg = g.ownerSVGElement, k = svg.dataset.shape, slot = +g.dataset.slot;
  const pt = svgPt(svg, e), [x, y] = positions(k)[slot];
  drag = { g, svg, k, slot, dx: x - pt.x, dy: y - pt.y, sx: e.clientX, sy: e.clientY, moved: false, x, y };
  g.setPointerCapture(e.pointerId); e.preventDefault();
});
$('#report').addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
  drag.moved = true;
  const pt = svgPt(drag.svg, e);
  drag.x = Math.max(0, Math.min(68, pt.x + drag.dx)); drag.y = Math.max(0, Math.min(105, pt.y + drag.dy));
  drag.g.setAttribute('transform', `translate(${drag.x.toFixed(2)} ${drag.y.toFixed(2)})`);
});
const endDrag = () => {
  if (!drag) return;
  const { k, slot } = drag, sh = rep.shapes[k];
  if (drag.moved) {
    sh.pos = clone(positions(k)); sh.order = clone(order(k));
    if (k === 'base') { rep.shapes.inPos.order = clone(order('inPos')); rep.shapes.outPos.order = clone(order('outPos')) }
    sh.pos[slot] = [+drag.x.toFixed(2), +drag.y.toFixed(2)];
    sel = null;
  } else if (sel && sel.k === k && sel.slot !== slot) {
    if (k === 'base') { rep.shapes.inPos.order = clone(order('inPos')); rep.shapes.outPos.order = clone(order('outPos')) }
    const o = clone(order(k));[o[sel.slot], o[slot]] = [o[slot], o[sel.slot]]; sh.order = o;
    sel = null;
    if (k === 'base') $('#squad').innerHTML = squadRows();
  } else sel = sel && sel.k === k && sel.slot === slot ? null : { k, slot };
  drag = null; save(); render();
};
$('#report').addEventListener('pointerup', endDrag);
$('#report').addEventListener('pointercancel', () => { drag = null; render() });
addEventListener('keydown', e => { if (e.key === 'Escape' && sel) { sel = null; render() } });

// ---------- toolbar ----------
$('#pick').addEventListener('change', e => { sel = null; open(e.target.value) });
$('#new').addEventListener('click', () => { const r = blank(); r.match.us = rep.match.us; r.match.preparedBy = rep.match.preparedBy; db.list[r.id] = r; sel = null; open(r.id) });
$('#dup').addEventListener('click', () => { const r = clone(rep); r.id = uid(); r.match.opponent = (r.match.opponent || 'Untitled') + ' (copy)'; db.list[r.id] = r; open(r.id) });
$('#del').addEventListener('click', () => {
  if (!confirm(`Delete “${repTitle(rep)}” from this browser?`)) return;
  delete db.list[rep.id];
  const next = Object.values(db.list).sort((a, b) => b.updated - a.updated)[0];
  if (next) open(next.id); else { const r = blank(); db.list[r.id] = r; open(r.id) }
});
const fileBase = () => [usName(), 'vs', oppName(), rep.match.date].filter(Boolean).join('_').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
$('#export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ analysisBuilder: 1, report: rep }, null, 2)], { type: 'application/json' }));
  a.download = fileBase() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#import').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), r = j.report || j;
    if (!r.match || !r.shapes) throw 0;
    r.id = db.list[r.id] ? uid() : r.id || uid();
    db.list[r.id] = upgrade(r); open(r.id);
  } catch { alert('This file is not an Analysis Builder report.') }
  e.target.value = '';
});
$('#pdf').addEventListener('click', () => {
  sel = null; render();
  const old = document.title; document.title = fileBase();
  setTimeout(() => { print(); document.title = old }, 50);
});
addEventListener('resize', () => requestAnimationFrame(fit));

// ---------- start ----------
if (!db.current || !db.list[db.current]) { const r = blank(); db.list[r.id] = r; db.current = r.id }
open(db.current);
}
