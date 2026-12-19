/* Fairway Duo — small UI helpers and shared components */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const parseDate = s => { const [y, m, d] = (s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const fmtDate = s => s ? parseDate(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtShort = s => s ? parseDate(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : '';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtToPar(n) { if (n == null || isNaN(n)) return '–'; if (n === 0) return 'E'; return n > 0 ? '+' + n : '−' + Math.abs(n); }
function fmtAvgPar(n) { if (n == null || isNaN(n)) return '–'; const v = Math.round(n * 10) / 10; if (v === 0) return 'E'; return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1); }
const fmt1 = n => n == null || isNaN(n) ? '–' : (Math.round(n * 10) / 10).toFixed(1);
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const parBadge = n => `<span class="badge ${n == null ? '' : n < 0 ? 'under' : n === 0 ? 'even' : ''}">${fmtToPar(n)}</span>`;
const STATES = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
const TEE_COLOURS = { White: '#f4f4f0', Blue: '#2457b3', Black: '#1b1b1b', Gold: '#c9a24a', Red: '#c0392b', Green: '#2e7d4f', Yellow: '#e8c547', Silver: '#b8bcc0', Orange: '#e07b2a', Purple: '#6d4aa8' };
const teeSwatch = c => `<span class="tee-dot" style="background:${TEE_COLOURS[c] || '#999'}"></span>`;
const initials = (players, id) => {
  const p = (players || []).find(x => x.id === id); if (!p) return '';
  const other = (players || []).find(x => x.id !== id);
  const a = (p.name || '?').trim(), b = (other && other.name || '').trim();
  return a[0] && b[0] && a[0].toUpperCase() === b[0].toUpperCase() ? a.slice(0, 2) : (a[0] || '?').toUpperCase();
};
const pName = (players, id) => ((players || []).find(x => x.id === id) || {}).name || '—';

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>',
  play: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'
};
const icon = (n, size = 22, stroke = 'currentColor') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

function scoreMark(strokes, par) {
  if (!(strokes > 0)) return '<span class="sc empty">·</span>';
  return `<span class="sc ${Calc.cls(strokes - par)}">${strokes}</span>`;
}
const scoreKey = () => `<div class="keyrow"><span><span class="sc eagle">3</span>Eagle or better</span><span><span class="sc birdie">3</span>Birdie</span><span><span class="sc par">4</span>Par</span><span><span class="sc bogey">5</span>Bogey</span><span><span class="sc double">6</span>Double bogey+</span></div>`;

/* Full traditional scorecard: one table per nine */
function scorecardTables(r, opts = {}) {
  const info = r.holeInfo || [];
  const halves = [info.filter(h => h.n <= 9), info.filter(h => h.n > 9)].filter(a => a.length);
  const pl = r.players || [];
  const s = Calc.summary(r);
  return halves.map((hs, i) => {
    const isLast = i === halves.length - 1;
    const label = hs[0].n <= 9 ? 'Out' : 'In';
    const sum = f => hs.reduce((t, h) => { const v = f(h); return v == null ? t : t + v; }, 0);
    const cell = (f) => hs.map(h => `<td>${f(h, Calc.hole(r, h.n))}</td>`).join('');
    const hasM = hs.some(h => h.m), hasSi = hs.some(h => h.si);
    const totM = sum(h => +h.m || null), totPar = sum(h => h.par);
    const totS = sum(h => { const x = Calc.hole(r, h.n); return x && x.strokes > 0 ? x.strokes : null; });
    const totPutts = sum(h => { const x = Calc.hole(r, h.n); return x && x.putts != null ? x.putts : null; });
    const grand = isLast && halves.length > 1;
    const extra = (v) => `<td class="tot">${v}</td>` + (grand ? `<td class="tot">${''}</td>` : '');
    return `<div class="scroll"><table class="card-t">
      <tr class="hd"><th>Hole</th>${hs.map(h => `<th>${h.n}</th>`).join('')}<th class="tot">${label}</th>${grand ? '<th class="tot">Tot</th>' : ''}</tr>
      ${hasM ? `<tr><td>Metres</td>${cell(h => h.m ? esc(h.m) : '–')}<td class="tot">${totM || '–'}</td>${grand ? `<td class="tot">${info.reduce((t, h) => t + (+h.m || 0), 0) || '–'}</td>` : ''}</tr>` : ''}
      ${hasSi ? `<tr><td>Index</td>${cell(h => h.si ? esc(h.si) : '–')}<td class="tot"></td>${grand ? '<td class="tot"></td>' : ''}</tr>` : ''}
      <tr class="par"><td>Par</td>${cell(h => h.par)}<td class="tot">${totPar}</td>${grand ? `<td class="tot">${s.totalPar}</td>` : ''}</tr>
      <tr class="score"><td>Team</td>${cell((h, x) => scoreMark(x && x.strokes, h.par))}<td class="tot">${totS || '–'}</td>${grand ? `<td class="tot">${s.played ? s.gross : '–'}</td>` : ''}</tr>
      <tr><td>Putts</td>${cell((h, x) => x && x.putts != null ? x.putts : '–')}<td class="tot">${totPutts || '–'}</td>${grand ? `<td class="tot">${s.puttsN ? s.putts : '–'}</td>` : ''}</tr>
      ${opts.ambrose !== false && r.mode !== 'team' ? `
      <tr><td>Drive</td>${cell((h, x) => x && x.tee ? esc(initials(pl, x.tee)) : '–')}<td class="tot"></td>${grand ? '<td class="tot"></td>' : ''}</tr>
      <tr><td>Approach</td>${cell((h, x) => x && x.approach ? (x.approach === 'na' ? '–' : esc(initials(pl, x.approach))) : '–')}<td class="tot"></td>${grand ? '<td class="tot"></td>' : ''}</tr>
      <tr><td>Putt holed</td>${cell((h, x) => x && x.puttBy && x.putts > 0 ? esc(initials(pl, x.puttBy)) : '–')}<td class="tot"></td>${grand ? '<td class="tot"></td>' : ''}</tr>` : ''}
      ${hs.some(h => { const x = Calc.hole(r, h.n); return x && x.pen; }) ? `<tr><td>Penalty</td>${cell((h, x) => x && x.pen ? x.pen : '')}<td class="tot">${sum(h => { const x = Calc.hole(r, h.n); return x && x.pen || null; }) || ''}</td>${grand ? `<td class="tot">${s.pens || ''}</td>` : ''}</tr>` : ''}
    </table></div>`;
  }).join('') + (opts.key === false ? '' : scoreKey());
}

/* Contribution summary for one round */
function contribBlock(r) {
  const s = Calc.summary(r), pl = r.players || [];
  if (r.mode === 'team') return '';
  const row = (label, map, n) => `<div><div class="fld-l"><span>${label}</span><span>${n ? n + ' recorded' : 'none recorded'}</span></div>
    <div class="split" role="img" aria-label="${esc(label)}">${pl.map((p, i) => `<span style="width:${n ? pct(map[p.id] || 0, n) : 0}%;background:var(--p${i + 1})"></span>`).join('')}</div>
    <div class="row between tiny" style="margin-top:4px">${pl.map(p => `<span><b>${esc(p.name)}</b> ${map[p.id] || 0} (${pct(map[p.id] || 0, n)}%)</span>`).join('')}</div></div>`;
  return `<div class="stack-v">${row('Drives used', s.drives, s.teeN)}${row('Approach shots used', s.approaches, s.apprN)}${row('Putts holed', s.puttsHoled, s.puttByN)}</div>`;
}

/* SVG line chart of score to par across rounds */
function trendChart(el, rows) {
  const draw = () => {
    const w = el.clientWidth || 320, h = 220, pl = 34, pr = 10, pt = 14, pb = 26;
    if (!rows.length) { el.innerHTML = ''; return; }
    const vals = rows.map(x => x.v);
    let lo = Math.min(...vals, 0), hi = Math.max(...vals, 0);
    if (hi - lo < 4) { hi += 2; lo -= 2; }
    const X = i => rows.length === 1 ? (pl + (w - pl - pr) / 2) : pl + i * (w - pl - pr) / (rows.length - 1);
    const Y = v => pt + (hi - v) * (h - pt - pb) / (hi - lo);
    const step = Math.max(1, Math.ceil((hi - lo) / 5));
    let g = '';
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) g += `<line x1="${pl}" x2="${w - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" ${v === 0 ? 'stroke-width="2"' : ''}/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end">${v === 0 ? 'Par' : fmtToPar(v)}</text>`;
    const roll = rows.map((_, i) => { const a = rows.slice(Math.max(0, i - 4), i + 1).map(x => x.v); return a.reduce((t, x) => t + x, 0) / a.length; });
    const line = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
    const dots = rows.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.v)}" r="4" fill="var(--card)" stroke="var(--green2)" stroke-width="2"><title>${esc(x.label)}: ${fmtToPar(x.v)}</title></circle>`).join('');
    const lab = rows.length > 1 ? `<text x="${pl}" y="${h - 6}">${esc(fmtShort(rows[0].date))}</text><text x="${w - pr}" y="${h - 6}" text-anchor="end">${esc(fmtShort(rows[rows.length - 1].date))}</text>` : `<text x="${X(0)}" y="${h - 6}" text-anchor="middle">${esc(fmtShort(rows[0].date))}</text>`;
    el.setAttribute('viewBox', `0 0 ${w} ${h}`);
    el.innerHTML = g + `<path d="${line(vals)}" fill="none" stroke="var(--green2)" stroke-width="2" opacity=".45"/>` + (rows.length > 2 ? `<path d="${line(roll)}" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round"/>` : '') + dots + lab;
  };
  draw();
  const ro = new ResizeObserver(draw); ro.observe(el);
  return ro;
}
