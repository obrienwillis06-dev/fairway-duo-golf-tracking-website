/* Fairway Duo — course directory and picker, past rounds (quick / full), and scorecard photo scanning. */
'use strict';

/* ---------- Australian course directory (static file shipped with the app) ---------- */
const Dir = {
  list: null, meta: null, loading: null, err: '',
  load() {
    if (this.list || this.loading) return this.loading;
    this.loading = fetch('data/au-courses.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => { this.meta = j.meta || {}; this.list = (j.courses || []).map(c => ({ ...c, _s: [c.name, c.town, c.state, c.region].join(' ').toLowerCase() })); this.err = ''; this.refresh(); })
      .catch(e => { this.err = 'The course directory could not be loaded' + (navigator.onLine === false ? ' while offline.' : '.'); this.loading = null; this.refresh(); });
    return this.loading;
  },
  // Update lists in place so a search box keeps focus while the directory arrives.
  refresh() { const cl = $('#clist'); if (cl) cl.innerHTML = courseListHtml(); refreshPicker(); render(); },
  get(id) { return (this.list || []).find(c => c.id === id) || null; },
  search(q, state, limit = 40) {
    if (!this.list) return { rows: [], total: 0 };
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let rows = this.list.filter(c => (!state || c.state === state) && words.every(w => c._s.includes(w)));
    rows.sort((a, b) => (b.tees ? 1 : 0) - (a.tees ? 1 : 0) || a.name.localeCompare(b.name));
    return { rows: rows.slice(0, limit), total: rows.length };
  }
};
const savedDirIds = () => new Set(courses().map(c => c.dirId).filter(Boolean));
const favourites = () => (Store.state.settings && Store.state.settings.favourites) || [];
function recentCourseIds() {
  const seen = []; Object.values(Store.state.rounds || {}).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || 0) - (a.updatedAt || 0))
    .forEach(r => { if (r.courseId && !seen.includes(r.courseId) && getCourse(r.courseId)) seen.push(r.courseId); });
  return seen.slice(0, 5);
}
function saveSettingsPatch(patch) {
  if (Store.state.settings) Store.update('settings/app', { ...patch, updatedAt: Date.now() });
  else Store.set('settings/app', { players: [], ...patch, updatedAt: Date.now() });
}
function dirToCourseDoc(d) {
  return { id: uid(), dirId: d.id, name: d.name, location: d.town || '', state: d.state || '', holes: d.holes === 9 ? 9 : 18,
    source: d.source ? `${d.source.name}${d.source.retrieved ? ', checked ' + d.source.retrieved : ''}` : 'Australian course directory',
    tees: (d.tees || []).map(t => ({ id: uid(), name: t.name || '', colour: t.colour || 'White', cr: t.cr ?? null, slope: t.slope ?? null, holes: t.holes.map(h => ({ par: h.par, m: h.m ?? null, si: h.si ?? null })) })),
    createdAt: Date.now(), updatedAt: Date.now() };
}
function dirDraft(d) {
  const n = d.holes === 9 ? 9 : 18;
  const tees = (d.tees || []).length ? d.tees.map(t => ({ id: uid(), name: t.name || '', colour: t.colour || 'White', cr: t.cr ?? '', slope: t.slope ?? '', holes: t.holes.map(h => ({ par: h.par ?? '', m: h.m ?? '', si: h.si ?? '' })) })) : [blankTee(n)];
  return { isNew: true, id: uid(), dirId: d.id, name: d.name, location: d.town || '', state: d.state || '', holes: n, source: d.source ? d.source.name : '', tees };
}
const dirSummary = d => (d.summary || []).map(x => [x.tee, x.par ? 'par ' + x.par : '', x.metres ? x.metres.toLocaleString('en-AU') + ' m' : ''].filter(Boolean).join(' ')).join(' · ');
const dirBadge = d => d.tees ? `<span class="badge even">Scorecard verified</span>` : `<span class="badge">Hole details needed</span>${d.summary ? ` <span class="tiny">${esc(dirSummary(d))}</span>` : ''}`;
function dirItem(d, act) {
  return `<button class="ritem" data-act="${act}" data-dir="${esc(d.id)}"><div class="main"><div class="t">${esc(d.name)}</div>
    <div class="m">${esc([d.town, d.state].filter(Boolean).join(', '))}${d.holes ? ' · ' + esc(d.holes) + ' holes' : ''}${d.type ? ' · ' + esc(d.type) : ''}</div><div class="m">${dirBadge(d)}</div></div>${icon('right', 20)}</button>`;
}
function dirSection(q, state, act) {
  if (!q.trim() && !state) return Dir.list ? `<p class="tiny muted">Search the directory of ${Dir.list.length.toLocaleString('en-AU')} Australian courses by name, town or state.</p>` : '';
  if (Dir.err) return `<p class="small note-warn">${esc(Dir.err)}</p>`;
  if (!Dir.list) { Dir.load(); return `<p class="small muted">Loading the Australian course directory…</p>`; }
  const have = savedDirIds();
  const { rows, total } = Dir.search(q, state);
  const list = rows.filter(d => !have.has(d.id));
  return `<div class="sec-h"><h3>Australian course directory</h3><span class="tiny muted">${total} match${total === 1 ? '' : 'es'}</span></div>
    ${list.length ? `<div class="rlist">${list.map(d => dirItem(d, act)).join('')}</div>` : `<p class="small muted">${total ? 'All matching directory courses are already in your courses.' : 'No directory course matches. You can add it yourself.'}</p>`}
    ${total > rows.length ? `<p class="tiny muted">Showing ${rows.length} of ${total}. Type more of the name to narrow it down.</p>` : ''}`;
}

