// Analysis Builder: tactics boards with notes, exported as a PDF.
// Everything runs in the browser; analyses are kept in localStorage.
{
const KEY = 'ab-v2', OLD_KEY = 'ab-reports-v1';
const TYPES = {
  opposition: { label: 'Opposition', icon: 'crosshair', blurb: 'One team on three pitches: starting shape, in possession, out of possession.' },
  match: { label: 'Match', icon: 'swords', blurb: 'One pitch with both teams.' },
  team: { label: 'Team', icon: 'shield', blurb: 'One pitch, one team.' }
};
const FORMATIONS = ['4-4-2', '4-3-3', '4-2-3-1', '4-1-4-1', '4-4-1-1', '4-3-1-2', '4-1-2-1-2', '3-5-2', '3-4-3', '3-4-2-1', '5-3-2', '5-4-1', '3-2-5', '2-3-5', '3-2-4-1'];
const ARROWS = { pass: 'Pass', run: 'Run', dribble: 'Dribble' };
const W = 68, H = 105;

const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const r2 = n => Math.round(n * 100) / 100;
const app = $('#app'), modal = $('#modal');

// ---------- data ----------
const DEFAULT_SETTINGS = { name: '', handle: 'renuki', colorA: '#d63a3a', colorB: '#f2f2f2', labels: 'both', stripes: true, style: 'grass' };
let db;
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)) } catch {}
  if (!d) { d = { settings: { ...DEFAULT_SETTINGS }, analyses: {} }; db = d; migrate(d); db = null; if (Object.keys(d.analyses).length) try { localStorage.setItem(KEY, JSON.stringify(d)) } catch {} }
  d.settings = { ...DEFAULT_SETTINGS, ...d.settings };
  return d;
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { toast('Could not save: browser storage is full or blocked') } }
const S = () => db.settings;

function newAnalysis(type) {
  const s = S();
  const a = {
    id: uid(), type, title: '', subtitle: '', created: Date.now(), updated: Date.now(),
    teams: { a: { name: type === 'match' ? 'Home' : '', color: s.colorA }, b: { name: 'Away', color: s.colorB } },
    boards: [], sections: [{ id: uid(), title: 'Notes', text: '' }, { id: uid(), title: 'Key findings', text: '' }]
  };
  const names = type === 'opposition' ? ['Starting shape', 'In possession', 'Out of possession'] : type === 'match' ? ['Line-ups'] : ['Shape'];
  a.boards = names.map(name => ({ id: uid(), name, caption: '', items: [] }));
  return a;
}

// The first version kept one opposition report per entry: turn each into an Opposition analysis.
function migrate(d) {
  let old = null;
  try { old = JSON.parse(localStorage.getItem(OLD_KEY)) } catch {}
  if (!old || !old.list) return;
  for (const r of Object.values(old.list)) {
    try {
      const a = newAnalysis('opposition');
      a.updated = r.updated || Date.now();
      a.title = r.match?.opponent ? `Opposition report: ${r.match.opponent}` : '';
      a.subtitle = [r.match?.us && r.match?.opponent ? `${r.match.us} vs ${r.match.opponent}` : '', r.match?.competition, r.match?.date].filter(Boolean).join(' · ');
      a.teams.a = { name: r.match?.opponent || '', color: r.kit || S().colorA };
      a.boards = [['base', 'Starting shape'], ['inPos', 'In possession'], ['outPos', 'Out of possession']].map(([k, name]) => {
        const sh = r.shapes?.[k] || {};
        const pos = sh.pos && sh.pos.length === 11 ? sh.pos : formationPositions(sh.formation || '', 'a', false, k === 'outPos' ? sh.block : k);
        const ord = sh.order && sh.order.length === 11 ? sh.order : [...Array(11).keys()];
        const hasAny = (r.squad || []).some(p => p.num || p.name) || sh.pos;
        return {
          id: uid(), name, caption: [sh.formation, sh.note].filter(Boolean).join(' · '),
          items: hasAny || sh.formation ? pos.map(([x, y], i) => ({ id: uid(), kind: 'player', team: 'a', x, y, num: r.squad?.[ord[i]]?.num || '', name: r.squad?.[ord[i]]?.name || '' })) : []
        };
      });
      const sec = [];
      const add = (title, text) => { if (String(text || '').trim()) sec.push({ id: uid(), title, text: String(text).trim() }) };
      add('Summary', [r.summary?.inPos && `- In possession: ${r.summary.inPos}`, r.summary?.outPos && `- Out of possession: ${r.summary.outPos}`, r.summary?.chance && `- Biggest opportunity: ${r.summary.chance}`].filter(Boolean).join('\n'));
      add('Build-up', r.phases?.buildUp); add('Progression', r.phases?.progression); add('Chance creation', r.phases?.creation);
      add('Pressing and block', r.phases?.pressing); add('After losing the ball', r.phases?.afterLoss); add('After winning the ball', r.phases?.afterWin);
      add('Strengths', r.strengths); add('Weaknesses', r.weaknesses);
      add('Key threats', (r.threats || []).filter(t => t.player).map(t => `- ${t.player}${t.pos ? ` (${t.pos})` : ''}: ${t.danger}${t.limit ? `. To limit: ${t.limit}` : ''}`).join('\n'));
      add('Likely XI and absences', r.xi);
      if (sec.length) a.sections = sec;
      d.analyses[a.id] = a;
    } catch {}
  }
}

// ---------- formations ----------
const lineCounts = f => String(f || '').split(/[^0-9]+/).map(Number).filter(n => n > 0);
function xs(n) {
  if (n === 1) return [34];
  const m = n >= 5 ? 6 : n === 4 ? 9 : n === 3 ? 15 : 22;
  return Array.from({ length: n }, (_, j) => m + (W - 2 * m) * j / (n - 1));
}
// Positions for team A attacking up. `half` squeezes the team into its own half; `mode` sets line height.
function formationPositions(f, team, half, mode) {
  const L = lineCounts(f);
  let [a, b] = mode === 'inPos' ? [66, 20] : mode === 'high' ? [54, 26] : mode === 'low' ? [84, 60] : mode === 'mid' || mode === 'outPos' ? [70, 42] : [80, 30];
  let gk = 98;
  if (half) { a = 88; b = 58; gk = 100 }
  const ps = [[34, gk]];
  L.forEach((n, i) => { const y = L.length === 1 ? (a + b) / 2 : a + (b - a) * i / (L.length - 1); xs(n).forEach(x => ps.push([x, y])) });
  while (ps.length < 11) ps.push([6 + (ps.length - 1) * 5.5, 104]);
  return ps.slice(0, 11).map(([x, y]) => team === 'b' ? [r2(W - x), r2(H - y)] : [r2(x), r2(y)]);
}

