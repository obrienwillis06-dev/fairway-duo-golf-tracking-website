/* Fairway Duo — app shell: routing, actions, events, boot */
'use strict';
const TABS = ['home', 'courses', 'play', 'history', 'stats'];
let ui = { tab: 'home', sub: null, q: '', state: '', hf: { course: '', year: '' }, sf: { course: '', year: '', month: '', holes: 'all' }, cmp: [], cmpMode: false };
let stale = false, lastKey = '', chartRO = null, modalFn = null;
const view = () => $('#view');

function viewName() {
  if (Backend.mode === 'unconfigured') return 'setupNeeded';
  if (ui.auth) return 'auth';
  const t = ui.sub && ui.sub.t; if (t === 'setup') return 'play'; return t || ui.tab;
}
function focusBusy() { const a = document.activeElement; return a && view().contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); }
function render(force) {
  renderTop();
  if (!force && focusBusy()) { stale = true; return; }
  stale = false;
  const v = viewName();
  if (!V[v]) { ui.tab = 'home'; ui.sub = null; return render(true); }
  view().innerHTML = V[v]();
  if (chartRO) { chartRO.disconnect(); chartRO = null; }
  if (V[v + 'After']) chartRO = V[v + 'After']() || null;
  const key = v + '|' + (ui.sub && ui.sub.id || '') + '|' + (ui.sub && ui.sub.i != null ? ui.sub.i : '');
  if (key !== lastKey) { if (lastKey) scrollTo(0, 0); lastKey = key; }
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === ui.tab));
  document.body.classList.toggle('noapp', v === 'auth' || v === 'setupNeeded');
  LS.set('fd.ui', { tab: ui.tab, sub: ui.sub && (ui.sub.t === 'score' || ui.sub.t === 'round' || ui.sub.t === 'course') ? ui.sub : null, sf: ui.sf, hf: ui.hf });
}
function renderTop() {
  const st = Backend.mode === 'unconfigured' ? { cls: 'offline', text: 'Not set up' } : ui.auth ? { cls: navigator.onLine === false ? 'offline' : '', text: navigator.onLine === false ? 'Offline' : 'Signed out' } : Store.status();
  const el = $('#sync'); el.className = 'sync ' + st.cls; el.querySelector('span').textContent = st.text;
  let msg = '';
  if (ui.auth || Backend.mode === 'unconfigured') msg = '';
  else if (Store.st.db === 'none') msg = Backend.mode === 'supabase' ? 'Not connected to the database. Anything you enter stays on this phone and syncs when the connection returns.' : 'Not connected to the shared database (you may be signed out of Claude). Anything you enter stays on this phone and syncs when you open the page signed in.';
  else if (Store.st.error) msg = Store.st.error;
  else if (Store.st.slow) msg = "Can't reach the database yet. Showing the copy saved on this phone; new scores will sync when the connection returns.";
  const b = $('#banner'); b.hidden = !msg; b.textContent = msg;
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => el.hidden = true, 2200); }
function confirmBox(title, msg, ok, fn) {
  modalFn = fn;
  $('#modal').innerHTML = `<div class="modal" data-act="modalBg"><div class="box" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">${esc(title)}</h2><p class="small">${esc(msg)}</p><div class="grid2"><button class="btn" data-act="modalClose">Cancel</button><button class="btn pri" data-act="modalOk" style="background:var(--red);border-color:var(--red)">${esc(ok)}</button></div></div></div>`;
  $('#modal [data-act=modalClose]').focus();
}
function closeModal() { $('#modal').innerHTML = ''; modalFn = null; }
function go(tab, sub = null) { ui.tab = tab; ui.sub = sub; if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab); render(true); }
function setPath(obj, path, val) { const k = path.split('.'); let o = obj; for (let i = 0; i < k.length - 1; i++) o = o[k[i]]; o[k[k.length - 1]] = val; }
function holeIndexToResume(r) { const i = (r.holeInfo || []).findIndex(h => { const x = Calc.hole(r, h.n); return !x || !(x.strokes > 0); }); return i < 0 ? r.holeInfo.length - 1 : i; }

