/* Fairway Duo — views. Each returns an HTML string; values from the database are escaped. */
'use strict';
const V = {};
const HCP_DEFAULT = { aType: 'daily', method: 'divisor', divisor: 4, low: 35, high: 15, rounding: 'nearest', cap: '', halve: true, apply93: true };
function settings() {
  const s = Store.state.settings || {};
  return { players: s.players || [], minDrives18: s.minDrives18 ?? 6, minDrives9: s.minDrives9 ?? 3, hcp: { ...HCP_DEFAULT, ...(s.hcp || {}) } };
}
const courses = () => Object.entries(Store.state.courses || {}).map(([id, c]) => ({ ...c, id: c.id || id })).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
const getCourse = id => { const c = (Store.state.courses || {})[id]; return c ? { ...c, id: c.id || id } : null; };
const getRound = id => { const r = (Store.state.rounds || {})[id]; return r ? { ...r, id: r.id || id } : null; };
const liveRounds = () => Object.entries(Store.state.rounds || {}).map(([id, r]) => ({ ...r, id: r.id || id })).filter(r => r.status === 'in_progress').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
const teePar = t => (t.holes || []).reduce((s, h) => s + (+h.par || 0), 0);
const teeMetres = t => (t.holes || []).reduce((s, h) => s + (+h.m || 0), 0);
const backBtn = (act, label) => `<button class="link" data-act="${act}" style="display:inline-flex;align-items:center;gap:4px">${icon('back', 18)}${esc(label)}</button>`;

function roundItem(r, opts = {}) {
  const s = Calc.summary(r);
  const sel = opts.sel ? ' sel' : '';
  const live = r.status === 'in_progress';
  return `<button class="ritem${sel}" data-act="${opts.act || 'openRound'}" data-id="${esc(r.id)}">
    ${opts.check != null ? `<input type="checkbox" tabindex="-1" ${opts.check ? 'checked' : ''} aria-label="Select round">` : ''}
    <div class="main"><div class="t">${esc(r.courseName)}</div>
    <div class="m">${esc(fmtDate(r.date))} · ${(r.holeInfo || []).length} holes · ${esc((r.players || []).map(p => p.name).join(' & '))}</div>
    ${live ? `<div class="m"><span class="badge live">In progress · thru ${s.played}</span></div>` : `<div class="m">${s.counts.eagle ? s.counts.eagle + ' eagle' + (s.counts.eagle > 1 ? 's' : '') + ' · ' : ''}${s.counts.birdie} birdie${s.counts.birdie === 1 ? '' : 's'} · ${s.counts.par} par${s.counts.par === 1 ? '' : 's'}</div>`}</div>
    <div class="score"><b>${s.played ? s.gross : '–'}</b>${parBadge(s.toPar)}</div></button>`;
}

/* ---------- HOME ---------- */
V.home = () => {
  const set = settings();
  const all = Calc.completed(Store.state.rounds);
  const o = Calc.overview(all);
  const live = liveRounds();
  const recent = all.slice().reverse().slice(0, 5);
  const best = o.best;
  return `<div class="stack-v">
    ${set.players.length < 2 ? `<div class="card"><h2>Welcome to Fairway Duo</h2><p class="muted small" style="margin-bottom:12px">Add the two of you first. Names are used on the scorecard and in the father-versus-son statistics.</p><button class="btn pri" data-act="openSettings">Set up players</button></div>` : ''}
    <button class="hero-btn" data-act="newRound"><span><b>Start New Round</b><small>Two-person Ambrose · scores save after every shot entry</small></span><span class="arrow">${icon('play', 26, '#0f3b2c')}</span></button>
    ${live.length ? `<div class="sec-h"><h2>Unfinished rounds</h2></div><div class="rlist">${live.map(r => roundItem(r, { act: 'resume' })).join('')}</div>` : ''}
    <div class="sec-h"><h2>Your record</h2><a href="#stats">All statistics</a></div>
    ${o.n ? `<div class="stats">
      <div class="stat feature"><div class="k">Rounds played</div><div class="v">${o.n}</div><div class="s">${o.n18} × 18 · ${o.n9} × 9 holes</div></div>
      <div class="stat"><div class="k">Average score</div><div class="v">${o.avg18 != null ? fmt1(o.avg18) : fmt1(o.avg9)}</div><div class="s">${o.avg18 != null ? '18-hole rounds' : '9-hole rounds'}</div></div>
      <div class="stat"><div class="k">Best-ever round</div><div class="v">${best ? best.s.gross : '–'}</div><div class="s">${best ? esc(fmtToPar(best.s.toPar)) + ' · ' + esc(best.r.courseName) : ''}</div></div>
      <div class="stat"><div class="k">Average vs par</div><div class="v">${fmtAvgPar(o.avgToPar)}</div><div class="s">per round</div></div>
    </div>
    <div class="card"><div class="dist">
      <div><b>${o.counts.eagle}</b><span>Eagles</span></div><div><b>${o.counts.birdie}</b><span>Birdies</span></div><div><b>${o.counts.par}</b><span>Pars</span></div><div><b>${o.counts.bogey}</b><span>Bogeys</span></div><div><b>${o.counts.double}</b><span>Double+</span></div>
    </div></div>
    <div class="card"><div class="row between"><h2 style="margin:0">Improvement over time</h2><span class="tiny muted">Score vs par · lower is better</span></div>
      ${o.n >= 2 ? `<svg class="chart" id="trend" role="img" aria-label="Score to par by round"></svg><div class="legend"><span><i style="background:var(--green2);opacity:.5"></i>Each round</span>${o.n > 2 ? '<span><i style="background:var(--gold)"></i>5-round average</span>' : ''}</div>` : `<p class="muted small" style="margin-top:10px">The graph appears after your second completed round.</p>`}
    </div>
    <div class="sec-h"><h2>Recent rounds</h2><a href="#history">History</a></div>
    <div class="rlist">${recent.map(r => roundItem(r)).join('')}</div>`
    : `<div class="card empty"><h3>No completed rounds yet</h3><p class="small">Statistics, records and your improvement graph fill in as soon as you finish your first round.</p></div>`}
  </div>`;
};
V.homeAfter = () => {
  const el = $('#trend'); if (!el) return;
  const all = Calc.completed(Store.state.rounds);
  return trendChart(el, all.map(r => ({ v: Calc.summary(r).toPar, date: r.date, label: fmtDate(r.date) + ' ' + r.courseName })));
};

/* ---------- COURSES ---------- */
function courseListHtml() {
  const q = ui.q.trim().toLowerCase();
  const list = courses().filter(c => (!ui.state || c.state === ui.state) && (!q || [c.name, c.location, c.state].join(' ').toLowerCase().includes(q)));
  if (!list.length) {
    return `<div class="card empty">${q || ui.state ? `<h3>No saved course matches${q ? ' “' + esc(ui.q.trim()) + '”' : ''}</h3>
      <p class="small" style="margin-bottom:14px">Courses are added once from the club's official scorecard, then saved for both of you.</p>
      <div class="row" style="justify-content:center"><button class="btn pri" data-act="addCourse">Add ${q ? '“' + esc(ui.q.trim()) + '”' : 'a course'}</button>
      ${q ? `<a class="btn" href="https://www.google.com/search?q=${encodeURIComponent(ui.q.trim() + ' golf club scorecard')}" target="_blank" rel="noopener">Find its scorecard</a>` : ''}</div>`
      : `<h3>Your course library is empty</h3><p class="small" style="margin-bottom:14px">Add the courses you play with pars, distances and stroke index from the club scorecard. They are saved permanently and shared between your phones.</p><button class="btn pri" data-act="addCourse">Add your first course</button>`}</div>`;
  }
  return `<div class="rlist">${list.map(c => {
    const tees = c.tees || [];
    return `<button class="ritem" data-act="openCourse" data-id="${esc(c.id)}"><div class="main"><div class="t">${esc(c.name)}</div>
      <div class="m">${esc([c.location, c.state].filter(Boolean).join(', '))} · ${esc(c.holes)} holes · Par ${tees[0] ? teePar(tees[0]) : '–'}</div>
      <div class="m">${tees.map(t => teeSwatch(t.colour) + esc(t.name || t.colour)).join(' &nbsp; ')}</div></div>${icon('right', 20)}</button>`;
  }).join('')}</div>`;
}
V.courses = () => `<div class="stack-v">
  <div class="row between"><h1>Courses</h1><button class="btn pri" data-act="addCourse">Add course</button></div>
  <label class="f"><span class="sr" style="position:absolute;left:-9999px">Search courses</span>
    <input type="search" id="cq" data-input="courseQuery" placeholder="Search by course, suburb or state" value="${esc(ui.q)}" autocomplete="off"></label>
  <div class="tabs" role="tablist">${['', ...STATES].map(s => `<button class="${ui.state === s ? 'on' : ''}" data-act="stateFilter" data-v="${s}">${s || 'All states'}</button>`).join('')}</div>
  <div id="clist">${courseListHtml()}</div>
  <p class="tiny muted">Course details are only what you enter from the club's scorecard. Fairway Duo never fills in pars, distances or ratings itself.</p>
</div>`;