/* ---------- Course picker sheet (used by New round and Add past round) ---------- */
function pickerListHtml() {
  const pk = ui.picker, q = pk.q.trim().toLowerCase();
  const match = c => (!pk.state || c.state === pk.state) && (!q || [c.name, c.location, c.state].join(' ').toLowerCase().includes(q));
  const mine = courses().filter(match);
  const fav = favourites().map(getCourse).filter(Boolean).filter(match);
  const rec = recentCourseIds().map(getCourse).filter(Boolean).filter(match);
  const item = c => `<button class="ritem" data-act="pickCourse" data-id="${esc(c.id)}"><div class="main"><div class="t">${esc(c.name)}</div><div class="m">${esc([c.location, c.state].filter(Boolean).join(', '))} · ${esc(c.holes)} holes</div></div>${favourites().includes(c.id) ? icon('star', 18, 'var(--gold)') : ''}</button>`;
  const sec = (t, a) => a.length ? `<div class="sec-h"><h3>${t}</h3></div><div class="rlist">${a.map(item).join('')}</div>` : '';
  return (q || pk.state ? sec('Your courses', mine) : sec('Favourites', fav) + sec('Recently played', rec) + sec('All your courses', mine))
    + dirSection(pk.q, pk.state, 'pickDir');
}
function pickerHtml() {
  const pk = ui.picker;
  return `<div class="modal" data-act="pickerBg"><div class="box sheet" role="dialog" aria-modal="true" aria-labelledby="pk-t">
    <div class="row between"><h2 id="pk-t" style="margin:0">Choose a course</h2><button class="iconbtn" data-act="pickerClose" aria-label="Close">${icon('close', 22)}</button></div>
    <input type="search" id="pk-q" data-input="pickerQuery" placeholder="Search course, town or state" value="${esc(pk.q)}" autocomplete="off">
    <div class="tabs">${['', ...STATES].map(s => `<button class="${pk.state === s ? 'on' : ''}" data-act="pickerState" data-v="${s}">${s || 'All'}</button>`).join('')}</div>
    <div id="pk-list" class="sheet-list">${pickerListHtml()}</div>
    <button class="btn" data-act="pickerNew">Add a course that isn't listed</button></div></div>`;
}
function openPicker(target) { ui.picker = { target, q: '', state: '' }; Dir.load(); $('#modal').innerHTML = pickerHtml(); }
function refreshPicker() { if (ui.picker && $('#pk-list')) $('#pk-list').innerHTML = pickerListHtml(); }
function courseButton(d) {
  const c = d.courseId ? getCourse(d.courseId) : null, dd = d.dirId ? Dir.get(d.dirId) : null;
  const label = c ? `${esc(c.name)}<div class="tiny muted">${esc([c.location, c.state].filter(Boolean).join(', '))}</div>` : dd ? `${esc(dd.name)}<div class="tiny muted">${esc([dd.town, dd.state].filter(Boolean).join(', '))} · directory, no hole details</div>` : '<span class="muted">Choose a course</span>';
  return `<div class="f"><span style="font-size:14px;font-weight:600">Course</span><button class="btn block" style="justify-content:space-between;text-align:left;font-weight:600" data-act="openPicker">${`<span>${label}</span>`}${icon('search', 18)}</button></div>`;
}