// ---------- pitch drawing ----------
// Visual styles: pitch colours and how the players are drawn.
const STYLES = {
  grass: { label: 'Grass', bg: '#2d7a4b', stripe: '#32844f', line: '#ffffff', lineOp: .8, token: 'disc', name: '#ffffff', halo: '#0b2a17', arrow: '#ffffff' },
  night: { label: 'Night', bg: '#0e1a14', stripe: '#112019', line: '#7fe0a8', lineOp: .45, token: 'ring', name: '#e8f5ee', halo: '#050b08', arrow: '#f2c94c' },
  chalk: { label: 'Chalk', bg: '#ecefe9', stripe: '#e4e8e0', line: '#1d2420', lineOp: .55, token: 'flat', name: '#1d2420', halo: '#ecefe9', arrow: '#1d2420' }
};
const ST = () => STYLES[S().style] || STYLES.grass;
function inkOn(hex) {
  const h = String(hex || '#888').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#111' : '#fff';
}
function pitchLines() {
  const st = ST(), c = st.line, o = st.lineOp;
  const L = `stroke="${c}" stroke-opacity="${o}" stroke-width=".32" fill="none"`, D = `fill="${c}" fill-opacity="${o}"`;
  return `<rect x="0" y="0" width="68" height="105" ${L}/><line x1="0" y1="52.5" x2="68" y2="52.5" ${L}/><circle cx="34" cy="52.5" r="9.15" ${L}/><circle cx="34" cy="52.5" r=".45" ${D}/>
    <rect x="13.84" y="0" width="40.32" height="16.5" ${L}/><rect x="24.84" y="0" width="18.32" height="5.5" ${L}/><path d="M26.7 16.5 A9.15 9.15 0 0 0 41.3 16.5" ${L}/><circle cx="34" cy="11" r=".4" ${D}/>
    <rect x="13.84" y="88.5" width="40.32" height="16.5" ${L}/><rect x="24.84" y="99.5" width="18.32" height="5.5" ${L}/><path d="M26.7 88.5 A9.15 9.15 0 0 1 41.3 88.5" ${L}/><circle cx="34" cy="94" r=".4" ${D}/>
    <rect x="30.34" y="-1.6" width="7.32" height="1.6" ${L}/><rect x="30.34" y="105" width="7.32" height="1.6" ${L}/>`;
}
function grass() {
  const st = ST();
  let s = `<rect x="-5" y="-5" width="78" height="115" fill="${st.bg}"/>`;
  if (S().stripes) for (let i = 0; i < 10; i += 2) s += `<rect x="0" y="${i * 10.5}" width="68" height="10.5" fill="${st.stripe}"/>`;
  return s;
}
function wavy(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), n = Math.max(2, Math.round(len / 2.2));
  const ux = dx / len, uy = dy / len, px = -uy, py = ux;
  let d = `M${r2(x1)} ${r2(y1)}`;
  const end = len - 2.2;
  for (let i = 1; i <= n; i++) {
    const t = end * i / n, a = (i % 2 ? 1 : -1) * .9;
    const cx = x1 + ux * (t - end / n / 2) + px * a, cy = y1 + uy * (t - end / n / 2) + py * a;
    d += ` Q${r2(cx)} ${r2(cy)} ${r2(x1 + ux * t)} ${r2(y1 + uy * t)}`;
  }
  return d + ` L${r2(x2)} ${r2(y2)}`;
}
function token(c, st) {
  if (st.token === 'ring') return `<circle r="3.3" fill="#000" fill-opacity=".35" cy=".4"/><circle r="3" fill="#0b1510" stroke="${esc(c)}" stroke-width=".75"/>`;
  if (st.token === 'flat') return `<circle r="3.2" fill="#000" fill-opacity=".14" cy=".55"/><circle r="3.2" fill="${esc(c)}"/>`;
  return `<circle r="3.4" fill="#000" fill-opacity=".28" cy=".5"/><circle r="3.2" fill="${esc(c)}" stroke="#fff" stroke-width=".5"/>`;
}
function itemSvg(it, a, opt) {
  const sel = opt.sel === it.id ? ' sel' : '', st = ST(), up = opt.rot ? ' rotate(-90)' : '';
  if (it.kind === 'player') {
    const c = a.teams[it.team]?.color || '#888', lab = S().labels;
    const num = lab !== 'name' ? it.num : '', name = lab !== 'num' && !opt.mini ? String(it.name || '').trim().split(/\s+/).pop() : '';
    const numFill = st.token === 'ring' ? (inkOn(c) === '#111' ? c : '#fff') : inkOn(c);
    return `<g class="it pl${sel}" data-id="${it.id}" transform="translate(${it.x} ${it.y})${up}">${token(c, st)}
      ${num && !opt.mini ? `<text y="1.05" text-anchor="middle" font-size="${String(num).length > 2 ? 2.2 : 2.9}" font-weight="700" fill="${numFill}">${esc(num)}</text>` : ''}
      ${name ? `<text y="6.8" text-anchor="middle" font-size="2.5" font-weight="600" fill="${st.name}" stroke="${st.halo}" stroke-width=".6" stroke-opacity=".75" paint-order="stroke">${esc(name)}</text>` : ''}
      ${opt.edit ? '<circle class="hit" r="4.6" fill="transparent"/>' : ''}</g>`;
  }
  if (it.kind === 'ball') return `<g class="it ball${sel}" data-id="${it.id}" transform="translate(${it.x} ${it.y})"><circle r="1.4" fill="#fff" stroke="#111" stroke-width=".35"/><circle r=".55" fill="#111"/>${opt.edit ? '<circle class="hit" r="3" fill="transparent"/>' : ''}</g>`;
  if (it.kind === 'text') return `<g class="it tx${sel}" data-id="${it.id}" transform="translate(${it.x} ${it.y})${up}"><text text-anchor="middle" font-size="${it.size || 3}" font-weight="700" fill="${st.name}" stroke="${st.halo}" stroke-width=".7" stroke-opacity=".8" paint-order="stroke">${esc(it.text)}</text>${opt.edit ? `<rect class="hit" x="${-Math.max(4, String(it.text).length * 0.9)}" y="-3.2" width="${Math.max(8, String(it.text).length * 1.8)}" height="4.4" fill="transparent"/>` : ''}</g>`;
  if (it.kind === 'arrow') {
    const { x1, y1, x2, y2 } = it, col = it.color || st.arrow;
    const path = it.style === 'dribble' ? wavy(x1, y1, x2, y2) : `M${x1} ${y1} L${x2} ${y2}`;
    const dash = it.style === 'run' ? ' stroke-dasharray="1.4 1"' : '';
    const ang = Math.atan2(y2 - y1, x2 - x1), hx = x2 - Math.cos(ang) * 2.2, hy = y2 - Math.sin(ang) * 2.2;
    const head = `M${r2(x2)} ${r2(y2)} L${r2(hx + Math.sin(ang) * 1.1)} ${r2(hy - Math.cos(ang) * 1.1)} L${r2(hx - Math.sin(ang) * 1.1)} ${r2(hy + Math.cos(ang) * 1.1)}Z`;
    return `<g class="it ar${sel}" data-id="${it.id}"><path d="${path}" stroke="${esc(col)}" stroke-width=".55" fill="none" stroke-linecap="round"${dash}/><path d="${head}" fill="${esc(col)}"/>
      ${opt.edit ? `<path class="hit" d="M${x1} ${y1} L${x2} ${y2}" stroke="transparent" stroke-width="3" fill="none"/>` : ''}
      ${opt.edit && sel ? `<circle class="hd" data-end="1" cx="${x1}" cy="${y1}" r="1.3"/><circle class="hd" data-end="2" cx="${x2}" cy="${y2}" r="1.3"/>` : ''}</g>`;
  }
  return '';
}
// landscape: the pitch is turned so that team 1 attacks to the right; labels stay upright.
function pitchSvg(a, board, opt = {}) {
  const order = { arrow: 0, text: 3, ball: 2, player: 1 };
  const items = [...(board?.items || [])].sort((p, q) => order[p.kind] - order[q.kind]);
  const st = ST(), rot = !!opt.landscape;
  const inner = grass() + pitchLines() + items.map(it => itemSvg(it, a, { ...opt, rot })).join('');
  const box = rot ? '-4 -4 113 76' : '-4 -4 76 113';
  return `<svg class="pitch" viewBox="${box}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, system-ui, sans-serif"><rect x="-4" y="-4" width="${rot ? 113 : 76}" height="${rot ? 76 : 113}" fill="${st.bg}"/><g id="${opt.edit ? 'world' : ''}" transform="${rot ? `matrix(0 1 -1 0 ${H} 0)` : ''}">${inner}</g></svg>`;
}