V.course = () => {
  const c = getCourse(ui.sub.id);
  if (!c) return `<div class="card empty"><h3>Course not found</h3>${backBtn('toTabRoot', 'Courses')}</div>`;
  const tees = c.tees || []; const ti = Math.min(ui.sub.tee || 0, tees.length - 1); const t = tees[ti];
  const rounds = Calc.completed(Store.state.rounds, { course: c.id });
  return `<div class="stack-v">
    <div>${backBtn('toTabRoot', 'Courses')}</div>
    <div><h1>${esc(c.name)}</h1><p class="muted">${esc([c.location, c.state].filter(Boolean).join(', '))} · ${esc(c.holes)} holes</p></div>
    <div class="tabs">${tees.map((x, i) => `<button class="${i === ti ? 'on' : ''}" data-act="courseTee" data-v="${i}">${teeSwatch(x.colour)}${esc(x.name || x.colour)}</button>`).join('')}</div>
    ${t ? `<div class="stats">
      <div class="stat"><div class="k">Par</div><div class="v">${teePar(t)}</div></div>
      <div class="stat"><div class="k">Distance</div><div class="v">${teeMetres(t) ? teeMetres(t).toLocaleString('en-AU') : '–'}</div><div class="s">metres</div></div>
      <div class="stat"><div class="k">Course rating</div><div class="v">${t.cr ? esc(t.cr) : '–'}</div><div class="s">${t.cr ? 'scratch rating' : 'not entered'}</div></div>
      <div class="stat"><div class="k">Slope rating</div><div class="v">${t.slope ? esc(t.slope) : '–'}</div><div class="s">${t.slope ? '' : 'not entered'}</div></div></div>
    <div class="card">${scorecardTables({ holeInfo: t.holes.map((h, i) => ({ n: i + 1, par: +h.par, m: h.m, si: h.si })), holes: {}, mode: 'team' }, { key: false })}</div>` : ''}
    ${c.source ? `<p class="tiny muted">Source: ${esc(c.source)}</p>` : ''}
    <div class="grid2"><button class="btn gold" data-act="playCourse" data-id="${esc(c.id)}">Play this course</button><button class="btn" data-act="editCourse" data-id="${esc(c.id)}">${icon('edit', 18)}Edit details</button></div>
    ${rounds.length ? `<div class="sec-h"><h2>Rounds here</h2></div><div class="rlist">${rounds.slice().reverse().slice(0, 10).map(r => roundItem(r)).join('')}</div>` : ''}
    <button class="btn danger" data-act="deleteCourse" data-id="${esc(c.id)}">${icon('trash', 18)}Delete course</button>
  </div>`;
};