function writeHole(r, n, hole, delay = 400) {
  Store.update('rounds/' + r.id, { holes: { ['h' + n]: hole }, updatedAt: Date.now() }, delay);
}
function curHole() {
  const r = getRound(ui.sub.id); if (!r) return {};
  const h = r.holeInfo[Math.max(0, Math.min(ui.sub.i || 0, r.holeInfo.length - 1))];
  return { r, h, x: { ...Calc.emptyHole(), ...(Calc.hole(r, h.n) || {}) } };
}

const ACT = {
  modalBg(el, e) { if (e.target === el) closeModal(); },
  modalClose() { closeModal(); },
  modalOk() { const f = modalFn; closeModal(); if (f) f(); },
  newRound() { go('play', { t: 'setup', draft: newSetupDraft() }); },
  toTabRoot() { ui.sub = null; render(true); },
  openSettings() {
    if (ui.auth || Backend.mode === 'unconfigured') return;
    const s = settings();
    const starter = Backend.mode === 'supabase' ? [] : [{ id: uid(), name: '', role: 'Father' }, { id: uid(), name: '', role: 'Son' }];
    ui.sub = { t: 'settings', draft: clone({ players: s.players.length ? s.players : starter, minDrives18: s.minDrives18, minDrives9: s.minDrives9, hcp: s.hcp }) };
    ui.prof = null; ui.profErr = '';
    if (Backend.mode === 'supabase') loadTeamInfo();
    render(true);
  },
  closeSettings() { ui.sub = null; render(true); },
  addPlayer() { ui.sub.dirty = true; ui.sub.draft.players.push({ id: uid(), name: '', role: 'Guest' }); render(true); },
  removePlayer(el) { ui.sub.dirty = true; ui.sub.draft.players.splice(+el.dataset.v, 1); render(true); },
  saveSettings() {
    const d = ui.sub.draft;
    if (d.players.some(p => !p.name.trim())) { ui.sub.err = 'Give every player a name, or remove the empty row.'; return render(true); }
    if (d.players.filter(p => p.role === 'Father').length > 1 || d.players.filter(p => p.role === 'Son').length > 1) { ui.sub.err = 'Only one player can be Father and one can be Son. Use Guest for anyone else.'; return render(true); }
    const num = (v, def) => v === '' || isNaN(+v) ? def : +v;
    const h = d.hcp;
    const cur = Store.state.settings || {};
    Store.set('settings/app', { ...cur, players: d.players.map(p => ({ id: p.id, name: p.name.trim(), role: p.role, ...(p.userId ? { userId: p.userId } : {}) })), minDrives18: num(d.minDrives18, 6), minDrives9: num(d.minDrives9, 3),
      hcp: { aType: h.aType, method: h.method, divisor: num(h.divisor, 4), low: num(h.low, 35), high: num(h.high, 15), rounding: h.rounding, cap: h.cap === '' || h.cap == null ? '' : num(h.cap, ''), halve: !!h.halve, apply93: h.apply93 !== false }, updatedAt: Date.now() });
    ui.sub = null; toast('Settings saved'); render(true);
  },
  async copyBackup() {
    try { await navigator.clipboard.writeText(JSON.stringify({ exported: new Date().toISOString(), courses: Store.state.courses, rounds: Store.state.rounds, settings: Store.state.settings }, null, 1)); toast('Backup copied'); }
    catch { toast('Copying was blocked by the browser'); }
  },

  /* courses */
  stateFilter(el) { ui.state = el.dataset.v; render(true); },
  openCourse(el) { ui.sub = { t: 'course', id: el.dataset.id, tee: 0 }; render(true); },
  courseTee(el) { ui.sub.tee = +el.dataset.v; render(true); },
  addCourse() {
    const ret = { tab: ui.tab, sub: ui.sub };
    const name = ui.tab === 'courses' ? ui.q.trim() : '';
    if (ui.tab !== 'courses') { ui.tab = 'courses'; history.replaceState(null, '', '#courses'); }
    ui.sub = { t: 'courseEdit', ret, draft: { isNew: true, id: uid(), name, location: '', state: '', holes: 18, source: '', tees: [blankTee(18)] } };
    render(true);
  },
  editCourse(el) {
    const c = clone(getCourse(el.dataset.id)); if (!c) return;
    c.tees = (c.tees || []).map(t => ({ ...t, cr: t.cr ?? '', slope: t.slope ?? '', holes: t.holes.map(h => ({ par: h.par ?? '', m: h.m ?? '', si: h.si ?? '' })) }));
    ui.sub = { t: 'courseEdit', ret: { tab: 'courses', sub: { t: 'course', id: c.id, tee: 0 } }, draft: { ...c, holes: +c.holes, source: c.source || '', location: c.location || '', state: c.state || '', isNew: false } };
    render(true);
  },
  cancelCourse() { const r = ui.sub.ret; if (r && r.tab !== 'courses') go(r.tab, r.sub); else { ui.sub = r && r.sub && r.sub.t === 'course' ? r.sub : null; render(true); } },
  courseHoles(el) {
    const n = +el.dataset.v, d = ui.sub.draft; d.holes = n;
    d.tees.forEach(t => { if (t.holes.length > n) t.holes = t.holes.slice(0, n); while (t.holes.length < n) t.holes.push({ par: '', m: '', si: '' }); });
    render(true);
  },
  addTee() { const d = ui.sub.draft; const used = d.tees.map(t => t.colour); const c = Object.keys(TEE_COLOURS).find(x => !used.includes(x)) || 'White'; d.tees.push(blankTee(d.holes, c)); render(true); },
  removeTee(el) { const d = ui.sub.draft; const t = d.tees[+el.dataset.v]; confirmBox('Remove these tees?', `${t.name || t.colour} tees and their hole details will be removed from this course when you save.`, 'Remove', () => { d.tees.splice(+el.dataset.v, 1); render(true); }); },
  copyTee(el) { const d = ui.sub.draft; const to = d.tees[+el.dataset.v], from = d.tees[+el.dataset.from]; to.holes = to.holes.map((h, i) => ({ ...h, par: from.holes[i].par, si: from.holes[i].si })); render(true); },
  saveCourse() {
    const d = ui.sub.draft; const err = validateCourse(d);
    if (err) { ui.sub.err = err; return render(true); }
    const n = v => v === '' || v == null ? null : +v;
    const old = getCourse(d.id);
    const doc = { id: d.id, ...(d.dirId ? { dirId: d.dirId } : {}), name: d.name.trim(), location: d.location.trim(), state: d.state, holes: d.holes, source: (d.source || '').trim(),
      tees: d.tees.map(t => ({ id: t.id || uid(), name: (t.name || '').trim(), colour: t.colour, cr: n(t.cr), slope: n(t.slope), holes: t.holes.map(h => ({ par: +h.par, m: n(h.m), si: n(h.si) })) })),
      createdAt: old && old.createdAt || Date.now(), updatedAt: Date.now() };
    Store.set('courses/' + d.id, doc);
    toast('Course saved');
    const ret = ui.sub.ret;
    if (ret && ret.sub && (ret.sub.t === 'setup' || ret.sub.t === 'past')) { const sd = ret.sub.draft; sd.courseId = d.id; sd.dirId = ''; sd.teeId = doc.tees[0].id; sd.part = 'all'; ret.sub.err = ''; go(ret.tab, ret.sub); }
    else if (ret && ret.tab === 'play') { const sd = newSetupDraft(); sd.courseId = d.id; sd.teeId = doc.tees[0].id; go('play', { t: 'setup', draft: sd }); }
    else { ui.sub = { t: 'course', id: d.id, tee: 0 }; render(true); }
  },
  deleteCourse(el) {
    const c = getCourse(el.dataset.id); if (!c) return;
    confirmBox('Delete this course?', `${c.name} will be removed from your library for both of you. Saved rounds keep their own copy of the scorecard.`, 'Delete course', () => { Store.del('courses/' + c.id); ui.sub = null; toast('Course deleted'); render(true); });
  },
  playCourse(el) { go('play', { t: 'setup', draft: newSetupDraft(el.dataset.id) }); },

  /* setup */
  pick(el) { const d = ui.sub.draft; d[el.dataset.f] = el.dataset.v; render(true); },
  pickHcp(el) { ui.sub.draft.hcp[el.dataset.f] = el.dataset.v; render(true); },
  startRound() {
    const d = ui.sub.draft; const set = settings();
    const c = getCourse(d.courseId); const t = c && (c.tees || []).find(x => x.id === d.teeId);
    const p1 = set.players.find(p => p.id === d.p1), p2 = set.players.find(p => p.id === d.p2);
    const err = !c ? 'Choose a course.' : !t ? 'Choose the tees you are playing.' : !p1 || !p2 ? 'Choose both players.' : p1.id === p2.id ? 'Choose two different players.' : !d.date ? 'Choose the date.' : '';
    if (err) { ui.sub.err = err; return render(true); }
    let info = t.holes.map((h, i) => ({ n: i + 1, par: +h.par, m: h.m || null, si: h.si || null }));
    if (+c.holes === 18 && d.part === 'front') info = info.slice(0, 9);
    if (+c.holes === 18 && d.part === 'back') info = info.slice(9);
    const players = [p1, p2].map(p => ({ id: p.id, name: p.name, role: p.role }));
    const n = info.length;
    const minDef = n === 9 ? set.minDrives9 : set.minDrives18;
    let handicap = { enabled: false };
    if (d.hcpOn) {
      const res = Calc.teamHcp(d.hcp, t, n);
      const team = d.hcp.override !== '' && !isNaN(+d.hcp.override) ? +d.hcp.override : res.team;
      if (team == null) { ui.sub.err = 'Enter both handicaps, or type the team handicap to use, or turn the team handicap off.'; return render(true); }
      handicap = { enabled: true, team, a: d.hcp.a, b: d.hcp.b, da: res.da, db: res.db, aType: d.hcp.aType, method: d.hcp.method, divisor: +d.hcp.divisor || 4, low: +d.hcp.low || 0, high: +d.hcp.high || 0, rounding: d.hcp.rounding, cap: d.hcp.cap, manual: d.hcp.override !== '' };
    }
    const id = uid(), now = Date.now();
    const round = { id, status: 'in_progress', mode: d.mode, date: d.date, createdAt: now, updatedAt: now,
      courseId: c.id, courseName: c.name, courseLocation: [c.location, c.state].filter(Boolean).join(', '), teeId: t.id, teeName: t.name || t.colour, teeColour: t.colour, courseRating: t.cr ?? null, slope: t.slope ?? null,
      part: d.part, holeInfo: info, players,
      minDrives: { enabled: d.mode === 'ambrose2' && d.minOn, counts: { [p1.id]: +(d.min.p1 ?? minDef) || 0, [p2.id]: +(d.min.p2 ?? minDef) || 0 } },
      handicap, holes: {}, notes: '' };
    Store.set('rounds/' + id, round);
    ui.sub = { t: 'score', id, i: 0 }; render(true);
  },

  /* scorecard */
  resume(el) { const r = getRound(el.dataset.id); if (!r) return; go('play', { t: 'score', id: r.id, i: holeIndexToResume(r) }); },
  editScores(el) { ui.sub = { t: 'score', id: el.dataset.id, i: 0 }; render(true); },
  hs(el) {
    const { r, h, x } = curHole(); if (!r) return;
    const f = el.dataset.f; let v = el.dataset.v;
    if (f === 'strokes' || f === 'putts') v = +v;
    x[f] = x[f] === v ? null : v;
    if (f === 'putts' && !(x.putts > 0)) x.puttBy = null;
    writeHole(r, h.n, x); render(true);
  },
  strokeStep(el) { const { r, h, x } = curHole(); if (!r) return; x.strokes = Math.max(1, (x.strokes || 0) + +el.dataset.v); writeHole(r, h.n, x); render(true); },
  pen(el) { const { r, h, x } = curHole(); if (!r) return; x.pen = Math.max(0, (x.pen || 0) + +el.dataset.v); writeHole(r, h.n, x); render(true); },
  go(el) { const v = +el.dataset.v; if (v < 0) return; ui.sub.i = v; Store.scheduleFlush(0); render(true); },
  review() { ui.sub = { t: 'review', id: ui.sub.id, ret: ui.sub.i }; render(true); },
  backToCard() { ui.sub = { t: 'score', id: ui.sub.id, i: ui.sub.ret ?? 0 }; render(true); },
  finishRound() {
    const r = getRound(ui.sub.id); if (!r || missingHoles(r).length) return;
    const s = Calc.summary(r);
    Store.update('rounds/' + r.id, { status: 'complete', completedAt: Date.now(), updatedAt: Date.now(), totals: { gross: s.gross, toPar: s.toPar, net: s.net, front: s.frontN ? s.front : null, back: s.backN ? s.back : null } });
    toast('Round saved'); go('history', { t: 'round', id: r.id });
  },
  openRound(el) { ui.sub = { t: 'round', id: el.dataset.id }; render(true); },
  openRoundCur() { ui.sub = { t: 'round', id: ui.sub.id }; render(true); },
  editDetails(el) { ui.sub = { t: 'review', id: el.dataset.id, ret: 0 }; render(true); },
  deleteRound(el) {
    const r = getRound(el.dataset.id); if (!r) return;
    confirmBox(r.status === 'complete' ? 'Delete this round?' : 'Delete this unfinished round?', `${r.courseName}, ${fmtDate(r.date)}. This removes it for both of you and can't be undone.`, 'Delete round', () => {
      Store.del('rounds/' + r.id); if (ui.sub && ui.sub.id === r.id) ui.sub = null; toast('Round deleted'); render(true);
    });
  },

  /* history / compare */
  cmpMode() { ui.cmpMode = !ui.cmpMode; ui.cmp = []; render(true); },
  cmpPick(el) { const id = el.dataset.id; ui.cmp = ui.cmp.includes(id) ? ui.cmp.filter(x => x !== id) : [...ui.cmp, id].slice(-2); render(true); },
  doCompare() { if (ui.cmp.length !== 2) return; const [a, b] = ui.cmp.map(getRound).sort((x, y) => (x.date || '').localeCompare(y.date || '')); ui.cmpMode = false; ui.cmp = []; ui.sub = { t: 'compare', a: a.id, b: b.id }; render(true); },
  compareFrom(el) { ui.cmpMode = true; ui.cmp = [el.dataset.id]; go('history'); },

  /* courses: favourites and directory */
  toggleFav(el) { const id = el.dataset.id, f = favourites(); saveSettingsPatch({ favourites: f.includes(id) ? f.filter(x => x !== id) : [...f, id] }); render(true); },
  openDir(el) { ui.sub = { t: 'dirCourse', id: el.dataset.dir, tee: 0 }; render(true); },
  saveDir(el) {
    const dd = Dir.get(el.dataset.dir); if (!dd) return;
    if (dd.tees && dd.tees.length) { const doc = dirToCourseDoc(dd); Store.set('courses/' + doc.id, doc); toast('Saved to your courses'); ui.sub = { t: 'course', id: doc.id, tee: 0 }; return render(true); }
    ui.sub = { t: 'courseEdit', ret: { tab: 'courses', sub: null }, draft: dirDraft(dd) }; render(true);
  },
  hideInstall() { LS.set('fd.installHidden', true); render(true); },
  statsFmt(el) { ui.sf = { ...ui.sf, fmt: el.dataset.v, course: '' }; render(true); },
  editGrid(el) {
    const r = getRound(el.dataset.id); if (!r) return;
    const rows = r.players.map(p => ({ key: p.id, label: p.name })), vals = {}, putts = {};
    rows.forEach(row => { const d = (r.indiv || {})[row.key] || {}; vals[row.key] = {}; putts[row.key] = {}; r.holeInfo.forEach(h => { const v = d.holes && d.holes['h' + h.n], pt = d.putts && d.putts['h' + h.n]; if (v != null) vals[row.key][h.n] = String(v); if (pt != null) putts[row.key][h.n] = String(pt); }); });
    ui.sub = { t: 'grid', back: { t: 'round', id: r.id }, grid: { base: clone(r), rows, vals, putts, scan: null, map: {} } }; render(true);
  },
  showImport() { ui.sub.importOpen = !ui.sub.importOpen; ui.sub.importMsg = ''; render(true); },
  doImport() {
    const sub = ui.sub, txt = ($('#importText') || {}).value || '';
    const ok = id => /^[A-Za-z0-9_.~:@+-]{1,120}$/.test(id);
    let j; try { j = JSON.parse(txt); } catch { sub.importMsg = "That isn't backup text. Copy it again with Copy backup."; sub.importErr = true; return render(true); }
    if (!j || typeof j !== 'object' || (!j.courses && !j.rounds)) { sub.importMsg = 'No courses or rounds found in that text.'; sub.importErr = true; return render(true); }
    let nc = 0, nr = 0;
    for (const [id, c] of Object.entries(j.courses || {})) if (ok(id) && c && typeof c === 'object' && Array.isArray(c.tees)) { Store.set('courses/' + id, { ...c, id }); nc++; }
    for (const [id, r] of Object.entries(j.rounds || {})) if (ok(id) && r && typeof r === 'object' && (r.holeInfo || r.holesN)) { Store.set('rounds/' + id, { ...r, id }); nr++; }
    if (j.settings && Array.isArray(j.settings.players)) {
      const cur = clone(Store.state.settings) || { players: [] };
      const have = new Set((cur.players || []).map(p => p.id));
      const players = [...(cur.players || []), ...j.settings.players.filter(p => p && ok(p.id) && !have.has(p.id)).map(p => ({ id: p.id, name: String(p.name || 'Player'), role: ['Father', 'Son'].includes(p.role) && !(cur.players || []).some(q => q.role === p.role) ? p.role : 'Guest' }))];
      Store.set('settings/app', { ...j.settings, ...cur, players, favourites: [...new Set([...(cur.favourites || []), ...(j.settings.favourites || [])])], updatedAt: Date.now() });
    }
    sub.importMsg = `Imported ${nr} round${nr === 1 ? '' : 's'} and ${nc} course${nc === 1 ? '' : 's'}. They sync to your partner's phone automatically.`; sub.importErr = false;
    const s = settings(); sub.draft.players = clone(s.players);
    render(true);
  }
};
Object.assign(ACT, AUTH_ACT, PAST_ACT);