// ---------- 3D pitch (editor and pictures) ----------
// The pitch is drawn in perspective: the far half narrows and shortens, players stand as chips.
const PK = .34, PHS = 1.12, PV = .8, PB = H * (1 + PK) / PK, PA = H - PB;
const depth = y => 1 + PK * (H - y) / H;
function proj(x, y) { const d = depth(y); return [34 + (x - 34) * PHS / d, PV * (PA + PB / d)] }
function unproj(X, Y) {
  const d = PB / (Y / PV - PA), y = H - (d - 1) * H / PK;
  return { x: 34 + (X - 34) * d / PHS, y };
}
const P = (x, y) => proj(x, y).map(r2).join(' ');
const poly = pts => 'M' + pts.map(([x, y]) => P(x, y)).join(' L');
const ring = (cx, cy, r, a0 = 0, a1 = Math.PI * 2, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)] });
const VB3 = (() => { const [l] = proj(-6, H + 6), [r] = proj(W + 6, H + 6), [, t] = proj(0, -7), [, b] = proj(0, H + 6); return { x: r2(l - 2), y: r2(t - 2), w: r2(r - l + 4), h: r2(b - t + 5) } })();
function pitch3dBase() {
  const st = ST(), c = st.line, o = st.lineOp;
  const L = `stroke="${c}" stroke-opacity="${o}" stroke-width=".34" fill="none" stroke-linejoin="round"`;
  const rect = (x, y, w, h) => `<path d="${poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])}Z" ${L}/>`;
  let s = `<path d="${poly([[-6, -6], [W + 6, -6], [W + 6, H + 6], [-6, H + 6]])}Z" fill="${st.bg}" filter="url(#psh)"/>`;
  if (S().stripes) for (let i = 0; i < 12; i += 2) s += `<path d="${poly([[-6, -6 + i * 9.75], [W + 6, -6 + i * 9.75], [W + 6, -6 + (i + 1) * 9.75], [-6, -6 + (i + 1) * 9.75]])}Z" fill="${st.stripe}"/>`;
  s += rect(0, 0, W, H) + `<path d="${poly([[0, 52.5], [W, 52.5]])}" ${L}/>`;
  s += `<path d="${poly(ring(34, 52.5, 9.15))}" ${L}/>`;
  s += rect(13.84, 0, 40.32, 16.5) + rect(24.84, 0, 18.32, 5.5) + rect(13.84, 88.5, 40.32, 16.5) + rect(24.84, 99.5, 18.32, 5.5);
  s += `<path d="${poly(ring(34, 11, 9.15, .65, Math.PI - .65, 20))}" ${L}/><path d="${poly(ring(34, 94, 9.15, Math.PI + .65, 2 * Math.PI - .65, 20))}" ${L}/>`;
  for (const [x, y] of [[34, 52.5], [34, 11], [34, 94]]) { const [X, Y] = proj(x, y); s += `<ellipse cx="${r2(X)}" cy="${r2(Y)}" rx=".5" ry=".35" fill="${c}" fill-opacity="${o}"/>` }
  // goals: posts and crossbar standing up from the goal line
  for (const gy of [0, H]) {
    const [x1, y1] = proj(30.34, gy), [x2] = proj(37.66, gy), hgt = 2.6 / depth(gy) * PHS;
    const [bx1, by1] = proj(30.34, gy === 0 ? -2 : H + 2), [bx2] = proj(37.66, gy === 0 ? -2 : H + 2);
    s += `<path d="M${r2(x1)} ${r2(y1)} L${r2(bx1)} ${r2(by1 - hgt * .8)} L${r2(bx2)} ${r2(by1 - hgt * .8)} L${r2(x2)} ${r2(y1)}" fill="#fff" fill-opacity=".08" stroke="#fff" stroke-opacity=".25" stroke-width=".2"/>`;
    s += `<path d="M${r2(x1)} ${r2(y1)} V${r2(y1 - hgt)} H${r2(x2)} V${r2(y1)}" fill="none" stroke="${st.token === 'flat' ? st.line : '#fff'}" stroke-width=".55" stroke-linecap="round"/>`;
  }
  return s;
}
function shade(hex, f) {
  const h = String(hex || '#888').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  const ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
  return '#' + ch.map(v => v.toString(16).padStart(2, '0')).join('');
}
function chip(c, st, k) {
  const rx = 3.1 * k, ry = 2.1 * k, hgt = 1.5 * k;
  const face = st.token === 'ring' ? '#0d1712' : c, side = st.token === 'ring' ? '#060b08' : shade(c, -.35);
  const rim = st.token === 'ring' ? `stroke="${esc(c)}" stroke-width="${r2(.7 * k)}"` : st.token === 'flat' ? '' : `stroke="#fff" stroke-opacity=".85" stroke-width="${r2(.4 * k)}"`;
  return `<ellipse cx="0" cy="${r2(.5 * k)}" rx="${r2(rx * 1.15)}" ry="${r2(ry * 1.1)}" fill="#000" fill-opacity=".3"/>
    <path d="M${r2(-rx)} ${r2(-hgt)} V0 A${r2(rx)} ${r2(ry)} 0 0 0 ${r2(rx)} 0 V${r2(-hgt)}Z" fill="${side}"/>
    <ellipse cx="0" cy="${r2(-hgt)}" rx="${r2(rx)}" ry="${r2(ry)}" fill="${face}" ${rim}/>
    <ellipse cx="${r2(-rx * .3)}" cy="${r2(-hgt - ry * .35)}" rx="${r2(rx * .45)}" ry="${r2(ry * .28)}" fill="#fff" fill-opacity="${st.token === 'ring' ? .06 : .18}"/>`;
}
function item3d(it, a, opt) {
  const sel = opt.sel === it.id ? ' sel' : '', st = ST();
  if (it.kind === 'player' || it.kind === 'ball' || it.kind === 'text') {
    const [X, Y] = proj(it.x, it.y), k = r2(PHS / depth(it.y));
    if (it.kind === 'player') {
      const c = a.teams[it.team]?.color || '#888', lab = S().labels;
      const num = lab !== 'name' ? it.num : '', name = lab !== 'num' ? String(it.name || '').trim().split(/\s+/).pop() : '';
      const numFill = st.token === 'ring' ? (inkOn(c) === '#111' ? c : '#fff') : inkOn(c);
      const hgt = 1.5 * k;
      return `<g class="it pl${sel}" data-id="${it.id}" transform="translate(${r2(X)} ${r2(Y)})">${sel ? `<ellipse class="selring" cy="${r2(.4 * k)}" rx="${r2(4.4 * k)}" ry="${r2(3 * k)}"/>` : ''}${chip(c, st, k)}
        ${num ? `<text y="${r2(-hgt + .95 * k)}" text-anchor="middle" font-size="${r2((String(num).length > 2 ? 2.1 : 2.7) * k)}" font-weight="800" fill="${numFill}" transform="scale(1 .8)" transform-origin="0 ${r2(-hgt)}">${esc(num)}</text>` : ''}
        ${name ? `<text y="${r2(4.6 * k)}" text-anchor="middle" font-size="${r2(2.4 * k)}" font-weight="700" fill="${st.name}" stroke="${st.halo}" stroke-width="${r2(.6 * k)}" stroke-opacity=".8" paint-order="stroke">${esc(name)}</text>` : ''}
        ${opt.edit ? `<ellipse class="hit" cy="${r2(-.6 * k)}" rx="${r2(4.4 * k)}" ry="${r2(3.6 * k)}" fill="transparent"/>` : ''}</g>`;
    }
    if (it.kind === 'ball') return `<g class="it ball${sel}" data-id="${it.id}" transform="translate(${r2(X)} ${r2(Y)})"><ellipse cy=".3" rx="${r2(1.5 * k)}" ry="${r2(.8 * k)}" fill="#000" fill-opacity=".35"/><circle cy="${r2(-1.1 * k)}" r="${r2(1.25 * k)}" fill="#fff" stroke="#111" stroke-width=".3"/><circle cy="${r2(-1.1 * k)}" r="${r2(.45 * k)}" fill="#111"/>${opt.edit ? `<circle class="hit" cy="-1" r="3" fill="transparent"/>` : ''}</g>`;
    return `<g class="it tx${sel}" data-id="${it.id}" transform="translate(${r2(X)} ${r2(Y)})"><text text-anchor="middle" font-size="${r2((it.size || 3) * k)}" font-weight="800" fill="${st.name}" stroke="${st.halo}" stroke-width=".7" stroke-opacity=".8" paint-order="stroke">${esc(it.text)}</text>${opt.edit ? `<rect class="hit" x="${-Math.max(4, String(it.text).length * 0.9)}" y="-3.2" width="${Math.max(8, String(it.text).length * 1.8)}" height="4.4" fill="transparent"/>` : ''}</g>`;
  }
  if (it.kind === 'arrow') {
    const { x1, y1, x2, y2 } = it, col = it.color || st.arrow;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const pts = [];
    if (it.style === 'dribble') { const n = Math.max(6, Math.round(len * 1.6)), stop = len - 2.4; for (let i = 0; i <= n; i++) { const t = stop * i / n, w = Math.sin(i / n * stop / 1.1 * Math.PI) * .8; pts.push([x1 + ux * t - uy * w, y1 + uy * t + ux * w]) } pts.push([x2, y2]) }
    else pts.push([x1, y1], [x2, y2]);
    const [X2, Y2] = proj(x2, y2), [Xb, Yb] = proj(x2 - ux * 2.4, y2 - uy * 2.4);
    const ang = Math.atan2(Y2 - Yb, X2 - Xb), hl = Math.hypot(X2 - Xb, Y2 - Yb), hw = 1.15 * PHS / depth(y2);
    const hx = X2 - Math.cos(ang) * hl, hy = Y2 - Math.sin(ang) * hl;
    const head = `M${r2(X2)} ${r2(Y2)} L${r2(hx + Math.sin(ang) * hw)} ${r2(hy - Math.cos(ang) * hw)} L${r2(hx - Math.sin(ang) * hw)} ${r2(hy + Math.cos(ang) * hw)}Z`;
    const dash = it.style === 'run' ? ' stroke-dasharray="1.5 1.1"' : '';
    const [A1x, A1y] = proj(x1, y1);
    return `<g class="it ar${sel}" data-id="${it.id}"><path d="${poly(pts)}" stroke="#000" stroke-opacity=".25" stroke-width=".9" fill="none" stroke-linecap="round" transform="translate(0 .35)"${dash}/><path d="${poly(pts)}" stroke="${esc(col)}" stroke-width=".6" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash}/><path d="${head}" fill="${esc(col)}"/>
      ${opt.edit ? `<path class="hit" d="M${r2(A1x)} ${r2(A1y)} L${r2(X2)} ${r2(Y2)}" stroke="transparent" stroke-width="3" fill="none"/>` : ''}
      ${opt.edit && sel ? `<circle class="hd" data-end="1" cx="${r2(A1x)}" cy="${r2(A1y)}" r="1.3"/><circle class="hd" data-end="2" cx="${r2(X2)}" cy="${r2(Y2)}" r="1.3"/>` : ''}</g>`;
  }
  return '';
}
function pitch3d(a, board, opt = {}) {
  const order = { arrow: 0, text: 3, ball: 2, player: 1 };
  // far players first, so nearer chips overlap them
  const items = [...(board?.items || [])].sort((p, q) => order[p.kind] - order[q.kind] || (p.y ?? 0) - (q.y ?? 0));
  return `<svg class="pitch p3d" viewBox="${VB3.x} ${VB3.y} ${VB3.w} ${VB3.h}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, system-ui, sans-serif">
    <defs><filter id="psh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#000" flood-opacity=".55"/></filter></defs>
    ${pitch3dBase()}${items.map(it => item3d(it, a, opt)).join('')}</svg>`;
}