function blankTee(n, colour = 'White') { return { id: uid(), name: '', colour, cr: '', slope: '', holes: Array.from({ length: n }, () => ({ par: '', m: '', si: '' })) }; }
V.courseEdit = () => {
  const d = ui.sub.draft;
  return `<div class="stack-v">
    <div>${backBtn('cancelCourse', 'Cancel')}</div>
    <h1>${d.isNew ? 'Add a course' : 'Edit course'}</h1>
    <div class="card stack-v">
      <label class="f">Course name<input type="text" data-bind="name" value="${esc(d.name)}" placeholder="e.g. the club's full name"></label>
      <div class="grid2"><label class="f">Suburb or town<input type="text" data-bind="location" value="${esc(d.location)}"></label>
      <label class="f">State<select data-bind="state">${['', ...STATES].map(s => `<option value="${s}" ${d.state === s ? 'selected' : ''}>${s || 'Choose'}</option>`).join('')}</select></label></div>
      <div><div class="fld-l">Number of holes</div><div class="chips c2" style="max-width:260px">${[18, 9].map(n => `<button class="chip txt ${d.holes === n ? 'on' : ''}" data-act="courseHoles" data-v="${n}">${n} holes</button>`).join('')}</div></div>
      <label class="f">Where these details came from <span class="hint">Optional, e.g. club scorecard, 2026</span><input type="text" data-bind="source" value="${esc(d.source)}"></label>
    </div>
    ${d.tees.map((t, ti) => `<div class="card stack-v">
      <div class="row between"><h2 style="margin:0">${teeSwatch(t.colour)}${esc(t.name || t.colour + ' tees')}</h2>${d.tees.length > 1 ? `<button class="btn sm danger" data-act="removeTee" data-v="${ti}">Remove</button>` : ''}</div>
      <div class="grid2"><label class="f">Tee colour<select data-bind="tees.${ti}.colour" data-re="1">${Object.keys(TEE_COLOURS).map(c => `<option ${t.colour === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="f">Tee name <span class="hint">Optional</span><input type="text" data-bind="tees.${ti}.name" value="${esc(t.name)}" placeholder="e.g. Men's, Women's"></label></div>
      <div class="grid2"><label class="f">Course (scratch) rating<input type="number" inputmode="decimal" step="0.1" data-bind="tees.${ti}.cr" value="${esc(t.cr)}" placeholder="If known"></label>
      <label class="f">Slope rating<input type="number" inputmode="numeric" data-bind="tees.${ti}.slope" value="${esc(t.slope)}" placeholder="If known"></label></div>
      ${d.tees.length > 1 ? `<div class="row"><span class="small muted">Copy pars and stroke index from</span>${d.tees.map((o, oi) => oi !== ti ? `<button class="btn sm" data-act="copyTee" data-v="${ti}" data-from="${oi}">${esc(o.name || o.colour)}</button>` : '').join('')}</div>` : ''}
      <div class="scroll"><table class="holes-ed"><thead><tr><th>Hole</th><th>Par</th><th>Metres</th><th>Stroke index</th></tr></thead><tbody>
        ${t.holes.map((h, hi) => `<tr><td>${hi + 1}</td>
          <td><input type="number" inputmode="numeric" min="3" max="6" data-bind="tees.${ti}.holes.${hi}.par" value="${esc(h.par)}" aria-label="Hole ${hi + 1} par"></td>
          <td><input type="number" inputmode="numeric" data-bind="tees.${ti}.holes.${hi}.m" value="${esc(h.m)}" aria-label="Hole ${hi + 1} metres"></td>
          <td><input type="number" inputmode="numeric" min="1" max="18" data-bind="tees.${ti}.holes.${hi}.si" value="${esc(h.si)}" aria-label="Hole ${hi + 1} stroke index"></td></tr>`).join('')}
      </tbody></table></div>
      <p class="small muted" id="teeTot${ti}">${teeTotals(t)}</p>
    </div>`).join('')}
    <button class="btn" data-act="addTee">Add another set of tees</button>
    ${ui.sub.err ? `<div class="err">${esc(ui.sub.err)}</div>` : ''}
    <button class="btn pri block" data-act="saveCourse">Save course</button>
  </div>`;
};
function teeTotals(t) { return `Par ${teePar(t) || '–'} · ${teeMetres(t) ? teeMetres(t).toLocaleString('en-AU') + ' m' : 'distance not entered'}`; }

function validateCourse(d) {
  if (!d.name.trim()) return 'Enter the course name.';
  if (!d.tees.length) return 'Add at least one set of tees.';
  for (const t of d.tees) {
    const label = (t.name || t.colour) + ' tees';
    for (let i = 0; i < t.holes.length; i++) {
      const h = t.holes[i];
      if (!(+h.par >= 3 && +h.par <= 6 && Number.isInteger(+h.par))) return `${label}: hole ${i + 1} needs a par between 3 and 6.`;
      if (h.m !== '' && h.m != null && !(+h.m > 0 && +h.m < 800)) return `${label}: hole ${i + 1} distance looks wrong.`;
      if (h.si !== '' && h.si != null && !(Number.isInteger(+h.si) && +h.si >= 1 && +h.si <= 18)) return `${label}: hole ${i + 1} stroke index must be 1–18.`;
    }
    const sis = t.holes.map(h => h.si).filter(x => x !== '' && x != null).map(Number);
    if (new Set(sis).size !== sis.length) return `${label}: each stroke index can only be used once.`;
    if (t.slope !== '' && t.slope != null && !(+t.slope >= 55 && +t.slope <= 155)) return `${label}: slope ratings run from 55 to 155.`;
    if (t.cr !== '' && t.cr != null && !(+t.cr > 20 && +t.cr < 90)) return `${label}: course rating looks wrong.`;
  }
  return '';
}

/* ---------- PLAY: setup ---------- */
function newSetupDraft(courseId) {
  const set = settings();
  const father = set.players.find(p => p.role === 'Father'), son = set.players.find(p => p.role === 'Son');
  const p1 = (father || set.players[0] || {}).id || '', p2 = (son || set.players.find(p => p.id !== p1) || {}).id || '';
  const last = Calc.completed(Store.state.rounds).pop();
  const cid = courseId || (last && getCourse(last.courseId) ? last.courseId : '');
  const c = getCourse(cid);
  return { courseId: cid, teeId: c ? (last && last.courseId === cid && (c.tees || []).some(t => t.id === last.teeId) ? last.teeId : (c.tees[0] || {}).id) : '', part: 'all', date: todayStr(), p1, p2, mode: 'ambrose2', minOn: false, min: {}, hcpOn: false, hcp: { ...set.hcp, a: '', b: '', override: '' } };
}
function setupHoles(d) { const c = getCourse(d.courseId); if (!c) return 0; return c.holes === 18 && d.part !== 'all' ? 9 : +c.holes; }
function hcpOutHtml(d) {
  const c = getCourse(d.courseId); const t = c && (c.tees || []).find(x => x.id === d.teeId);
  const res = Calc.teamHcp(d.hcp, t, setupHoles(d));
  const set = settings();
  const nm = id => esc(pName(set.players, id));
  if (d.hcp.aType === 'index' && !res.canConvert) return `<p class="note-warn small">This tee has no course and slope rating saved, so a GA Handicap can't be converted. Add the ratings to the course, or enter daily handicaps.</p>`;
  return `<div class="row between" style="background:var(--card2);border-radius:12px;padding:12px"><div class="small">${res.da != null ? `${nm(d.p1)} daily ${res.da}` : ''}${res.db != null ? ` · ${nm(d.p2)} daily ${res.db}` : ''}${res.team == null ? '<span class="muted">Enter both handicaps</span>' : ''}</div>
    <div style="text-align:right"><div class="tiny muted">Calculated team handicap</div><b style="font-family:Outfit;font-size:26px">${res.team == null ? '–' : res.team}</b></div></div>`;
}
V.play = () => {
  const live = liveRounds();
  const set = settings();
  const d = ui.sub && ui.sub.t === 'setup' ? ui.sub.draft : (ui.sub = { t: 'setup', draft: newSetupDraft() }).draft;
  const cs = courses(); const c = getCourse(d.courseId); const tees = c ? c.tees || [] : [];
  const pl = set.players;
  const n = setupHoles(d);
  const ph = (k) => d[k] ? esc(pName(pl, d[k])) : (k === 'p1' ? 'Player 1' : 'Player 2');
  return `<div class="stack-v">
    ${live.length ? `<div class="sec-h"><h2>Resume a round</h2></div><div class="rlist">${live.map(r => `<div class="row" style="flex-wrap:nowrap">${roundItem(r, { act: 'resume' })}<button class="iconbtn" style="color:var(--red)" data-act="deleteRound" data-id="${esc(r.id)}" aria-label="Delete unfinished round">${icon('trash', 20)}</button></div>`).join('')}</div>` : ''}
    <h1>New round</h1>
    ${!cs.length ? `<div class="card empty"><h3>Add a course first</h3><p class="small" style="margin-bottom:12px">You need the course's pars from its scorecard before you can score.</p><button class="btn pri" data-act="addCourse">Add a course</button></div>` : `
    <div class="card stack-v">
      <label class="f">Course<select data-bind="courseId" data-re="1"><option value="">Choose a course</option>${cs.map(x => `<option value="${esc(x.id)}" ${x.id === d.courseId ? 'selected' : ''}>${esc(x.name)}${x.location ? ' — ' + esc(x.location) : ''}</option>`).join('')}</select></label>
      ${c ? `<div><div class="fld-l">Tees</div><div class="chips c3">${tees.map(t => `<button class="chip txt ${t.id === d.teeId ? 'on' : ''}" data-act="pick" data-f="teeId" data-v="${esc(t.id)}">${teeSwatch(t.colour)}${esc(t.name || t.colour)}</button>`).join('')}</div></div>
      ${+c.holes === 18 ? `<div><div class="fld-l">Holes</div><div class="chips c3">${[['all', 'All 18'], ['front', 'Front 9'], ['back', 'Back 9']].map(([v, l]) => `<button class="chip txt ${d.part === v ? 'on' : ''}" data-act="pick" data-f="part" data-v="${v}">${l}</button>`).join('')}</div></div>` : ''}` : ''}
      <label class="f">Date<input type="date" data-bind="date" value="${esc(d.date)}"></label>
    </div>
    <div class="card stack-v"><h2 style="margin:0">Players</h2>
      ${pl.length < 2 ? `<p class="small muted">Add at least two players in settings.</p><button class="btn" data-act="openSettings">Open settings</button>` : `
      <div class="grid2">${['p1', 'p2'].map((k, i) => `<label class="f">Player ${i + 1}<select data-bind="${k}" data-re="1"><option value="">Choose</option>${pl.map(p => `<option value="${esc(p.id)}" ${d[k] === p.id ? 'selected' : ''}>${esc(p.name)}${p.role && p.role !== 'Guest' ? ' (' + esc(p.role) + ')' : ''}</option>`).join('')}</select></label>`).join('')}</div>`}
      <div><div class="fld-l">Game mode</div><div class="chips c2">${[['ambrose2', 'Two-person Ambrose'], ['team', 'Team score only']].map(([v, l]) => `<button class="chip txt ${d.mode === v ? 'on' : ''}" data-act="pick" data-f="mode" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="tiny muted" style="margin-top:6px">${d.mode === 'ambrose2' ? 'Records whose drive, approach and putt were used on every hole.' : 'Records the team score, putts and penalties only.'}</p></div>
    </div>
    ${d.mode === 'ambrose2' ? `<div class="card stack-v">
      <label class="check"><input type="checkbox" data-bind="minOn" data-re="1" ${d.minOn ? 'checked' : ''}>Minimum drives for each player</label>
      ${d.minOn ? `<div class="grid2">${['p1', 'p2'].map(k => `<label class="f">${ph(k)}<input type="number" inputmode="numeric" min="0" max="${n || 18}" data-bind="min.${k}" value="${esc(d.min[k] ?? (n === 9 ? set.minDrives9 : set.minDrives18))}"></label>`).join('')}</div><p class="tiny muted">Progress shows on every hole so you know when a drive must be used.</p>` : ''}
    </div>` : ''}
    <div class="card stack-v">
      <label class="check"><input type="checkbox" data-bind="hcpOn" data-re="1" ${d.hcpOn ? 'checked' : ''}>Team handicap for a net score</label>
      ${d.hcpOn ? `
        <div><div class="fld-l">Players' handicaps are</div><div class="chips c2">${[['daily', 'Daily handicaps'], ['index', 'GA Handicaps']].map(([v, l]) => `<button class="chip txt ${d.hcp.aType === v ? 'on' : ''}" data-act="pickHcp" data-f="aType" data-v="${v}">${l}</button>`).join('')}</div></div>
        <div class="grid2"><label class="f">${ph('p1')}<input type="number" inputmode="decimal" step="0.1" data-bind="hcp.a" data-live="1" value="${esc(d.hcp.a)}"></label>
        <label class="f">${ph('p2')}<input type="number" inputmode="decimal" step="0.1" data-bind="hcp.b" data-live="1" value="${esc(d.hcp.b)}"></label></div>
        <details><summary class="small" style="font-weight:600;min-height:44px;display:flex;align-items:center;cursor:pointer">Competition rules</summary><div class="stack-v" style="margin-top:8px">
          <label class="f">Formula<select data-bind="hcp.method" data-re="1"><option value="divisor" ${d.hcp.method === 'divisor' ? 'selected' : ''}>Combined handicaps ÷ divisor</option><option value="weighted" ${d.hcp.method === 'weighted' ? 'selected' : ''}>Weighted: % of lower + % of higher</option></select></label>
          ${d.hcp.method === 'divisor' ? `<label class="f">Divisor<span class="hint">4 is the usual two-person Ambrose rule</span><input type="number" inputmode="decimal" step="0.5" data-bind="hcp.divisor" data-live="1" value="${esc(d.hcp.divisor)}"></label>`
            : `<div class="grid2"><label class="f">% of lower<input type="number" inputmode="decimal" data-bind="hcp.low" data-live="1" value="${esc(d.hcp.low)}"></label><label class="f">% of higher<input type="number" inputmode="decimal" data-bind="hcp.high" data-live="1" value="${esc(d.hcp.high)}"></label></div>`}
          <label class="f">Rounding<select data-bind="hcp.rounding" data-re="1">${[['nearest', 'Nearest whole number'], ['down', 'Round down'], ['half', 'Nearest 0.5'], ['tenth', 'One decimal place']].map(([v, l]) => `<option value="${v}" ${d.hcp.rounding === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="f">Maximum team handicap<span class="hint">Leave blank for no limit</span><input type="number" inputmode="decimal" data-bind="hcp.cap" data-live="1" value="${esc(d.hcp.cap)}"></label>
          ${d.hcp.aType === 'index' ? `<label class="check"><input type="checkbox" data-bind="hcp.apply93" data-re="1" ${d.hcp.apply93 ? 'checked' : ''}>Apply the 93% Golf Australia daily handicap factor</label>` : ''}
          ${n === 9 ? `<label class="check"><input type="checkbox" data-bind="hcp.halve" data-re="1" ${d.hcp.halve ? 'checked' : ''}>Halve for a 9-hole round</label>` : ''}
          ${d.hcp.aType === 'index' ? '<p class="tiny muted">Daily handicap = (GA Handicap × slope ÷ 113 + course rating − par) × 93%, rounded.</p>' : ''}
        </div></details>
        <div id="hcpOut">${hcpOutHtml(d)}</div>
        <label class="f">Team handicap to use<span class="hint">Leave blank to use the calculated figure, or type the official one</span><input type="number" inputmode="decimal" step="0.1" data-bind="hcp.override" value="${esc(d.hcp.override)}"></label>
      ` : ''}
    </div>
    ${ui.sub.err ? `<div class="err">${esc(ui.sub.err)}</div>` : ''}
    <button class="btn gold block" style="min-height:56px;font-size:18px" data-act="startRound">Start round</button>`}
  </div>`;
};

/* ---------- LIVE SCORECARD ---------- */
V.score = () => {
  const r = getRound(ui.sub.id);
  if (!r) return `<div class="card empty"><h3>This round no longer exists</h3><p class="small">It may have been deleted on the other phone.</p><button class="btn" data-act="toTabRoot">Back</button></div>`;
  const info = r.holeInfo; const i = Math.max(0, Math.min(ui.sub.i || 0, info.length - 1)); const h = info[i];
  const x = { ...Calc.emptyHole(), ...(Calc.hole(r, h.n) || {}) };
  const s = Calc.summary(r); const pl = r.players || [];
  const amb = r.mode !== 'team';
  const prog = amb ? Calc.driveProgress(r) : null;
  const done = r.status === 'complete';
  const pChip = (f, p, idx) => `<button class="chip txt ${x[f] === p.id ? 'on' : ''}" data-act="hs" data-f="${f}" data-v="${esc(p.id)}"><span class="dot" style="background:var(--p${idx + 1})"></span>${esc(p.name)}</button>`;
  return `<div class="stack-v">
    <div class="sc-head">${backBtn(done ? 'openRoundCur' : 'toTabRoot', done ? 'Round' : 'Rounds')}<div class="grow" style="text-align:right"><b>${esc(r.courseName)}</b><div class="tiny muted">${teeSwatch(r.teeColour)}${esc(r.teeName || r.teeColour)} · ${esc(fmtDate(r.date))}${done ? ' · editing saved round' : ''}</div></div></div>
    <div class="totals"><div><b>${s.played}</b><span>Thru</span></div><div><b>${s.played ? s.gross : '–'}</b><span>Total</span></div><div><b>${fmtToPar(s.toPar)}</b><span>To par</span></div>${s.hcp != null ? `<div><b>${s.net != null ? s.net : '–'}</b><span>Net</span></div>` : s.frontTotal && s.backTotal ? `<div><b>${s.frontN ? s.front : '–'}/${s.backN ? s.back : '–'}</b><span>Out/In</span></div>` : `<div><b>${s.puttsN ? s.putts : '–'}</b><span>Putts</span></div>`}</div>
    <div class="strip" id="strip">${info.map((hh, k) => { const xx = Calc.hole(r, hh.n); return `<button class="${k === i ? 'cur' : ''}" data-act="go" data-v="${k}" aria-label="Hole ${hh.n}"><small>${hh.n}</small>${scoreMark(xx && xx.strokes, hh.par)}</button>`; }).join('')}</div>
    <div class="card holecard">
      <div class="hole-top"><div class="num"><small>Hole</small>${h.n}</div><div class="hole-meta"><span>Par<b>${h.par}</b></span>${h.m ? `<span>Metres<b>${esc(h.m)}</b></span>` : ''}${h.si ? `<span>Index<b>${esc(h.si)}</b></span>` : ''}</div></div>
      <div><div class="fld-l"><span>Team strokes</span><span>${x.strokes > 0 ? `<span class="sc ${Calc.cls(x.strokes - h.par)}" style="width:24px;height:24px;font-size:12px">${x.strokes}</span> ${({ eagle: x.strokes - h.par <= -3 ? 'Albatross' : 'Eagle', birdie: 'Birdie', par: 'Par', bogey: 'Bogey', double: x.strokes - h.par === 2 ? 'Double bogey' : '+' + (x.strokes - h.par) })[Calc.cls(x.strokes - h.par)]}` : 'Tap the team score'}</span></div>
        <div class="chips">${Array.from({ length: 10 }, (_, k) => k + 1).map(v => `<button class="chip ${x.strokes === v ? 'on' : ''} ${v === h.par ? 'par-mark' : ''}" data-act="hs" data-f="strokes" data-v="${v}">${v}</button>`).join('')}</div>
        ${x.strokes >= 10 ? `<div class="stepper" style="margin-top:8px"><button data-act="strokeStep" data-v="-1" aria-label="One fewer stroke">−</button><b>${x.strokes}</b><button data-act="strokeStep" data-v="1" aria-label="One more stroke">+</button></div>` : ''}</div>
      ${amb ? `<div><div class="fld-l"><span>Tee shot used</span></div><div class="chips c2">${pl.map((p, k) => pChip('tee', p, k)).join('')}</div></div>
      <div><div class="fld-l"><span>Approach shot used</span></div><div class="chips c3">${pl.map((p, k) => pChip('approach', p, k)).join('')}<button class="chip txt ${x.approach === 'na' ? 'on' : ''}" data-act="hs" data-f="approach" data-v="na">Not needed</button></div></div>` : ''}
      <div><div class="fld-l"><span>Putts</span>${x.putts != null && x.strokes > 0 && x.putts >= x.strokes ? '<span class="note-warn">More putts than strokes?</span>' : ''}</div><div class="chips c6">${[0, 1, 2, 3, 4, 5].map(v => `<button class="chip ${x.putts === v ? 'on' : ''}" data-act="hs" data-f="putts" data-v="${v}">${v}</button>`).join('')}</div></div>
      ${amb && x.putts > 0 ? `<div><div class="fld-l"><span>Putt holed by</span></div><div class="chips c2">${pl.map((p, k) => pChip('puttBy', p, k)).join('')}</div></div>` : ''}
      <div class="row between"><div class="fld-l" style="margin:0"><span>Penalty strokes</span></div><div class="stepper"><button data-act="pen" data-v="-1" aria-label="Remove penalty">−</button><b>${x.pen || 0}</b><button data-act="pen" data-v="1" aria-label="Add penalty">+</button></div></div>
      <label class="f">Hole notes<textarea id="holeNote" data-input="holeNote" rows="2" placeholder="Optional">${esc(x.note)}</textarea></label>
      <div class="navbtns"><button class="btn" data-act="go" data-v="${i - 1}" ${i === 0 ? 'disabled' : ''}>${icon('back', 18)}Hole ${i ? info[i - 1].n : ''}</button>
        ${i < info.length - 1 ? `<button class="btn pri" data-act="go" data-v="${i + 1}">Next: hole ${info[i + 1].n}${icon('right', 18)}</button>` : `<button class="btn gold" data-act="review">${done ? 'Review round' : 'Review & finish'}</button>`}</div>
    </div>
    ${amb ? `<div class="card stack-v"><h3>Ambrose contributions</h3>
      ${prog ? `<div class="prog">${prog.map((g, k) => `<div><div class="who"><span>${esc(g.p.name)} · drives ${g.used}/${g.need}</span><span class="${g.state === 'ok' ? 'note-ok' : g.state === 'bad' ? 'note-bad' : g.state === 'warn' ? 'note-warn' : 'muted'}">${esc(g.msg)}</span></div><div class="tr"><span style="width:${g.need ? Math.min(100, pct(g.used, g.need)) : 100}%;background:var(--p${k + 1})"></span></div></div>`).join('')}</div>` : ''}
      <table class="tbl"><thead><tr><th>Player</th><th class="n">Drives</th><th class="n">Drive %</th><th class="n">Approach</th><th class="n">Putts</th></tr></thead><tbody>
      ${pl.map(p => `<tr><td>${esc(p.name)}</td><td class="n">${s.drives[p.id] || 0}</td><td class="n">${pct(s.drives[p.id] || 0, s.teeN)}%</td><td class="n">${s.approaches[p.id] || 0}</td><td class="n">${s.puttsHoled[p.id] || 0}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="card">${scorecardTables(r)}</div>
    ${!done ? `<button class="btn block" data-act="review">Review & finish round</button>` : ''}
  </div>`;
};
V.scoreAfter = () => { const c = $('#strip .cur'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'center' }); };

/* ---------- REVIEW / ROUND DETAILS ---------- */
function missingHoles(r) { return (r.holeInfo || []).filter(h => { const x = Calc.hole(r, h.n); return !x || !(x.strokes > 0); }).map(h => h.n); }
function totalsStrip(r) {
  const s = Calc.summary(r);
  const cells = [[s.played ? s.gross : '–', 'Gross'], [fmtToPar(s.toPar), 'To par']];
  if (s.frontTotal) cells.push([s.frontN ? s.front : '–', 'Front 9']);
  if (s.backTotal) cells.push([s.backN ? s.back : '–', 'Back 9']);
  if (s.net != null) cells.push([s.net, 'Net']);
  return `<div class="totals" style="grid-template-columns:repeat(${Math.min(cells.length, 5)},minmax(0,1fr))">${cells.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
}
V.review = () => {
  const r = getRound(ui.sub.id);
  if (!r) return `<div class="card empty"><h3>Round not found</h3><button class="btn" data-act="toTabRoot">Back</button></div>`;
  const miss = missingHoles(r); const done = r.status === 'complete';
  const prog = r.mode !== 'team' ? Calc.driveProgress(r) : null;
  const s = Calc.summary(r);
  return `<div class="stack-v">
    <div>${backBtn('backToCard', 'Scorecard')}</div>
    <h1>${done ? 'Round details' : 'Finish round'}</h1>
    <p class="muted">${esc(r.courseName)} · ${esc(r.teeName || r.teeColour)} tees · ${esc((r.players || []).map(p => p.name).join(' & '))}</p>
    ${totalsStrip(r)}
    <div class="card">${scorecardTables(r)}</div>
    ${r.mode !== 'team' ? `<div class="card"><h2>Contributions</h2>${contribBlock(r)}
      ${prog ? `<div style="margin-top:14px" class="small">${prog.map(g => `<div class="${g.used >= g.need ? 'note-ok' : 'note-bad'}">${esc(g.p.name)}: ${g.used} of ${g.need} minimum drives ${g.used >= g.need ? '— met' : '— not met'}</div>`).join('')}</div>` : ''}</div>` : ''}
    <div class="card stack-v">
      <label class="f">Date<input type="date" data-input="roundDate" value="${esc(r.date)}"></label>
      <label class="f">Team handicap<span class="hint">Used for the net score. Leave blank for none.</span><input type="number" inputmode="decimal" step="0.1" data-input="roundHcp" value="${s.hcp != null ? esc(s.hcp) : ''}"></label>
      <label class="f">Round notes<textarea data-input="roundNotes" rows="3" placeholder="Weather, highlights, what to work on">${esc(r.notes)}</textarea></label>
    </div>
    ${!done ? (miss.length ? `<p class="note-warn small">Enter a score for hole${miss.length > 1 ? 's' : ''} ${miss.join(', ')} to finish.</p>` : '') + `<button class="btn gold block" style="min-height:56px;font-size:18px" data-act="finishRound" ${miss.length ? 'disabled' : ''}>Save completed round</button>`
      : `<button class="btn pri block" data-act="openRoundCur">Done</button>`}
  </div>`;
};

V.round = () => {
  const r = getRound(ui.sub.id);
  if (!r) return `<div class="card empty"><h3>Round not found</h3><p class="small">It may have been deleted on the other phone.</p><button class="btn" data-act="toTabRoot">Back</button></div>`;
  const s = Calc.summary(r);
  return `<div class="stack-v">
    <div>${backBtn('toTabRoot', ui.tab === 'history' ? 'History' : 'Back')}</div>
    <div><h1>${esc(r.courseName)}</h1><p class="muted">${esc(fmtDate(r.date))} · ${teeSwatch(r.teeColour)}${esc(r.teeName || r.teeColour)} tees · ${esc((r.players || []).map(p => p.name).join(' & '))}</p>
    <p class="tiny muted">${r.mode === 'team' ? 'Team score' : 'Two-person Ambrose'}${s.hcp != null ? ' · team handicap ' + esc(s.hcp) : ''}${r.status === 'in_progress' ? ' · in progress' : ''}</p></div>
    ${totalsStrip(r)}
    <div class="dist"><div><b>${s.counts.eagle}</b><span>Eagles</span></div><div><b>${s.counts.birdie}</b><span>Birdies</span></div><div><b>${s.counts.par}</b><span>Pars</span></div><div><b>${s.counts.bogey}</b><span>Bogeys</span></div><div><b>${s.counts.double}</b><span>Double+</span></div></div>
    <div class="card">${scorecardTables(r)}</div>
    ${r.mode !== 'team' ? `<div class="card"><h2>Individual contributions</h2>${contribBlock(r)}</div>` : ''}
    ${(r.notes || (r.holeInfo || []).some(h => (Calc.hole(r, h.n) || {}).note)) ? `<div class="card"><h2>Notes</h2>${r.notes ? `<p style="white-space:pre-wrap">${esc(r.notes)}</p>` : ''}
      ${(r.holeInfo || []).filter(h => (Calc.hole(r, h.n) || {}).note).map(h => `<p class="small" style="margin-top:8px"><b>Hole ${h.n}:</b> ${esc(Calc.hole(r, h.n).note)}</p>`).join('')}</div>` : ''}
    <div class="grid2"><button class="btn pri" data-act="${r.status === 'in_progress' ? 'resume' : 'editScores'}" data-id="${esc(r.id)}">${icon('edit', 18)}${r.status === 'in_progress' ? 'Resume' : 'Edit scores'}</button><button class="btn" data-act="editDetails" data-id="${esc(r.id)}">Edit date & notes</button></div>
    ${r.status === 'complete' ? `<button class="btn" data-act="compareFrom" data-id="${esc(r.id)}">Compare with another round</button>` : ''}
    <button class="btn danger" data-act="deleteRound" data-id="${esc(r.id)}">${icon('trash', 18)}Delete round</button>
  </div>`;
};

/* ---------- HISTORY ---------- */
V.history = () => {
  const all = Object.entries(Store.state.rounds || {}).map(([id, r]) => ({ ...r, id: r.id || id }));
  const years = [...new Set(all.map(r => (r.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const cs = [...new Map(all.map(r => [r.courseId, r.courseName])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const f = ui.hf;
  const list = all.filter(r => (!f.course || r.courseId === f.course) && (!f.year || (r.date || '').startsWith(f.year)))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || 0) - (a.updatedAt || 0));
  const cm = ui.cmpMode;
  return `<div class="stack-v">
    <div class="row between"><h1>History</h1>${all.filter(r => r.status === 'complete').length >= 2 ? `<button class="btn sm ${cm ? 'pri' : ''}" data-act="cmpMode">${cm ? 'Cancel compare' : 'Compare rounds'}</button>` : ''}</div>
    ${all.length ? `<div class="filters" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <select data-hf="course" aria-label="Course"><option value="">All courses</option>${cs.map(([id, n]) => `<option value="${esc(id)}" ${f.course === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <select data-hf="year" aria-label="Year"><option value="">All years</option>${years.map(y => `<option ${f.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>` : ''}
    ${cm ? `<div class="card row between"><span class="small">Select two completed rounds · ${ui.cmp.length}/2 chosen</span><button class="btn sm gold" data-act="doCompare" ${ui.cmp.length === 2 ? '' : 'disabled'}>Compare</button></div>` : ''}
    ${list.length ? `<div class="rlist">${list.map(r => cm ? (r.status === 'complete' ? roundItem(r, { act: 'cmpPick', check: ui.cmp.includes(r.id), sel: ui.cmp.includes(r.id) }) : '') : roundItem(r, { act: r.status === 'in_progress' ? 'resume' : 'openRound' })).join('')}</div>`
      : `<div class="card empty"><h3>${all.length ? 'No rounds match these filters' : 'No rounds saved yet'}</h3>${all.length ? '' : '<p class="small" style="margin-bottom:12px">Every round you play is saved here with its full scorecard.</p><button class="btn pri" data-act="newRound">Start a round</button>'}</div>`}
  </div>`;
};

V.compare = () => {
  const a = getRound(ui.sub.a), b = getRound(ui.sub.b);
  if (!a || !b) return `<div class="card empty"><h3>Choose two rounds to compare</h3><button class="btn" data-act="toTabRoot">Back</button></div>`;
  const sa = Calc.summary(a), sb = Calc.summary(b);
  const rows = [['Gross', sa.gross, sb.gross, true], ['To par', sa.toPar, sb.toPar, true, fmtToPar], ['Net', sa.net, sb.net, true], ['Front 9', sa.frontN === 9 ? sa.front : null, sb.frontN === 9 ? sb.front : null, true], ['Back 9', sa.backN === 9 ? sa.back : null, sb.backN === 9 ? sb.back : null, true],
    ['Eagles', sa.counts.eagle, sb.counts.eagle, false], ['Birdies', sa.counts.birdie, sb.counts.birdie, false], ['Pars', sa.counts.par, sb.counts.par, false], ['Bogeys', sa.counts.bogey, sb.counts.bogey, true], ['Double+', sa.counts.double, sb.counts.double, true],
    ['Putts', sa.puttsAll ? sa.putts : null, sb.puttsAll ? sb.putts : null, true], ['Penalties', sa.pens, sb.pens, true], ['Best streak', sa.bestStreak, sb.bestStreak, false]];
  const fmtv = (v, f) => v == null ? '–' : f ? f(v) : v;
  const win = (x, y, low) => x == null || y == null || x === y ? '' : ((low ? x < y : x > y) ? 'style="font-weight:800;color:var(--ok)"' : '');
  const sameHoles = a.courseId === b.courseId && a.holeInfo.map(h => h.n).join() === b.holeInfo.map(h => h.n).join();
  return `<div class="stack-v">
    <div>${backBtn('toTabRoot', 'History')}</div><h1>Compare rounds</h1>
    <div class="scroll"><table class="tbl"><thead><tr><th></th><th class="n">${esc(fmtShort(a.date))}<div class="tiny">${esc(a.courseName)}</div></th><th class="n">${esc(fmtShort(b.date))}<div class="tiny">${esc(b.courseName)}</div></th></tr></thead><tbody>
      ${rows.map(([l, x, y, low, f]) => `<tr><td>${l}</td><td class="n" ${win(x, y, low)}>${fmtv(x, f)}</td><td class="n" ${win(y, x, low)}>${fmtv(y, f)}</td></tr>`).join('')}
      ${a.mode !== 'team' && b.mode !== 'team' ? [...new Map([...a.players, ...b.players].map(p => [p.id, p])).values()].map(p => `<tr><td>${esc(p.name)} drives</td><td class="n">${a.players.some(q => q.id === p.id) ? (sa.drives[p.id] || 0) + ' (' + pct(sa.drives[p.id] || 0, sa.teeN) + '%)' : '–'}</td><td class="n">${b.players.some(q => q.id === p.id) ? (sb.drives[p.id] || 0) + ' (' + pct(sb.drives[p.id] || 0, sb.teeN) + '%)' : '–'}</td></tr>`).join('') : ''}
    </tbody></table></div>
    ${sameHoles ? `<div class="card"><h2>Hole by hole</h2><div class="scroll"><table class="tbl"><thead><tr><th>Hole</th><th class="n">Par</th><th class="n">${esc(fmtShort(a.date))}</th><th class="n">${esc(fmtShort(b.date))}</th><th class="n">Change</th></tr></thead><tbody>
      ${a.holeInfo.map(h => { const x = Calc.hole(a, h.n) || {}, y = Calc.hole(b, h.n) || {}; const d = x.strokes && y.strokes ? y.strokes - x.strokes : null; return `<tr><td>${h.n}</td><td class="n">${h.par}</td><td class="n">${scoreMark(x.strokes, h.par)}</td><td class="n">${scoreMark(y.strokes, h.par)}</td><td class="n" style="color:${d < 0 ? 'var(--ok)' : d > 0 ? 'var(--red)' : 'inherit'}">${d == null ? '–' : d === 0 ? '=' : d > 0 ? '+' + d : '−' + Math.abs(d)}</td></tr>`; }).join('')}
    </tbody></table></div><p class="tiny muted">Change is the later column minus the earlier one; negative means fewer strokes.</p></div>` : `<p class="small muted">Hole-by-hole comparison appears when both rounds were played on the same holes of the same course.</p>`}
  </div>`;
};

/* ---------- STATISTICS ---------- */
V.stats = () => {
  const all = Calc.completed(Store.state.rounds);
  const f = ui.sf;
  const years = [...new Set(all.map(r => (r.date || '').slice(0, 4)))].filter(Boolean).sort().reverse();
  const cs = [...new Map(all.map(r => [r.courseId, r.courseName])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const list = Calc.completed(Store.state.rounds, f);
  const filters = `<div class="filters">
    <select data-sf="course" aria-label="Course"><option value="">All courses</option>${cs.map(([id, n]) => `<option value="${esc(id)}" ${f.course === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <select data-sf="year" aria-label="Year"><option value="">All years</option>${years.map(y => `<option ${f.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
    <select data-sf="month" aria-label="Month"><option value="">All months</option>${MONTHS.map((m, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}" ${f.month === v ? 'selected' : ''}>${m}</option>`; }).join('')}</select>
    <select data-sf="holes" aria-label="Holes"><option value="all" ${f.holes === 'all' ? 'selected' : ''}>9 and 18 holes</option><option value="18" ${f.holes === '18' ? 'selected' : ''}>18-hole rounds</option><option value="9" ${f.holes === '9' ? 'selected' : ''}>9-hole rounds</option></select></div>`;
  if (!all.length) return `<div class="stack-v"><h1>Statistics</h1><div class="card empty"><h3>No completed rounds yet</h3><p class="small">Every figure on this page is worked out from rounds you finish. Play a round and it will fill in.</p></div></div>`;
  const o = Calc.overview(list);
  const pc = Calc.perCourse(list);
  const nines = Calc.bestNines(list);
  const rec = Calc.records(list);
  const diff = Calc.holeDifficulty(list).filter(e => e.plays >= 1);
  const hard = diff.slice().sort((a, b) => b.avgDiff - a.avgDiff || b.plays - a.plays).slice(0, 5);
  const easy = diff.slice().sort((a, b) => a.avgDiff - b.avgDiff || b.plays - a.plays).slice(0, 5);
  const set = settings();
  let players = set.players.filter(p => p.role === 'Father' || p.role === 'Son');
  if (players.length < 2) players = [...new Map(list.flatMap(r => r.players || []).map(p => [p.id, p])).values()].slice(0, 4);
  const ambList = list.filter(r => r.mode !== 'team');
  const con = Calc.contributions(ambList, players).filter(c => c.rounds);
  const mon = Calc.monthly(list);
  const maxAbs = Math.max(1, ...mon.map(m => Math.abs(m.avg)));
  const totalHoles = Object.values(o.counts).reduce((a, b) => a + b, 0);
  const label = [f.course && (cs.find(c => c[0] === f.course) || [])[1], f.month && MONTHS[+f.month - 1], f.year].filter(Boolean).join(' · ') || 'All-time';
  if (!list.length) return `<div class="stack-v"><h1>Statistics</h1>${filters}<div class="card empty"><h3>No rounds match these filters</h3></div></div>`;
  const holeRow = e => `<tr><td>${esc(e.name)}<div class="tiny muted">Hole ${e.n} · par ${e.par}${e.si ? ' · index ' + esc(e.si) : ''}</div></td><td class="n">${fmt1(e.avg)}</td><td class="n"><b>${fmtAvgPar(e.avgDiff)}</b></td><td class="n">${e.plays}</td></tr>`;
  const nine = (x, l) => x ? `<div class="stat"><div class="k">${l}</div><div class="v">${x.score}</div><div class="s">${fmtToPar(x.toPar)} · ${esc(x.r.courseName)} · ${esc(fmtShort(x.r.date))}</div></div>` : `<div class="stat"><div class="k">${l}</div><div class="v">–</div><div class="s">No complete nine yet</div></div>`;
  return `<div class="stack-v">
    <div><h1>Statistics</h1><p class="muted small">${esc(label)} · ${o.n} round${o.n === 1 ? '' : 's'}</p></div>
    ${filters}
    <div class="stats">
      <div class="stat feature"><div class="k">Average score</div><div class="v">${fmt1(o.avg18 ?? o.avg9)}</div><div class="s">${o.avg18 != null ? '18 holes' : '9 holes'}</div></div>
      <div class="stat"><div class="k">Average vs par</div><div class="v">${fmtAvgPar(o.avgToPar)}</div></div>
      <div class="stat"><div class="k">Best round</div><div class="v">${o.best ? o.best.s.gross : '–'}</div><div class="s">${o.best ? esc(fmtToPar(o.best.s.toPar)) + ' · ' + esc(fmtShort(o.best.r.date)) : ''}</div></div>
      <div class="stat"><div class="k">Putts per 18</div><div class="v">${fmt1(o.avgPutts18)}</div></div>
      ${nine(nines.front, 'Best front nine')}${nine(nines.back, 'Best back nine')}
      <div class="stat"><div class="k">Birdies per round</div><div class="v">${fmt1(o.counts.birdie / o.n)}</div></div>
      <div class="stat"><div class="k">Pars or better</div><div class="v">${pct(o.counts.eagle + o.counts.birdie + o.counts.par, totalHoles)}%</div><div class="s">of holes</div></div>
    </div>
    <div class="card"><h2>Scoring mix</h2>
      <div class="split" style="height:18px;margin-bottom:10px">${[['eagle', 'var(--gold)'], ['birdie', 'var(--red)'], ['par', 'var(--green2)'], ['bogey', 'var(--blue)'], ['double', 'var(--ink)']].map(([k, c]) => `<span style="width:${pct(o.counts[k], totalHoles)}%;background:${c}"></span>`).join('')}</div>
      <div class="dist"><div><b>${o.counts.eagle}</b><span>Eagles</span></div><div><b>${o.counts.birdie}</b><span>Birdies</span></div><div><b>${o.counts.par}</b><span>Pars</span></div><div><b>${o.counts.bogey}</b><span>Bogeys</span></div><div><b>${o.counts.double}</b><span>Double+</span></div></div></div>
    <div class="card"><div class="row between"><h2 style="margin:0">Scoring trend</h2><span class="tiny muted">Score vs par · lower is better</span></div>
      ${list.length >= 2 ? `<svg class="chart" id="trend2" role="img" aria-label="Score to par trend"></svg><div class="legend"><span><i style="background:var(--green2);opacity:.5"></i>Each round</span>${list.length > 2 ? '<span><i style="background:var(--gold)"></i>5-round average</span>' : ''}</div>` : '<p class="small muted" style="margin-top:8px">Needs at least two rounds.</p>'}
      ${mon.length > 1 ? `<h3 style="margin:16px 0 10px">Average vs par by month</h3><div class="bars">${mon.map(m => `<div class="bar"><span>${MONTHS[+m.k.slice(5) - 1].slice(0, 3)} ${m.k.slice(0, 4)}</span><div class="tr"><div class="fill" style="width:${Math.max(3, Math.abs(m.avg) / maxAbs * 100)}%;background:${m.avg < 0 ? 'var(--red)' : 'var(--green2)'}"></div></div><b>${fmtAvgPar(m.avg)}</b></div>`).join('')}</div>` : ''}
    </div>
    ${con.length >= 2 ? `<div class="card stack-v"><h2 style="margin:0">${players.some(p => p.role === 'Father') ? 'Father vs son' : 'Player contributions'}</h2>
      ${[['Drives used', 'drives', 'teeN'], ['Approach shots used', 'appr', 'apprN'], ['Putts holed', 'putts', 'puttN']].map(([l, k, n]) => {
        const tot = con.reduce((t, c) => t + c[k], 0);
        return `<div><div class="fld-l"><span>${l}</span><span>${tot} total</span></div><div class="split">${con.map((c, i) => `<span style="width:${pct(c[k], tot)}%;background:var(--p${i + 1})"></span>`).join('')}</div>
        <div class="row between tiny" style="margin-top:4px">${con.map(c => `<span><b>${esc(c.p.name)}</b> ${c[k]} · ${pct(c[k], tot)}%</span>`).join('')}</div></div>`;
      }).join('')}
      <div class="scroll"><table class="tbl"><thead><tr><th>Player</th><th class="n">Rounds</th><th class="n">Drives / round</th><th class="n">Approach / round</th><th class="n">Putts holed / round</th></tr></thead><tbody>
        ${con.map(c => `<tr><td>${esc(c.p.name)}${c.p.role && c.p.role !== 'Guest' ? `<div class="tiny muted">${esc(c.p.role)}</div>` : ''}</td><td class="n">${c.rounds}</td><td class="n">${fmt1(c.drives / c.rounds)}</td><td class="n">${fmt1(c.appr / c.rounds)}</td><td class="n">${fmt1(c.putts / c.rounds)}</td></tr>`).join('')}
      </tbody></table></div></div>` : ''}
    ${rec.length ? `<div class="card"><h2>Team records</h2><div class="rlist">${rec.map(x => `<button class="ritem" data-act="openRound" data-id="${esc(x.r.id)}"><div class="main"><div class="t">${esc(x.label)}</div><div class="m">${esc(x.r.courseName)} · ${esc(fmtDate(x.r.date))}</div></div><div class="score"><b>${esc(x.value)}</b></div></button>`).join('')}</div></div>` : ''}
    <div class="card"><h2>By course</h2><div class="scroll"><table class="tbl stack"><thead><tr><th>Course</th><th class="n">Rounds</th><th class="n">Best</th><th class="n">Average</th><th class="n">Avg vs par</th></tr></thead><tbody>
      ${pc.map(c => `<tr><td><b>${esc(c.name)}</b>${c.holes === 9 ? ' <span class="tiny muted">9 holes</span>' : ''}</td><td class="n">${c.n}</td><td class="n">${c.best.s.gross} <span class="tiny muted">(${fmtToPar(c.best.s.toPar)}, ${esc(fmtShort(c.best.r.date))})</span></td><td class="n">${fmt1(c.avg)}</td><td class="n">${fmtAvgPar(c.avgToPar)}</td></tr>`).join('')}
    </tbody></table></div></div>
    ${diff.length ? `<div class="card"><h2>Hardest holes</h2><div class="scroll"><table class="tbl"><thead><tr><th>Hole</th><th class="n">Avg</th><th class="n">vs par</th><th class="n">Played</th></tr></thead><tbody>${hard.map(holeRow).join('')}</tbody></table></div>
      <h2 style="margin-top:18px">Easiest holes</h2><div class="scroll"><table class="tbl"><thead><tr><th>Hole</th><th class="n">Avg</th><th class="n">vs par</th><th class="n">Played</th></tr></thead><tbody>${easy.map(holeRow).join('')}</tbody></table></div>
      <p class="tiny muted" style="margin-top:8px">Ranked by average strokes over par. Holes played only once can move a lot as you play more.</p></div>` : ''}
  </div>`;
};
V.statsAfter = () => {
  const el = $('#trend2'); if (!el) return;
  const list = Calc.completed(Store.state.rounds, ui.sf);
  return trendChart(el, list.map(r => ({ v: Calc.summary(r).toPar, date: r.date, label: fmtDate(r.date) + ' ' + r.courseName })));
};

/* ---------- SETTINGS ---------- */
V.settings = () => {
  const d = ui.sub.draft;
  return `<div class="stack-v">
    <div>${backBtn('closeSettings', 'Back')}</div>
    <h1>Settings</h1>
    <div class="card stack-v"><h2 style="margin:0">Players</h2>
      ${d.players.map((p, i) => `<div class="grid2" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) auto;align-items:end">
        <label class="f">Name<input type="text" data-bind="players.${i}.name" value="${esc(p.name)}"></label>
        <label class="f">Role<select data-bind="players.${i}.role">${['Father', 'Son', 'Guest'].map(x => `<option ${p.role === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <button class="iconbtn" style="color:var(--red)" data-act="removePlayer" data-v="${i}" aria-label="Remove ${esc(p.name || 'player')}">${icon('trash', 20)}</button></div>`).join('')}
      <button class="btn" data-act="addPlayer">Add player</button>
      <p class="tiny muted">Renaming a player keeps all their past statistics. Removing one keeps their past rounds but takes them off the player list.</p>
    </div>
    <div class="card stack-v"><h2 style="margin:0">Default minimum drives</h2>
      <div class="grid2"><label class="f">18 holes<input type="number" inputmode="numeric" data-bind="minDrives18" value="${esc(d.minDrives18)}"></label><label class="f">9 holes<input type="number" inputmode="numeric" data-bind="minDrives9" value="${esc(d.minDrives9)}"></label></div></div>
    <div class="card stack-v"><h2 style="margin:0">Default team handicap rules</h2>
      <label class="f">Formula<select data-bind="hcp.method"><option value="divisor" ${d.hcp.method === 'divisor' ? 'selected' : ''}>Combined handicaps ÷ divisor</option><option value="weighted" ${d.hcp.method === 'weighted' ? 'selected' : ''}>Weighted: % of lower + % of higher</option></select></label>
      <div class="grid3"><label class="f">Divisor<input type="number" step="0.5" data-bind="hcp.divisor" value="${esc(d.hcp.divisor)}"></label><label class="f">% lower<input type="number" data-bind="hcp.low" value="${esc(d.hcp.low)}"></label><label class="f">% higher<input type="number" data-bind="hcp.high" value="${esc(d.hcp.high)}"></label></div>
      <label class="f">Rounding<select data-bind="hcp.rounding">${[['nearest', 'Nearest whole number'], ['down', 'Round down'], ['half', 'Nearest 0.5'], ['tenth', 'One decimal place']].map(([v, l]) => `<option value="${v}" ${d.hcp.rounding === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f">Maximum team handicap<input type="number" data-bind="hcp.cap" value="${esc(d.hcp.cap)}" placeholder="No limit"></label>
      <label class="f">Players usually enter<select data-bind="hcp.aType"><option value="daily" ${d.hcp.aType === 'daily' ? 'selected' : ''}>Daily handicaps</option><option value="index" ${d.hcp.aType === 'index' ? 'selected' : ''}>GA Handicaps</option></select></label>
    </div>
    ${ui.sub.err ? `<div class="err">${esc(ui.sub.err)}</div>` : ''}
    <button class="btn pri block" data-act="saveSettings">Save settings</button>
    <div class="card stack-v"><h2 style="margin:0">Using it on two phones</h2>
      <p class="small">Your rounds, courses and settings are stored in this page's own database, so they're the same on every device that opens it. To give your son access, the owner opens Share on this page in Claude and invites him as an <b>Editor</b> or <b>Contributor</b>. Each of you signs in with your own Claude account. Viewers and commenters can read but not save.</p>
      <p class="small">Scores save on your phone the moment you tap them and sync straight away. If you lose signal on the course, keep scoring: changes wait on the phone and sync when the connection returns. Keep this page open while you're offline; the page itself needs a connection to open.</p>
    </div>
    <div class="card stack-v"><h2 style="margin:0">Backup</h2><p class="small muted">Copies every course, round and setting as JSON text you can paste somewhere safe.</p><button class="btn" data-act="copyBackup">Copy backup</button></div>
  </div>`;
};