/* hole notes and round fields save as you type (coalesced into one write per pause) */
const INPUT = {
  courseQuery(el) { ui.q = el.value; $('#clist').innerHTML = courseListHtml(); },
  holeNote(el) { const { r, h, x } = curHole(); if (!r) return; x.note = el.value; writeHole(r, h.n, x, 900); },
  roundNotes(el) { Store.update('rounds/' + ui.sub.id, { notes: el.value, updatedAt: Date.now() }, 900); },
  roundHcp(el) { const v = el.value.trim(); Store.update('rounds/' + ui.sub.id, { handicap: v === '' || isNaN(+v) ? { enabled: false, team: null } : { enabled: true, team: +v, manual: true }, updatedAt: Date.now() }, 900); },
  roundDate(el) { if (el.value && el.value <= todayStr()) Store.update('rounds/' + ui.sub.id, { date: el.value, updatedAt: Date.now() }, 300); },
  pickerQuery(el) { ui.picker.q = el.value; refreshPicker(); },
  quickField(el) { const v = el.value.trim(); if (v !== '' && (isNaN(+v) || +v < 1 || +v > 250)) return; Store.update('rounds/' + ui.sub.id, { quick: { [el.dataset.f]: v === '' ? null : +v }, updatedAt: Date.now() }, 900); },
  indivGross(el) { const v = el.value.trim(); if (v !== '' && (isNaN(+v) || +v < 1 || +v > 250)) return; Store.update('rounds/' + ui.sub.id, { indiv: { [el.dataset.pid]: { gross: v === '' ? null : +v } }, updatedAt: Date.now() }, 900); },
  parTotal(el) { const v = el.value.trim(); if (v !== '' && (isNaN(+v) || +v < 27 || +v > 108)) return; Store.update('rounds/' + ui.sub.id, { parTotal: v === '' ? null : +v, updatedAt: Date.now() }, 900); }
};