// ---------- router ----------
let cur = null; // analysis open in the editor
const ed = { board: 0, tool: 'select', arrow: 'pass', team: 'a', sel: null, notes: false, undo: [], redo: [] };
addEventListener('hashchange', route);
function route() {
  closeModal();
  const m = location.hash.match(/^#\/a\/([\w-]+)/);
  if (m && db.analyses[m[1]]) {
    if (!cur || cur.id !== m[1]) Object.assign(ed, { board: 0, tool: 'select', sel: null, undo: [], redo: [] });
    cur = db.analyses[m[1]]; editor();
  } else { cur = null; home() }
}

// ---------- home ----------
let filter = 'all', query = '';
function home() {
  document.title = 'Analysis Builder';
  document.body.className = 'is-home';
  app.innerHTML = `
  <header class="hbar">
    <a class="logo" href="#/"><span class="mark">${icon('layout-grid', 18)}</span>Analysis Builder</a>
    <div class="hsearch">${icon('search', 16)}<input id="q" type="search" placeholder="Search analyses" value="${esc(query)}"></div>
    <div class="hact">
      <button class="btn primary big" id="new">${icon('plus', 18)}New analysis</button>
      <button class="ibtn" id="settings" title="Settings" aria-label="Settings">${icon('settings', 20)}</button>
    </div>
  </header>
  <main class="home">
    <div class="chips" role="tablist">${[['all', 'All'], ...Object.entries(TYPES).map(([k, t]) => [k, t.label])].map(([k, l]) => `<button class="chip${filter === k ? ' on' : ''}" data-f="${k}">${k !== 'all' ? icon(TYPES[k].icon, 14) : ''}${l}</button>`).join('')}</div>
    <div class="tiles" id="tiles"></div>
  </main>`;
  tiles();
  $('#new').onclick = chooseType;
  $('#settings').onclick = settings;
  $('#q').oninput = e => { query = e.target.value; tiles() };
  app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; home() });
}
const fmtDay = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const titleOf = a => a.title.trim() || `Untitled ${TYPES[a.type].label.toLowerCase()} analysis`;
function tiles() {
  const q = query.trim().toLowerCase();
  const list = Object.values(db.analyses).filter(a => (filter === 'all' || a.type === filter) && (!q || (a.title + ' ' + a.subtitle + ' ' + a.teams.a.name + ' ' + a.teams.b.name).toLowerCase().includes(q))).sort((p, q) => q.updated - p.updated);
  const el = $('#tiles');
  if (!list.length) {
    el.innerHTML = `<div class="empty">${Object.keys(db.analyses).length ? '<p>Nothing matches.</p>' : `<div class="emptyart">${pitchSvg({ teams: { a: { color: S().colorA } } }, { items: [] }, { landscape: true })}</div><h2>No analyses yet</h2><p>Start with an empty pitch, place the players and write your notes.</p><button class="btn primary big" id="new2">${icon('plus', 18)}New analysis</button>`}</div>`;
    const b = $('#new2'); if (b) b.onclick = chooseType;
    return;
  }
  el.innerHTML = list.map(a => `<article class="tile" data-id="${a.id}" tabindex="0">
    <div class="thumb" style="background:${ST().bg}">${pitch3d(a, a.boards.find(b => b.items.length) || a.boards[0], {})}<span class="tcount">${icon('layers', 13)}${a.boards.length}</span></div>
    <div class="tbody">
      <span class="badge t-${a.type}">${icon(TYPES[a.type].icon, 13)}${TYPES[a.type].label}</span>
      <h3>${esc(titleOf(a))}</h3>
      <p>${esc(a.subtitle || [a.teams.a.name, a.type === 'match' ? a.teams.b.name : ''].filter(Boolean).join(' vs '))}</p>
      <div class="tfoot"><span>Edited ${fmtDay(a.updated)}</span>
        <span class="tact"><button class="ibtn sm" data-dup="${a.id}" title="Duplicate" aria-label="Duplicate">${icon('copy', 16)}</button><button class="ibtn sm" data-del="${a.id}" title="Delete" aria-label="Delete">${icon('trash-2', 16)}</button></span></div>
    </div></article>`).join('');
  el.onclick = e => {
    const d = e.target.closest('[data-dup]'), x = e.target.closest('[data-del]'), t = e.target.closest('.tile');
    if (d) { const c = clone(db.analyses[d.dataset.dup]); c.id = uid(); c.title = (c.title || titleOf(c)) + ' (copy)'; c.updated = Date.now(); db.analyses[c.id] = c; persist(); tiles(); return }
    if (x) { const a = db.analyses[x.dataset.del]; confirmBox(`Delete “${titleOf(a)}”?`, 'It is removed from this browser and cannot be brought back.', 'Delete', () => { delete db.analyses[a.id]; persist(); tiles() }); return }
    if (t) location.hash = '#/a/' + t.dataset.id;
  };
  el.onkeydown = e => { const t = e.target.closest('.tile'); if (t && e.key === 'Enter' && e.target === t) location.hash = '#/a/' + t.dataset.id };
}
function chooseType() {
  openModal(`<div class="mhead"><h2>New analysis</h2><button class="ibtn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="types">${Object.entries(TYPES).map(([k, t]) => `<button class="type" data-type="${k}"><span class="tic">${icon(t.icon, 26)}</span><b>${t.label}</b><span>${t.blurb}</span>
      <span class="tprev">${k === 'opposition' ? '<i></i><i></i><i></i>' : '<i></i>'}</span></button>`).join('')}</div>`);
  modal.querySelectorAll('[data-type]').forEach(b => b.onclick = () => {
    const a = newAnalysis(b.dataset.type); db.analyses[a.id] = a; persist(); location.hash = '#/a/' + a.id;
  });
}