/* ---------- Add past round ---------- */
function newPastDraft() {
  const d = newSetupDraft();
  return { entry: 'quick', date: '', courseId: d.courseId, dirId: '', teeId: d.teeId, part: 'all', holesN: 18, p1: d.p1, p2: d.p2, mode: 'ambrose2', gross: '', front: '', back: '', grossP: { p1: '', p2: '' }, parTotal: '', hcp: '', notes: '' };
}
function pastHoles(d) { const c = getCourse(d.courseId); if (c) return +c.holes === 18 && d.part !== 'all' ? 9 : +c.holes; return +d.holesN || 18; }
V.past = () => {
  const d = ui.sub.draft, set = settings(), pl = set.players;
  const c = getCourse(d.courseId), tees = c ? c.tees || [] : [];
  const n = pastHoles(d), stroke = d.mode === 'stroke';
  const ph = k => d[k] ? esc(pName(pl, d[k])) : (k === 'p1' ? 'Player 1' : 'Player 2');
  const t = c && tees.find(x => x.id === d.teeId);
  const noHoles = !c;
  return `<div class="stack-v">
    <div>${backBtn('toTabRoot', 'Back')}</div>
    <h1>Add a past round</h1>
    <div class="card stack-v">
      <div><div class="fld-l">How much do you remember?</div><div class="chips c2">${[['quick', 'Quick entry'], ['full', 'Full scorecard']].map(([v, l]) => `<button class="chip txt ${d.entry === v ? 'on' : ''}" data-act="pick" data-f="entry" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="tiny muted" style="margin-top:6px">${d.entry === 'quick' ? 'Just the course, date and total score.' : 'Every hole’s score, plus drives, approaches and putts if you remember them.'}</p></div>
      <label class="f">Date played<input type="date" data-bind="date" max="${todayStr()}" value="${esc(d.date)}"></label>
      ${courseButton(d)}
      ${c ? `${tees.length > 1 ? `<div><div class="fld-l">Tees</div><div class="chips c3">${tees.map(x => `<button class="chip txt ${x.id === d.teeId ? 'on' : ''}" data-act="pick" data-f="teeId" data-v="${esc(x.id)}">${teeSwatch(x.colour)}${esc(x.name || x.colour)}</button>`).join('')}</div></div>` : ''}
        ${+c.holes === 18 ? `<div><div class="fld-l">Holes</div><div class="chips c3">${[['all', 'All 18'], ['front', 'Front 9'], ['back', 'Back 9']].map(([v, l]) => `<button class="chip txt ${d.part === v ? 'on' : ''}" data-act="pick" data-f="part" data-v="${v}">${l}</button>`).join('')}</div></div>` : ''}`
      : d.dirId ? `<div><div class="fld-l">Holes</div><div class="chips c2">${[18, 9].map(v => `<button class="chip txt ${+d.holesN === v ? 'on' : ''}" data-act="pick" data-f="holesN" data-v="${v}">${v} holes</button>`).join('')}</div></div>
        <label class="f">Course par for these holes<span class="hint">Needed to work out the score against par. Leave blank if you don't know it.</span><input type="number" inputmode="numeric" data-bind="parTotal" value="${esc(d.parTotal)}"></label>` : ''}
    </div>
    <div class="card stack-v"><h2 style="margin:0">Players and format</h2>
      ${pl.length < 2 ? `<p class="small muted">Add at least two players in settings.</p>` : `<div class="grid2">${['p1', 'p2'].map((k, i) => `<label class="f">Player ${i + 1}<select data-bind="${k}" data-re="1"><option value="">Choose</option>${pl.map(p => `<option value="${esc(p.id)}" ${d[k] === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`).join('')}</div>`}
      <div class="chips c2">${[['ambrose2', 'Two-person Ambrose'], ['stroke', 'Individual stroke play']].map(([v, l]) => `<button class="chip txt ${d.mode === v ? 'on' : ''}" data-act="pick" data-f="mode" data-v="${v}">${l}</button>`).join('')}</div>
      ${stroke ? '<p class="tiny muted">Stroke-play rounds are kept apart from your Ambrose team statistics and shown in their own section.</p>' : ''}
    </div>
    ${d.entry === 'quick' ? `<div class="card stack-v"><h2 style="margin:0">Score</h2>
      ${stroke ? `<div class="grid2">${['p1', 'p2'].map(k => `<label class="f">${ph(k)} gross<input type="number" inputmode="numeric" data-bind="grossP.${k}" value="${esc(d.grossP[k])}"></label>`).join('')}</div>`
        : `<label class="f">Team gross score<input type="number" inputmode="numeric" data-bind="gross" value="${esc(d.gross)}" style="font-size:22px;font-weight:700"></label>
        ${n === 18 ? `<div class="grid2"><label class="f">Front 9 <span class="hint">Optional</span><input type="number" inputmode="numeric" data-bind="front" value="${esc(d.front)}"></label><label class="f">Back 9 <span class="hint">Optional</span><input type="number" inputmode="numeric" data-bind="back" value="${esc(d.back)}"></label></div>` : ''}
        <label class="f">Team handicap <span class="hint">Optional, for a net score</span><input type="number" inputmode="decimal" step="0.1" data-bind="hcp" value="${esc(d.hcp)}"></label>`}
      <label class="f">Notes<textarea data-bind="notes" rows="2" placeholder="Optional">${esc(d.notes)}</textarea></label>
    </div>` : `<div class="card stack-v"><h2 style="margin:0">Scorecard</h2>
      ${noHoles ? `<p class="small">A full scorecard needs the course's hole pars. ${d.dirId ? 'This directory entry has no verified hole details yet.' : ''}</p>${d.dirId ? '<button class="btn" data-act="pastAddHoles">Add this course’s hole details</button>' : ''}` : `
        ${!stroke ? `<label class="f">Team handicap <span class="hint">Optional, for a net score</span><input type="number" inputmode="decimal" step="0.1" data-bind="hcp" value="${esc(d.hcp)}"></label>` : ''}
        <label class="f">Notes<textarea data-bind="notes" rows="2" placeholder="Optional">${esc(d.notes)}</textarea></label>
        <div class="grid2">${!stroke ? `<button class="btn pri" data-act="pastHoleByHole">Hole by hole, with drives and putts</button>` : ''}<button class="btn ${stroke ? 'pri' : ''}" data-act="pastGrid">${stroke ? 'Enter each player’s scores' : 'Quick grid of hole scores'}</button></div>
        <div class="scan-box"><div><b>Got the old scorecard?</b><div class="small muted">Take or choose a photo and Fairway Duo will read the scores for you to check.</div></div>
          <label class="btn gold" style="cursor:pointer">${icon('camera', 18)}Scan photo<input type="file" accept="image/*" capture="environment" data-scan="1" hidden></label></div>
        ${ui.sub.scanMsg ? `<p class="small ${ui.sub.scanErr ? 'note-bad' : 'muted'}" role="status">${esc(ui.sub.scanMsg)}</p>` : ''}`}
    </div>`}
    ${ui.sub.err ? `<div class="err">${esc(ui.sub.err)}</div>` : ''}
    ${d.entry === 'quick' ? `<button class="btn gold block" style="min-height:56px;font-size:18px" data-act="savePastQuick">Save past round</button>` : ''}
  </div>`;
};

function pastValidate(d, needCourse, skipDate) {
  const set = settings();
  if (!d.date && !skipDate) return 'Enter the date you played.';
  if (d.date > todayStr()) return "The date can't be in the future.";
  if (!d.courseId && !d.dirId) return 'Choose the course.';
  if (needCourse && !getCourse(d.courseId)) return 'A full scorecard needs a course with hole pars.';
  const p1 = set.players.find(p => p.id === d.p1), p2 = set.players.find(p => p.id === d.p2);
  if (!p1 || !p2) return 'Choose both players.';
  if (p1.id === p2.id) return 'Choose two different players.';
  return '';
}
function pastBase(d) {
  const set = settings(), c = getCourse(d.courseId), dd = !c && d.dirId ? Dir.get(d.dirId) : null;
  const t = c && ((c.tees || []).find(x => x.id === d.teeId) || c.tees[0]);
  let info = t ? t.holes.map((h, i) => ({ n: i + 1, par: +h.par, m: h.m || null, si: h.si || null })) : [];
  if (c && +c.holes === 18 && d.part === 'front') info = info.slice(0, 9);
  if (c && +c.holes === 18 && d.part === 'back') info = info.slice(9);
  const players = [d.p1, d.p2].map(id => set.players.find(p => p.id === id)).map(p => ({ id: p.id, name: p.name, role: p.role }));
  const hc = d.hcp !== '' && d.hcp != null && !isNaN(+d.hcp) ? { enabled: true, team: +d.hcp, manual: true } : { enabled: false };
  const now = Date.now();
  return { id: uid(), past: true, mode: d.mode, date: d.date, createdAt: now, updatedAt: now,
    courseId: c ? c.id : 'dir:' + d.dirId, courseName: c ? c.name : dd ? dd.name : 'Course', courseLocation: c ? [c.location, c.state].filter(Boolean).join(', ') : dd ? [dd.town, dd.state].filter(Boolean).join(', ') : '',
    teeId: t ? t.id : null, teeName: t ? (t.name || t.colour) : '', teeColour: t ? t.colour : '', courseRating: t ? t.cr ?? null : null, slope: t ? t.slope ?? null : null,
    part: d.part, holeInfo: info, holesN: info.length || +d.holesN || 18, parTotal: !info.length && d.parTotal !== '' ? +d.parTotal : null,
    players, minDrives: { enabled: false, counts: {} }, handicap: d.mode === 'stroke' ? { enabled: false } : hc, holes: {}, notes: (d.notes || '').trim() };
}
const okScore = (v, n) => v !== '' && v != null && Number.isInteger(+v) && +v >= n && +v <= n * 12;

/* ---------- Hole-score grid (past full scorecards and scan confirmation) ---------- */
function gridFromDraft(d, scan) {
  const base = pastBase(d);
  const rows = base.mode === 'stroke' ? base.players.map(p => ({ key: p.id, label: p.name })) : [{ key: 'team', label: 'Team' }];
  const vals = {}, putts = {};
  rows.forEach(r => { vals[r.key] = {}; putts[r.key] = {}; });
  return { base, rows, vals, putts, scan: scan || null, map: {} };
}
function applyScan(g) {
  if (!g.scan) return;
  g.rows.forEach(r => { g.vals[r.key] = {}; g.putts[r.key] = {}; });
  (g.scan.rows || []).forEach((row, i) => {
    const to = g.map[i]; if (!to || to === 'ignore') return;
    const [kind, key] = to.split(':');
    g.base.holeInfo.forEach((h, k) => { const v = row.scores[k]; if (v != null && v !== '') (kind === 'putts' ? g.putts : g.vals)[key][h.n] = String(v); });
  });
}
function guessMap(g) {
  const used = new Set();
  (g.scan.rows || []).forEach((row, i) => {
    const lab = String(row.label || '').toLowerCase();
    let to = 'ignore';
    if (/putt/.test(lab)) { const r = g.rows.find(r => lab.includes(r.label.toLowerCase())) || g.rows[0]; to = 'putts:' + r.key; }
    else { const r = g.rows.find(r => !used.has(r.key) && (lab.includes(r.label.toLowerCase()) || (r.key === 'team' && /team|score|ambrose/.test(lab)))) || g.rows.find(r => !used.has(r.key)); if (r) { to = 'score:' + r.key; used.add(r.key); } }
    if (/^(par|index|s\.?i|hcp|stroke|metres|meters|yards|dist)/.test(lab)) to = 'ignore';
    g.map[i] = to;
  });
}
V.grid = () => {
  const g = ui.sub.grid, info = g.base.holeInfo;
  const opts = [['ignore', 'Ignore this row'], ...g.rows.flatMap(r => [['score:' + r.key, r.label + ' score'], ['putts:' + r.key, r.label + ' putts']])];
  const tot = key => info.reduce((t, h) => t + (+g.vals[key][h.n] || 0), 0);
  return `<div class="stack-v">
    <div>${backBtn('gridBack', 'Back')}</div>
    <h1>${g.scan ? 'Check the scanned scores' : 'Hole scores'}</h1>
    <p class="muted small">${esc(g.base.courseName)} · ${info.length} holes · ${g.base.mode === 'stroke' ? 'stroke play' : 'Ambrose'}</p>
    <label class="f">Date played${g.scan && g.scan.date ? '<span class="hint">Read from the photo; check it</span>' : ''}<input type="date" id="gridDate" max="${todayStr()}" value="${esc(g.base.date || '')}"></label>
    ${g.scan ? `<div class="card stack-v"><h2 style="margin:0">What the photo shows</h2>
      <p class="small muted">Match each row read from the photo to a player, then check every number against the card before saving.${g.scan.confidence ? ' Reading confidence: ' + esc(g.scan.confidence) + '.' : ''}</p>
      ${(g.scan.rows || []).map((row, i) => `<div class="scanrow"><div class="small"><b>${esc(row.label || 'Row ' + (i + 1))}</b><div class="tiny muted">${esc((row.scores || []).map(v => v ?? '–').join(' '))}</div></div>
        <select data-scanmap="${i}" aria-label="Use row ${i + 1} as">${opts.map(([v, l]) => `<option value="${esc(v)}" ${g.map[i] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`).join('')}
      ${g.scan.notes ? `<p class="tiny muted">Note from the scan: ${esc(g.scan.notes)}</p>` : ''}</div>` : ''}
    <div class="card"><div class="scroll"><table class="tbl grid-t"><thead><tr><th>Hole</th><th class="n">Par</th>${g.rows.map(r => `<th class="n">${esc(r.label)}</th><th class="n tiny">Putts</th>`).join('')}</tr></thead><tbody>
      ${info.map(h => `<tr><td><b>${h.n}</b></td><td class="n">${h.par}</td>${g.rows.map(r => `<td class="n"><input type="number" inputmode="numeric" min="1" max="15" data-grid="${esc(r.key)}:${h.n}" value="${esc(g.vals[r.key][h.n] ?? '')}" aria-label="${esc(r.label)} hole ${h.n}"></td><td class="n"><input class="putt" type="number" inputmode="numeric" min="0" max="6" data-gridp="${esc(r.key)}:${h.n}" value="${esc(g.putts[r.key][h.n] ?? '')}" aria-label="${esc(r.label)} putts hole ${h.n}"></td>`).join('')}</tr>`).join('')}
      <tr><td><b>Total</b></td><td class="n"><b>${info.reduce((t, h) => t + h.par, 0)}</b></td>${g.rows.map(r => `<td class="n"><b id="gt-${esc(r.key)}">${tot(r.key) || '–'}</b></td><td></td>`).join('')}</tr>
    </tbody></table></div></div>
    ${ui.sub.err ? `<div class="err">${esc(ui.sub.err)}</div>` : ''}
    <button class="btn gold block" style="min-height:56px;font-size:18px" data-act="saveGrid">Save past round</button>
    ${g.base.mode !== 'stroke' ? '<p class="tiny muted">You can add whose drives, approaches and putts were used afterwards with Edit scores.</p>' : ''}
  </div>`;
};

/* ---------- Scorecard photo → scores ---------- */
async function downscale(file, max = 1600) {
  const img = await new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => rej(new Error('That file could not be opened as a picture.')); i.src = u; });
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.85));
}
function scanPrompt(base) {
  const info = base.holeInfo;
  return `This is a photo of a golf scorecard. Read the scores that were written on it.
The round covers ${info.length} holes: holes ${info[0].n} to ${info[info.length - 1].n}. The pars are ${info.map(h => h.par).join(', ')}.
The players were ${base.players.map(p => p.name).join(' and ')}${base.mode === 'stroke' ? ' (each played their own ball)' : ' (a two-person Ambrose team, so there may be one team score per hole)'}.
Reply with only JSON in this shape:
{"rows":[{"label":"the row's name as written on the card","scores":[exactly ${info.length} items: an integer or null, in hole order]}],"date":"YYYY-MM-DD or null","confidence":"high, medium or low","notes":"anything unclear, in one sentence"}
Include every row of per-hole numbers that are strokes or putts. Leave out rows of par, stroke index, handicap or distances. Use null for any blank or unreadable cell; never guess a number you cannot read.`;
}
async function scanScorecard(file, base) {
  const blob = await downscale(file);
  if (Backend.mode === 'artifact') {
    const sample = await claude.use('sample');
    if (!sample) { const e = new Error('Photo reading is not available here.'); e.code = 'not_granted'; throw e; }
    try { return await sample.json(scanPrompt(base), { images: [blob], cache: false }); }
    catch (e) { const m = { not_granted: 'Claude was not allowed to read the photo.', rate_limited: 'Too many requests just now. Try again in a minute.', image_rejected: 'That picture could not be read. Try a clearer photo.', invalid_json: 'The photo could not be read clearly. Try a sharper, straight-on photo.', images_unavailable: 'Photo reading is not available in this view.' }; const x = new Error(m[e.code] || 'The photo could not be read. Try again.'); x.code = e.code; throw x; }
  }
  if (Backend.mode === 'supabase') {
    const b64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    try { return await SB.scanScorecard(b64, 'image/jpeg', scanPrompt(base)); }
    catch (e) { const x = new Error(e.code === 'not_deployed' || e.code === 'not_configured' ? "Photo scanning isn't set up on this server yet (see README: scan-scorecard function)." : navigator.onLine === false ? 'Reading a photo needs a connection.' : (e.message || 'The photo could not be read.')); x.code = e.code; throw x; }
  }
  throw new Error('Photo scanning needs a connected database.');
}
function cleanScan(j, n) {
  const rows = Array.isArray(j && j.rows) ? j.rows : [];
  return { rows: rows.map(r => ({ label: String(r.label || '').slice(0, 40), scores: Array.from({ length: n }, (_, i) => { const v = (r.scores || [])[i]; return Number.isInteger(v) && v >= 0 && v <= 20 ? v : null; }) })).filter(r => r.scores.some(v => v != null)).slice(0, 8),
    date: typeof j.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? j.date : null, confidence: ['high', 'medium', 'low'].includes(j.confidence) ? j.confidence : '', notes: String(j.notes || '').slice(0, 200) };
}

const PAST_ACT = {
  addPast() { const sub = { t: 'past', draft: newPastDraft() }; if (ui.tab !== 'home' && ui.tab !== 'history') go('history', sub); else { ui.sub = sub; render(true); } },
  openPicker() { openPicker(ui.sub.t); },
  pickerBg(el, e) { if (e.target === el) closeModal(); },
  pickerClose() { closeModal(); },
  pickerState(el) { ui.picker.state = el.dataset.v; $('#modal').innerHTML = pickerHtml(); },
  pickerNew() { closeModal(); ACT.addCourse(); },
  pickCourse(el) {
    const c = getCourse(el.dataset.id); if (!c || !ui.sub || !ui.sub.draft) return closeModal();
    const d = ui.sub.draft; d.courseId = c.id; d.dirId = ''; d.teeId = (c.tees[0] || {}).id || ''; d.part = 'all';
    if (d.min) d.min = {};
    closeModal(); render(true);
  },
  pickDir(el) {
    const dd = Dir.get(el.dataset.dir); if (!dd || !ui.sub) return closeModal();
    const d = ui.sub.draft;
    closeModal();
    if (dd.tees && dd.tees.length) {   // verified scorecard: save it to the team's courses and use it
      const doc = dirToCourseDoc(dd); Store.set('courses/' + doc.id, doc);
      d.courseId = doc.id; d.dirId = ''; d.teeId = doc.tees[0].id; d.part = 'all'; toast(`${dd.name} added to your courses`);
      return render(true);
    }
    if (ui.sub.t === 'past' && d.entry === 'quick') { d.courseId = ''; d.dirId = dd.id; d.holesN = dd.holes === 9 ? 9 : 18; return render(true); }
    const ret = { tab: ui.tab, sub: ui.sub };
    ui.tab = 'courses'; history.replaceState(null, '', '#courses');
    ui.sub = { t: 'courseEdit', ret, draft: dirDraft(dd) }; render(true);
    toast('Add the hole pars from the club scorecard');
  },
  pastAddHoles() { const dd = Dir.get(ui.sub.draft.dirId); if (!dd) return; const ret = { tab: ui.tab, sub: ui.sub }; ui.tab = 'courses'; history.replaceState(null, '', '#courses'); ui.sub = { t: 'courseEdit', ret, draft: dirDraft(dd) }; render(true); },
  savePastQuick() {
    const d = ui.sub.draft; let err = pastValidate(d, false);
    const n = pastHoles(d);
    if (!err && d.mode === 'stroke' && !['p1', 'p2'].some(k => okScore(d.grossP[k], n))) err = `Enter at least one player's gross score for ${n} holes.`;
    if (!err && d.mode === 'stroke' && ['p1', 'p2'].some(k => d.grossP[k] !== '' && !okScore(d.grossP[k], n))) err = 'Check the gross scores: they look wrong for ' + n + ' holes.';
    if (!err && d.mode !== 'stroke' && !okScore(d.gross, n)) err = `Enter the team's total gross score for ${n} holes.`;
    if (!err && d.mode !== 'stroke' && n === 18 && d.front !== '' && d.back !== '' && +d.front + +d.back !== +d.gross) err = `Front ${d.front} + back ${d.back} doesn't add up to ${d.gross}.`;
    if (!err && d.parTotal !== '' && !(+d.parTotal >= n * 3 && +d.parTotal <= n * 6)) err = 'Check the course par.';
    if (err) { ui.sub.err = err; return render(true); }
    const r = pastBase(d);
    r.entry = 'quick'; r.status = 'complete'; r.completedAt = Date.now();
    if (d.mode === 'stroke') { r.indiv = {}; ['p1', 'p2'].forEach(k => { r.indiv[d[k]] = { gross: d.grossP[k] === '' ? null : +d.grossP[k] }; }); }
    else r.quick = { gross: +d.gross, front: d.front === '' ? null : +d.front, back: d.back === '' ? null : +d.back };
    Store.set('rounds/' + r.id, r);
    toast('Past round saved'); go('history', { t: 'round', id: r.id });
  },
  pastHoleByHole() {
    const d = ui.sub.draft, err = pastValidate(d, true); if (err) { ui.sub.err = err; return render(true); }
    const r = pastBase(d); r.status = 'in_progress'; r.entry = 'full';
    Store.set('rounds/' + r.id, r);
    go('play', { t: 'score', id: r.id, i: 0 });
  },
  pastGrid() {
    const d = ui.sub.draft, err = pastValidate(d, true); if (err) { ui.sub.err = err; return render(true); }
    ui.sub = { t: 'grid', back: ui.sub, grid: gridFromDraft(d) }; render(true);
  },
  gridBack() { ui.sub = ui.sub.back; render(true); },
  saveGrid() {
    const g = ui.sub.grid, info = g.base.holeInfo;
    const dt = ($('#gridDate') || {}).value || g.base.date;
    if (!dt) { ui.sub.err = 'Enter the date you played.'; return render(true); }
    if (dt > todayStr()) { ui.sub.err = "The date can't be in the future."; return render(true); }
    g.base.date = dt;
    const bad = [];
    g.rows.forEach(r => info.forEach(h => { const v = g.vals[r.key][h.n]; if (v !== undefined && v !== '' && !(Number.isInteger(+v) && +v >= 1 && +v <= 15)) bad.push(`${r.label} hole ${h.n}`); }));
    if (bad.length) { ui.sub.err = 'Check: ' + bad.slice(0, 4).join(', ') + '.'; return render(true); }
    const filled = r => info.filter(h => +g.vals[r.key][h.n] > 0).length;
    if (g.base.mode === 'stroke') { if (!g.rows.some(r => filled(r) === info.length)) { ui.sub.err = 'Enter every hole for at least one player.'; return render(true); } }
    else if (filled(g.rows[0]) !== info.length) { const miss = info.filter(h => !(+g.vals.team[h.n] > 0)).map(h => h.n); ui.sub.err = 'Enter the team score for hole' + (miss.length > 1 ? 's ' : ' ') + miss.join(', ') + '.'; return render(true); }
    const r = clone(g.base); r.entry = 'full'; r.status = 'complete'; r.completedAt = Date.now(); r.updatedAt = Date.now();
    const pnum = v => v === '' || v == null || isNaN(+v) ? null : +v;
    if (r.mode === 'stroke') {
      r.indiv = {};
      g.rows.forEach(row => { const holes = {}, putts = {}; info.forEach(h => { if (+g.vals[row.key][h.n] > 0) holes['h' + h.n] = +g.vals[row.key][h.n]; const p = pnum(g.putts[row.key][h.n]); if (p != null) putts['h' + h.n] = p; }); r.indiv[row.key] = { holes, putts }; });
    } else {
      info.forEach(h => { r.holes['h' + h.n] = { ...Calc.emptyHole(), strokes: +g.vals.team[h.n], putts: pnum(g.putts.team[h.n]) }; });
      const s = Calc.summary(r); r.totals = { gross: s.gross, toPar: s.toPar, net: s.net, front: s.frontN ? s.front : null, back: s.backN ? s.back : null };
    }
    if (g.scan) r.scanned = true;
    Store.set('rounds/' + r.id, r);
    toast('Past round saved'); go('history', { t: 'round', id: r.id });
  }
};

async function onScanFile(input) {
  const file = input.files && input.files[0]; input.value = '';
  if (!file || !ui.sub || ui.sub.t !== 'past') return;
  const d = ui.sub.draft, err = pastValidate(d, true, true);
  if (err) { ui.sub.err = err; return render(true); }
  const sub = ui.sub;
  sub.scanMsg = 'Reading the scorecard… this can take up to a minute.'; sub.scanErr = false; sub.err = ''; render(true);
  try {
    const g = gridFromDraft(d);
    const raw = await scanScorecard(file, g.base);
    g.scan = cleanScan(raw, g.base.holeInfo.length);
    if (!g.scan.rows.length) throw new Error('No scores could be read from that photo. Try a sharper, straight-on photo, or enter the scores yourself.');
    if (g.scan.date && !d.date) { d.date = g.scan.date; g.base.date = g.scan.date; }
    guessMap(g); applyScan(g);
    sub.scanMsg = '';
    if (ui.sub === sub) { ui.sub = { t: 'grid', back: sub, grid: g }; render(true); }
  } catch (e) {
    sub.scanMsg = e.message || 'The photo could not be read.'; sub.scanErr = true;
    if (ui.sub === sub) render(true);
  }
}