function onBind(el, isChange) {
  const d = ui.sub && ui.sub.draft; if (!d) return;
  const path = el.dataset.bind;
  const val = el.type === 'checkbox' ? el.checked : el.value;
  if (ui.sub.t === 'settings') ui.sub.dirty = true;
  setPath(d, path, val);
  if (ui.sub.t === 'setup' && path === 'courseId' && isChange) { const c = getCourse(val); d.teeId = c && c.tees[0] ? c.tees[0].id : ''; d.part = 'all'; }
  if (ui.sub.t === 'setup' && (path === 'p1' || path === 'p2' || path === 'part')) d.min = {};
  if (isChange && el.dataset.re) return render(true);
  if (el.dataset.live && ui.sub.t === 'setup') { const o = $('#hcpOut'); if (o) o.innerHTML = hcpOutHtml(d); }
  if (ui.sub.t === 'courseEdit') { const m = path.match(/^tees\.(\d+)\.holes/); if (m) { const o = $('#teeTot' + m[1]); if (o) o.textContent = teeTotals(d.tees[+m[1]]); } }
}

function boot(saved) {
  const s = saved && saved.ui ? saved.ui : null;
  const ls = LS.get('fd.ui', null);
  if (s) ui = { ...ui, ...s };
  else if (ls) { ui.sf = { ...ui.sf, ...(ls.sf || {}) }; ui.hf = { ...ui.hf, ...(ls.hf || {}) }; ui.tab = ls.tab || 'home'; ui.sub = ls.sub || null; }
  const h = location.hash.slice(1);
  if (TABS.includes(h) && h !== ui.tab) { ui.tab = h; ui.sub = null; }
  if (!TABS.includes(ui.tab)) ui.tab = 'home';

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act] && !el.disabled) { if (el.tagName === 'A') e.preventDefault(); ACT[el.dataset.act](el, e); }
  });
  document.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); const t = a.dataset.tab;
    if (t === 'play' && ui.tab === 'play' && ui.sub && ui.sub.t === 'score') { ui.sub = null; return render(true); }
    go(t, null);
  }));
  addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== ui.tab) { ui.tab = t; ui.sub = null; render(true); } });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.grid || el.dataset.gridp) {
      const g = ui.sub && ui.sub.grid; if (!g) return;
      const [key, n] = (el.dataset.grid || el.dataset.gridp).split(':');
      (el.dataset.grid ? g.vals : g.putts)[key][n] = el.value;
      const t = $('#gt-' + CSS.escape(key)); if (t && el.dataset.grid) t.textContent = g.base.holeInfo.reduce((s, h) => s + (+g.vals[key][h.n] || 0), 0) || '–';
      return;
    }
    if (el.dataset.input && INPUT[el.dataset.input] && el.type !== 'date') INPUT[el.dataset.input](el);
    else if (el.dataset.bind && el.tagName !== 'SELECT' && el.type !== 'checkbox') onBind(el, false);
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.scan) return onScanFile(el);
    if (el.dataset.scanmap != null) { const g = ui.sub.grid; g.map[el.dataset.scanmap] = el.value; applyScan(g); return render(true); }
    if (el.dataset.input === 'roundDate') INPUT.roundDate(el);
    else if (el.dataset.bind) onBind(el, true);
    else if (el.dataset.hf != null) { ui.hf[el.dataset.hf] = el.value; render(true); }
    else if (el.dataset.sf != null) { ui.sf[el.dataset.sf] = el.value; render(true); }
  });
  document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (f) { e.preventDefault(); onAuthForm(f); } });
  document.addEventListener('focusout', () => { if (stale) setTimeout(() => { if (stale && !focusBusy()) render(); }, 700); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').innerHTML) closeModal(); });
  window.claude?.hot?.snapshot?.(() => ({ ui }));

  Store.on(() => render());
  if (Backend.mode === 'artifact') { Store.init(''); render(true); Store.connect(() => claude.use('db')); }
  else if (Backend.mode === 'supabase') { bootSupabase(); registerSW(); }
  else { render(true); registerSW(); }
}
function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https:|^http:\/\/(localhost|127\.0\.0\.1)/.test(location.href)) return;
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
{
  const h = window.claude?.hot;
  if (h && h.ready) h.ready(boot); else boot(h && h.data || null);
}