// ---------- settings ----------
function settings() {
  const s = S();
  openModal(`<div class="mhead"><h2>Settings</h2><button class="ibtn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="form">
      <div class="g2"><label><span>Your name</span><input name="name" value="${esc(s.name)}" placeholder="Shown as “Prepared by” in the PDF"></label><label><span>Handle on pictures</span><input name="handle" value="${esc(s.handle)}" placeholder="renuki"></label></div>
      <div class="g2"><label><span>Default colour, team 1</span><input type="color" name="colorA" value="${esc(s.colorA)}"></label><label><span>Default colour, team 2</span><input type="color" name="colorB" value="${esc(s.colorB)}"></label></div>
      <div class="g2"><label><span>On the players</span><select name="labels">${[['both', 'Number and name'], ['num', 'Number only'], ['name', 'Name only']].map(([v, l]) => `<option value="${v}"${s.labels === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label><span>Pitch</span><select name="stripes"><option value="1"${s.stripes ? ' selected' : ''}>Striped grass</option><option value=""${s.stripes ? '' : ' selected'}>Plain grass</option></select></label></div>
      <h3>Your data</h3>
      <p class="muted">Analyses are kept in this browser only. Save them to a file to keep a copy or move them to another computer.</p>
      <div class="row"><button class="btn" id="exp">${icon('download', 16)}Save all to file</button><label class="btn">${icon('upload', 16)}Load from file<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
    </div>`);
  modal.querySelector('.form').oninput = e => {
    const el = e.target; if (!el.name) return;
    s[el.name] = el.name === 'stripes' ? !!el.value : el.value; persist();
  };
  $('#exp').onclick = () => download(`analysis-builder-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ analysisBuilder: 2, ...db }, null, 2));
  $('#imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const list = j.analyses ? Object.values(j.analyses) : j.boards ? [j] : null;
      if (!list) throw 0;
      let n = 0;
      for (const a of list) { if (!a.boards) continue; if (db.analyses[a.id]) a.id = uid(); db.analyses[a.id] = a; n++ }
      persist(); toast(`${n} analys${n === 1 ? 'is' : 'es'} loaded`); closeModal(); route();
    } catch { toast('This file is not an Analysis Builder file') }
  };
  modal.dataset.onclose = 'route';
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- modal, toast, confirm ----------
function openModal(html, cls = '') {
  modal.innerHTML = `<div class="mbox ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  modal.hidden = false; delete modal.dataset.onclose;
  modal.onclick = e => { if (e.target === modal || e.target.closest('[data-close]')) closeModal() };
  setTimeout(() => modal.querySelector('input,button:not([data-close])')?.focus(), 0);
}
function closeModal() {
  if (modal.hidden) return;
  modal.hidden = true; modal.innerHTML = '';
  if (modal.dataset.onclose === 'route') { delete modal.dataset.onclose; route() }
}
function confirmBox(title, text, ok, fn) {
  openModal(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="row end"><button class="btn" data-close>Cancel</button><button class="btn danger" id="ok">${esc(ok)}</button></div>`, 'small');
  $('#ok').onclick = () => { closeModal(); fn() };
}
let toastT;
function toast(msg) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t) }
  t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}

// ---------- editor ----------
const board = () => cur.boards[Math.min(ed.board, cur.boards.length - 1)];
function touch() { cur.updated = Date.now(); persist() }
function snapshot() { ed.undo.push(JSON.stringify(cur.boards)); if (ed.undo.length > 80) ed.undo.shift(); ed.redo = [] }
function undo() { if (!ed.undo.length) return; ed.redo.push(JSON.stringify(cur.boards)); cur.boards = JSON.parse(ed.undo.pop()); ed.sel = null; touch(); editor() }
function redo() { if (!ed.redo.length) return; ed.undo.push(JSON.stringify(cur.boards)); cur.boards = JSON.parse(ed.redo.pop()); ed.sel = null; touch(); editor() }

const TOOLS = [
  ['select', 'mouse-pointer-2', 'Select and move (V)'],
  ['playerA', null, 'Add player, team 1 (1)'],
  ['playerB', null, 'Add player, team 2 (2)'],
  ['ball', null, 'Ball (B)'],
  ['arrow', 'move-up-right', 'Arrow (A)'],
  ['text', 'type', 'Text (T)'],
  ['erase', 'eraser', 'Eraser (E)']
];
function editor() {
  document.title = titleOf(cur) + ' · Analysis Builder';
  document.body.className = 'is-editor';
  const a = cur, b = board(), s = S();
  const toolBtn = ([k, ic, tip]) => {
    const inner = ic ? icon(ic, 20) : k === 'ball' ? '<span class="dotball"></span>' : `<span class="dot" style="--c:${esc(a.teams[k === 'playerA' ? 'a' : 'b'].color)}"></span>`;
    return `<button class="tool${ed.tool === k ? ' on' : ''}" data-tool="${k}" title="${tip}" aria-label="${tip}">${inner}</button>`;
  };
  app.innerHTML = `
  <header class="ebar">
    <a class="ibtn" href="#/" title="All analyses" aria-label="All analyses">${icon('arrow-left', 20)}</a>
    <div class="etitle">
      <input id="title" value="${esc(a.title)}" placeholder="Analysis name" aria-label="Analysis name">
      <input id="subtitle" value="${esc(a.subtitle)}" placeholder="Date, competition, anything else" aria-label="Subtitle">
    </div>
    <span class="badge t-${a.type}">${icon(TYPES[a.type].icon, 13)}${TYPES[a.type].label}</span>
    <div class="eact">
      <button class="btn${ed.notes ? ' on' : ''}" id="notesbtn">${icon('notebook-pen', 16)}<span>Notes</span></button>
      <button class="btn" id="png">${icon('image-down', 16)}<span>Image</span></button>
      <button class="btn primary" id="pdf">${icon('file-down', 16)}<span>PDF</span></button>
    </div>
  </header>
  <div class="stage">
    <aside class="dock left">
      <div class="panel">${TOOLS.map(toolBtn).join('')}</div>
      ${ed.tool === 'arrow' ? `<div class="panel sub">${Object.entries(ARROWS).map(([k, l]) => `<button class="tool${ed.arrow === k ? ' on' : ''}" data-arrow="${k}" title="${l}" aria-label="${l}">${arrowIcon(k)}</button>`).join('')}</div>` : ''}
      <div class="panel"><button class="tool" id="undo" title="Undo (Ctrl+Z)" aria-label="Undo"${ed.undo.length ? '' : ' disabled'}>${icon('undo-2', 20)}</button><button class="tool" id="redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo"${ed.redo.length ? '' : ' disabled'}>${icon('redo-2', 20)}</button></div>
    </aside>
    <aside class="dock right">
      <div class="panel">
        <button class="tool" id="teams" title="Teams and colours" aria-label="Teams and colours">${icon('users', 20)}</button>
        <button class="tool" id="formation" title="Place a formation" aria-label="Place a formation">${icon('shirt', 20)}</button>
        <button class="tool" id="look" title="Pitch style" aria-label="Pitch style">${icon('palette', 20)}</button>
        <button class="tool" id="clear" title="Clear this pitch" aria-label="Clear this pitch">${icon('trash-2', 20)}</button>
      </div>
    </aside>
    <div class="field" id="field">
      <div class="frame s-${esc(s.style)}" id="frame">
        <input class="ftitle" id="btitle" value="${esc(b.name)}" placeholder="Title above the pitch, e.g. Brugge shape" aria-label="Title above the pitch">
        <div class="pitchwrap" id="pw">${pitch3d(a, b, { edit: true, sel: ed.sel })}</div>
        <div class="ffoot"><input class="caption" id="caption" value="${esc(b.caption || '')}" placeholder="Caption under the pitch" aria-label="Caption under the pitch">${s.handle ? `<span class="handle">@${esc(s.handle.replace(/^@/, ''))}</span>` : ''}</div>
      </div>
    </div>
    <nav class="strip" aria-label="Pitches in this analysis">
      ${a.boards.map((bd, i) => `<button class="sthumb${i === ed.board ? ' on' : ''}" data-b="${i}" title="${esc(bd.name || 'Pitch ' + (i + 1))}">${pitchSvg(a, bd, { mini: true })}<span>${esc(bd.name || 'Pitch ' + (i + 1))}</span>${a.boards.length > 1 && i === ed.board ? `<i class="bx" data-bdel="${i}" title="Delete this pitch" aria-label="Delete this pitch">${icon('x', 12)}</i>` : ''}</button>`).join('')}
      <button class="sthumb add" id="addboard" title="Add a pitch" aria-label="Add a pitch">${icon('plus', 20)}</button>
    </nav>
    <aside class="notes" id="notes" ${ed.notes ? '' : 'hidden'}>
      <div class="nhead"><b>Notes</b><button class="ibtn sm" id="closenotes" title="Hide notes" aria-label="Hide notes">${icon('panel-right-close', 18)}</button></div>
      <div id="sections">${a.sections.map(sectionHtml).join('')}</div>
      <button class="btn ghost wide" id="addsec">${icon('plus', 16)}Add section</button>
      <p class="muted small">Start a line with “-” to make a bullet point.</p>
    </aside>
  </div>
  <div class="pop" id="pop" hidden></div>`;
  bindEditor();
  fitFrame();
}
// Make the framed pitch as large as the space allows.
function fitFrame() {
  const f = $('#field'), fr = $('#frame'); if (!f || !fr) return;
  const cs = getComputedStyle(f), w = f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const extra = 100, ratio = VB3.w / VB3.h;
  const ph = Math.max(200, Math.min(h - extra, (w - 32) / ratio));
  fr.style.width = Math.round(ph * ratio + 32) + 'px';
  $('#pw').style.height = Math.round(ph) + 'px';
}
addEventListener('resize', () => { if (cur) fitFrame() });
function arrowIcon(k) {
  const p = k === 'dribble' ? 'M4 20 q2 -4 4 -2 t4 -2 t4 -2 L19 6' : 'M5 19 L18 6';
  return `<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"${k === 'run' ? ' stroke-dasharray="3 3"' : ''}/><path d="M11 6h8v8"/></svg>`;
}
function sectionHtml(s) {
  return `<section class="sec" data-sec="${s.id}"><div class="shead"><input class="stitle" value="${esc(s.title)}" placeholder="Section title" aria-label="Section title"><button class="ibtn sm" data-sdel="${s.id}" title="Delete section" aria-label="Delete section">${icon('trash-2', 15)}</button></div>
    <textarea placeholder="Write here…" rows="${Math.max(3, String(s.text).split('\n').length + 1)}">${esc(s.text)}</textarea></section>`;
}
function redrawPitch() {
  $('#pw').innerHTML = pitch3d(cur, board(), { edit: true, sel: ed.sel }); refreshUndo();
  const t = app.querySelector('.sthumb.on'); if (t) t.querySelector('svg').outerHTML = pitchSvg(cur, board(), { mini: true });
}
function refreshUndo() { const u = $('#undo'), r = $('#redo'); if (u) u.disabled = !ed.undo.length; if (r) r.disabled = !ed.redo.length }

function bindEditor() {
  const a = cur;
  $('#title').oninput = e => { a.title = e.target.value; touch(); document.title = titleOf(a) + ' · Analysis Builder' };
  $('#subtitle').oninput = e => { a.subtitle = e.target.value; touch() };
  $('#btitle').oninput = e => { board().name = e.target.value; touch(); const t = app.querySelector('.sthumb.on span'); if (t) t.textContent = e.target.value || 'Pitch ' + (ed.board + 1) };
  $('#caption').oninput = e => { board().caption = e.target.value; touch() };
  $('#notesbtn').onclick = () => { ed.notes = !ed.notes; editor() };
  $('#closenotes').onclick = () => { ed.notes = false; editor() };
  $('#pdf').onclick = exportPdf;
  $('#png').onclick = e => imagePop(e.currentTarget);
  app.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { ed.tool = b.dataset.tool; ed.sel = null; editor() });
  app.querySelectorAll('[data-arrow]').forEach(b => b.onclick = () => { ed.arrow = b.dataset.arrow; editor() });
  $('#undo').onclick = undo; $('#redo').onclick = redo;
  $('.strip').onclick = e => {
    const del = e.target.closest('[data-bdel]');
    if (del) {
      e.stopPropagation();
      const i = +del.dataset.bdel, bd = a.boards[i];
      const go = () => { snapshot(); a.boards.splice(i, 1); ed.board = Math.max(0, i - 1); ed.sel = null; touch(); editor() };
      bd.items.length ? confirmBox(`Delete “${bd.name || 'this pitch'}”?`, 'The pitch and everything drawn on it is removed. Undo can bring it back.', 'Delete', go) : go();
      return;
    }
    const t = e.target.closest('[data-b]');
    if (t && +t.dataset.b !== ed.board) { ed.board = +t.dataset.b; ed.sel = null; editor() }
  };
  $('#addboard').onclick = () => {
    snapshot(); a.boards.push({ id: uid(), name: '', caption: '', items: [] });
    ed.board = a.boards.length - 1; ed.sel = null; touch(); editor(); $('#btitle').focus();
  };
  $('#teams').onclick = e => teamsPop(e.currentTarget);
  $('#formation').onclick = e => formationPop(e.currentTarget);
  $('#look').onclick = e => lookPop(e.currentTarget);
  $('#clear').onclick = () => { if (!board().items.length) return; confirmBox('Clear this pitch?', 'Every player, arrow and text on it is removed. Undo can bring them back.', 'Clear', () => { snapshot(); board().items = []; ed.sel = null; touch(); editor() }) };
  const secs = $('#sections');
  secs.oninput = e => {
    const box = e.target.closest('[data-sec]'); if (!box) return;
    const s = a.sections.find(x => x.id === box.dataset.sec);
    if (e.target.classList.contains('stitle')) s.title = e.target.value;
    else { s.text = e.target.value; e.target.rows = Math.max(3, e.target.value.split('\n').length + 1) }
    touch();
  };
  secs.onclick = e => {
    const d = e.target.closest('[data-sdel]'); if (!d) return;
    const s = a.sections.find(x => x.id === d.dataset.sdel);
    const go = () => { a.sections = a.sections.filter(x => x !== s); touch(); editor() };
    s.text.trim() ? confirmBox(`Delete “${s.title || 'this section'}”?`, 'Its text is removed.', 'Delete', go) : go();
  };
  $('#addsec').onclick = () => { a.sections.push({ id: uid(), title: '', text: '' }); touch(); editor(); const t = app.querySelectorAll('.stitle'); t[t.length - 1]?.focus() };
  bindPitch();
}
function lookPop(btn) {
  const s = S();
  openPop(`<h4>Pitch style</h4><div class="looks">${Object.entries(STYLES).map(([k, st]) => `<button class="look${s.style === k ? ' on' : ''}" data-look="${k}"><span class="sw" style="background:${st.bg};border-color:${st.line}55"><i style="background:${esc(cur.teams.a.color)};box-shadow:0 0 0 2px ${st.token === 'ring' ? esc(cur.teams.a.color) : st.token === 'flat' ? 'transparent' : '#fff'} inset"></i></span>${st.label}</button>`).join('')}</div>
    <label class="inl"><span>Grass</span><select name="stripes"><option value="1"${s.stripes ? ' selected' : ''}>Striped</option><option value=""${s.stripes ? '' : ' selected'}>Plain</option></select></label>
    <p class="muted small">The style is shared by all analyses. More options will come with the PDF settings.</p>`, btn.getBoundingClientRect());
  const pop = $('#pop');
  pop.onclick = e => { const l = e.target.closest('[data-look]'); if (!l) return; s.style = l.dataset.look; persist(); closePop(); editor(); lookPop($('#look')) };
  pop.onchange = e => { if (e.target.name === 'stripes') { s.stripes = !!e.target.value; persist(); redrawPitch() } };
}

// ---------- picture for X / TikTok ----------
const SIZES = { x: [1080, 1350, '4:5 · X, Instagram'], tiktok: [1080, 1920, '9:16 · TikTok, Stories'], square: [1080, 1080, '1:1 · Square'] };
function imagePop(btn) {
  openPop(`<h4>Save picture</h4>${Object.entries(SIZES).map(([k, [, , l]]) => `<button class="btn wide" data-size="${k}">${icon('image-down', 16)}${l}</button>`).join('')}<p class="muted small">The current pitch with its title, caption and @${esc(S().handle || 'handle')}.</p>`, btn.getBoundingClientRect());
  $('#pop').onclick = e => { const b = e.target.closest('[data-size]'); if (b) { closePop(); savePicture(b.dataset.size) } };
}
function savePicture(size) {
  const [Wp, Hp] = SIZES[size], b = board(), s = S(), st = ST();
  const light = s.style === 'chalk', bg = light ? '#f5f6f2' : s.style === 'night' ? '#070d0a' : '#0c1511', ink = light ? '#151a17' : '#ffffff', sub = light ? '#5b665f' : '#9fb1a7';
  const pad = 64, top = b.name ? 190 : 80, bottom = 150;
  const availW = Wp - pad * 2, availH = Hp - top - bottom, ratio = VB3.w / VB3.h;
  let pw = availW, ph = pw / ratio; if (ph > availH) { ph = availH; pw = ph * ratio }
  const px = (Wp - pw) / 2, py = top + (availH - ph) / 2;
  const inner = pitch3d(cur, b, {}).replace('<svg class="pitch p3d"', `<svg x="${px}" y="${py}" width="${pw}" height="${ph}"`);
  const font = 'Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Wp}" height="${Hp}" viewBox="0 0 ${Wp} ${Hp}" font-family="${font}">
    <defs><radialGradient id="glow" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="${light ? '#ffffff' : st.bg}" stop-opacity="${light ? .9 : .55}"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="${bg}"/><rect width="100%" height="100%" fill="url(#glow)"/>
    ${b.name ? `<rect x="${pad}" y="${pad}" width="10" height="${top - pad - 50}" rx="3" fill="#f2c94c"/><text x="${pad + 30}" y="${pad + 62}" font-size="64" font-weight="800" fill="${ink}" letter-spacing="-1">${esc(b.name)}</text>` : ''}
    ${b.name && cur.title ? `<text x="${pad + 30}" y="${pad + 104}" font-size="28" font-weight="600" fill="${sub}">${esc(cur.title)}</text>` : ''}
    ${inner}
    ${b.caption ? `<text x="${Wp / 2}" y="${Hp - bottom + 44}" font-size="30" font-weight="600" fill="${sub}" text-anchor="middle">${esc(b.caption)}</text>` : ''}
    ${s.handle ? `<text x="${Wp - pad}" y="${Hp - 40}" font-size="28" font-weight="800" fill="${ink}" text-anchor="end">@${esc(s.handle.replace(/^@/, ''))}</text>` : ''}
  </svg>`;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = Wp; c.height = Hp;
    c.getContext('2d').drawImage(img, 0, 0);
    c.toBlob(blob => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = ((b.name || cur.title || 'pitch').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_|_$/g, '') || 'pitch') + `_${size}.png`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Picture saved');
    }, 'image/png');
  };
  img.onerror = () => toast('Could not make the picture');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// ---------- pitch interaction ----------
let drag = null, lastDown = {};
function svgPt(e) {
  const svg = $('#pw svg'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse()); return unproj(q.x, q.y);
}
const clampX = x => r2(Math.max(-2, Math.min(W + 2, x))), clampY = y => r2(Math.max(-2, Math.min(H + 2, y)));
function bindPitch() {
  const pw = $('#pw');
  pw.onpointerdown = e => {
    if (e.button !== 0) return;
    closePop();
    const p = svgPt(e), g = e.target.closest('.it'), hd = e.target.closest('.hd');
    const items = board().items;
    const it = g && items.find(x => x.id === g.dataset.id);
    if (ed.tool === 'erase') { if (it) { snapshot(); board().items = items.filter(x => x !== it); touch(); redrawPitch() } return }
    if (hd && it) { drag = { mode: 'end', it, end: hd.dataset.end, start: JSON.stringify(it) }; capture(e); return }
    if (it && ed.tool !== 'arrow') {
      const now = Date.now(), dbl = lastDown.id === it.id && now - lastDown.t < 400;
      lastDown = { id: it.id, t: now };
      if (dbl && it.kind !== 'ball') { lastDown = {}; e.preventDefault(); editItem(it); return }
      const changed = ed.sel !== it.id; ed.sel = it.id;
      drag = { mode: 'move', it, p, start: JSON.stringify(it), orig: clone(it), moved: false };
      if (changed) redrawPitch(); capture(e); return;
    }
    if (ed.tool === 'arrow') { snapshot(); const n = { id: uid(), kind: 'arrow', style: ed.arrow, x1: r2(p.x), y1: r2(p.y), x2: r2(p.x), y2: r2(p.y) }; items.push(n); drag = { mode: 'draw', it: n }; capture(e); return }
    if (ed.tool === 'playerA' || ed.tool === 'playerB') {
      snapshot(); const team = ed.tool === 'playerA' ? 'a' : 'b';
      const used = new Set(items.filter(x => x.kind === 'player' && x.team === team).map(x => +x.num));
      let n = 1; while (used.has(n)) n++;
      const np = { id: uid(), kind: 'player', team, x: clampX(p.x), y: clampY(p.y), num: String(n), name: '' };
      items.push(np); ed.sel = np.id; touch(); redrawPitch(); return;
    }
    if (ed.tool === 'ball') {
      snapshot(); let ball = items.find(x => x.kind === 'ball');
      if (!ball) { ball = { id: uid(), kind: 'ball' }; items.push(ball) }
      ball.x = clampX(p.x); ball.y = clampY(p.y); touch(); redrawPitch(); return;
    }
    if (ed.tool === 'text') {
      snapshot(); const t = { id: uid(), kind: 'text', x: clampX(p.x), y: clampY(p.y), text: 'Text', size: 3 };
      items.push(t); ed.sel = t.id; touch(); redrawPitch(); editItem(t); return;
    }
    if (ed.sel) { ed.sel = null; redrawPitch() }
  };
  pw.onpointermove = e => {
    if (!drag) return;
    const p = svgPt(e), it = drag.it;
    if (drag.mode === 'move') {
      const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
      if (!drag.moved && Math.hypot(dx, dy) < .6) return;
      drag.moved = true;
      if (it.kind === 'arrow') { it.x1 = r2(drag.orig.x1 + dx); it.y1 = r2(drag.orig.y1 + dy); it.x2 = r2(drag.orig.x2 + dx); it.y2 = r2(drag.orig.y2 + dy) }
      else { it.x = clampX(drag.orig.x + dx); it.y = clampY(drag.orig.y + dy) }
    } else if (drag.mode === 'end' || drag.mode === 'draw') {
      const k = drag.mode === 'draw' || drag.end === '2' ? 2 : 1;
      it['x' + k] = clampX(p.x); it['y' + k] = clampY(p.y);
    }
    redrawPitch();
  };
  const up = () => {
    if (!drag) return;
    const { mode, it } = drag;
    if (mode === 'draw') {
      if (Math.hypot(it.x2 - it.x1, it.y2 - it.y1) < 2) { board().items = board().items.filter(x => x !== it); ed.undo.pop() }
      else ed.sel = it.id;
    } else if (JSON.stringify(it) !== drag.start) {
      const now = clone(it); Object.assign(it, JSON.parse(drag.start)); snapshot(); Object.assign(it, now);
    }
    const moved = mode !== 'move' || drag.moved;
    drag = null; if (moved) { touch(); redrawPitch() }
  };
  pw.onpointerup = up; pw.onpointercancel = up;
}
function capture(e) { try { $('#pw').setPointerCapture(e.pointerId) } catch {} e.preventDefault() }

// Small editor next to a player, text or arrow.
function editItem(it) {
  const g = $(`#pw [data-id="${it.id}"]`); if (!g) return;
  const r = g.getBoundingClientRect();
  let html = '';
  if (it.kind === 'player') html = `<div class="g2n"><label><span>No.</span><input name="num" value="${esc(it.num)}" inputmode="numeric"></label><label><span>Name</span><input name="name" value="${esc(it.name)}"></label></div>
    <div class="row"><label class="inl"><span>Team</span><select name="team"><option value="a"${it.team === 'a' ? ' selected' : ''}>${esc(cur.teams.a.name || 'Team 1')}</option><option value="b"${it.team === 'b' ? ' selected' : ''}>${esc(cur.teams.b.name || 'Team 2')}</option></select></label></div>`;
  if (it.kind === 'text') html = `<label><span>Text</span><input name="text" value="${esc(it.text)}"></label><label><span>Size</span><select name="size">${[[2.2, 'Small'], [3, 'Medium'], [4.2, 'Large']].map(([v, l]) => `<option value="${v}"${+it.size === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  if (it.kind === 'arrow') html = `<label><span>Type</span><select name="style">${Object.entries(ARROWS).map(([v, l]) => `<option value="${v}"${it.style === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label><span>Colour</span><select name="color">${[['#ffffff', 'White'], ['#f2c94c', 'Yellow'], ['#ff5a4f', 'Red'], ['#4fb3ff', 'Blue'], ['#111111', 'Black']].map(([v, l]) => `<option value="${v}"${(it.color || '#ffffff') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  openPop(html + `<div class="row end"><button class="btn sm danger" id="pdel">${icon('trash-2', 15)}Delete</button><button class="btn sm primary" id="pok">${icon('check', 15)}Done</button></div>`, r);
  const pop = $('#pop');
  snapshot();
  const before = JSON.stringify(it);
  pop.oninput = e => { const el = e.target; if (!el.name) return; it[el.name] = el.name === 'size' ? +el.value : el.value; touch(); redrawPitch() };
  pop.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); closePop() } };
  $('#pok').onclick = closePop;
  $('#pdel').onclick = () => { board().items = board().items.filter(x => x !== it); ed.sel = null; touch(); closePop(); redrawPitch() };
  pop.dataset.before = before; pop.dataset.id = it.id;
  setTimeout(() => pop.querySelector('input')?.select(), 0);
}
function openPop(html, rect) {
  const pop = $('#pop'); pop.innerHTML = html; pop.hidden = false;
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = rect.right + 10, y = rect.top - 10;
  if (x + pw > innerWidth - 10) x = rect.left - pw - 10;
  if (x < 10) x = 10;
  y = Math.max(10, Math.min(innerHeight - ph - 10, y));
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function closePop() {
  const pop = $('#pop'); if (!pop || pop.hidden) return;
  // An edit that changed nothing should not leave an undo step behind.
  if (pop.dataset.id) { const it = board().items.find(x => x.id === pop.dataset.id); if (it && JSON.stringify(it) === pop.dataset.before) ed.undo.pop() }
  pop.hidden = true; pop.innerHTML = ''; delete pop.dataset.id; delete pop.dataset.before; refreshUndo();
}
function teamsPop(btn) {
  const t = cur.teams;
  openPop(`<h4>Teams</h4>${['a', 'b'].map((k, i) => `<div class="teamrow"><input type="color" name="${k}.color" value="${esc(t[k].color)}" aria-label="Colour of team ${i + 1}"><input name="${k}.name" value="${esc(t[k].name)}" placeholder="Team ${i + 1}"></div>`).join('')}<div class="row end"><button class="btn sm primary" id="pok">${icon('check', 15)}Done</button></div>`, btn.getBoundingClientRect());
  const pop = $('#pop');
  pop.oninput = e => { const [k, f] = e.target.name.split('.'); t[k][f] = e.target.value; touch(); redrawPitch(); app.querySelectorAll('[data-tool^=player] .dot').forEach((d, i) => d.style.setProperty('--c', t[i ? 'b' : 'a'].color)) };
  $('#pok').onclick = closePop;
}
function formationPop(btn) {
  const t = cur.teams;
  openPop(`<h4>Place a formation</h4>
    <div class="seg">${['a', 'b'].map(k => `<button class="${ed.team === k ? 'on' : ''}" data-team="${k}"><span class="dot" style="--c:${esc(t[k].color)}"></span>${esc(t[k].name || (k === 'a' ? 'Team 1' : 'Team 2'))}</button>`).join('')}</div>
    <div class="fgrid">${FORMATIONS.map(f => `<button data-form="${f}">${f}</button>`).join('')}</div>
    <p class="muted small">Players already on the pitch keep their numbers and names.</p>`, btn.getBoundingClientRect());
  const pop = $('#pop');
  pop.onclick = e => {
    const tb = e.target.closest('[data-team]'); if (tb) { ed.team = tb.dataset.team; formationPop(btn); return }
    const fb = e.target.closest('[data-form]'); if (!fb) return;
    placeFormation(fb.dataset.form, ed.team); closePop();
  };
}
function placeFormation(f, team) {
  snapshot();
  const items = board().items, other = team === 'a' ? 'b' : 'a';
  const half = cur.type === 'match' || items.some(x => x.kind === 'player' && x.team === other);
  const pos = formationPositions(f, team, half, 'base');
  const mine = items.filter(x => x.kind === 'player' && x.team === team);
  // keep the existing players (in the order they were added) on the new spots
  const keep = mine.slice(0, 11);
  board().items = items.filter(x => !(x.kind === 'player' && x.team === team)).concat(pos.map(([x, y], i) => keep[i] ? { ...keep[i], x, y } : { id: uid(), kind: 'player', team, x, y, num: String(defaultNum(f, i)), name: '' }));
  touch(); redrawPitch();
}
const defaultNum = (f, i) => [1, 2, 5, 4, 3, 6, 8, 10, 7, 9, 11][i] ?? i + 1;

addEventListener('keydown', e => {
  if (!cur || !modal.hidden) { if (e.key === 'Escape') closeModal(); return }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (e.key === 'Escape') { if (!$('#pop')?.hidden) closePop(); else if (ed.sel) { ed.sel = null; redrawPitch() } return }
  if (typing) return;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel) { snapshot(); board().items = board().items.filter(x => x.id !== ed.sel); ed.sel = null; touch(); redrawPitch(); return }
  const map = { v: 'select', 1: 'playerA', 2: 'playerB', b: 'ball', a: 'arrow', t: 'text', e: 'erase' };
  if (!mod && map[e.key.toLowerCase()]) { ed.tool = map[e.key.toLowerCase()]; ed.sel = null; editor() }
});

// ---------- PDF (print) ----------
function textBlocks(t) {
  const lines = String(t || '').split('\n');
  let html = '', list = [];
  const flush = () => { if (list.length) { html += `<ul>${list.map(l => `<li>${inline(l)}</li>`).join('')}</ul>`; list = [] } };
  for (const raw of lines) {
    const l = raw.trim();
    if (/^[-•*–]\s*/.test(l)) list.push(l.replace(/^[-•*–]\s*/, ''));
    else { flush(); if (l) html += `<p>${inline(l)}</p>` }
  }
  flush();
  return html;
}
const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function exportPdf() {
  const a = cur, s = S();
  const boards = a.boards.filter(b => b.items.length || b.caption.trim());
  const secs = a.sections.filter(x => x.text.trim());
  const fig = b => `<figure><figcaption>${esc(b.name)}</figcaption>${pitchSvg(a, b)}${b.caption.trim() ? `<p class="cap">${inline(b.caption)}</p>` : ''}</figure>`;
  const teamsUsed = ['a', 'b'].filter(k => a.boards.some(b => b.items.some(x => x.kind === 'player' && x.team === k)) && a.teams[k].name.trim());
  $('#print').innerHTML = `
    <header class="ph"><div class="kick">${esc(TYPES[a.type].label)} analysis</div><h1>${esc(titleOf(a))}</h1>
      ${a.subtitle ? `<p class="sub">${esc(a.subtitle)}</p>` : ''}
      <p class="by">${s.name ? `Prepared by <b>${esc(s.name)}</b>` : ''}${teamsUsed.length ? `<span class="keys">${teamsUsed.map(k => `<span><i style="background:${esc(a.teams[k].color)}"></i>${esc(a.teams[k].name)}</span>`).join('')}</span>` : ''}</p></header>
    ${boards.length ? `<div class="pboards n${Math.min(boards.length, 3)}">${boards.map(fig).join('')}</div>` : ''}
    ${secs.map(x => `<section class="psec"><h2>${esc(x.title || 'Notes')}</h2>${textBlocks(x.text)}</section>`).join('')}`;
  const old = document.title;
  document.title = (a.title || titleOf(a)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_|_$/g, '') || 'analysis';
  setTimeout(() => { print(); document.title = old }, 60);
}

db = load();
route();
}
