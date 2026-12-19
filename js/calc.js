/* Fairway Duo — scoring and statistics. Everything here is derived from saved rounds; nothing is made up. */
'use strict';
const Calc = {
  hole(r, n) { return (r.holes || {})['h' + n] || null; },
  cls(diff) { return diff <= -2 ? 'eagle' : diff === -1 ? 'birdie' : diff === 0 ? 'par' : diff === 1 ? 'bogey' : 'double'; },
  emptyHole() { return { strokes: null, tee: null, approach: null, putts: null, puttBy: null, pen: 0, note: '' }; },

  nHoles(r) { return (r.holeInfo || []).length || +r.holesN || 0; },
  meanNN(a) { const b = a.filter(x => x != null && !isNaN(x)); return b.length ? b.reduce((t, x) => t + x, 0) / b.length : null; },
  halves(r) {
    const info = r.holeInfo || [], n = Calc.nHoles(r);
    if (info.length) return { f: info.filter(h => h.n <= 9).length, b: info.filter(h => h.n > 9).length };
    if (n === 18) return { f: 9, b: 9 };
    return r.part === 'back' ? { f: 0, b: 9 } : { f: 9, b: 0 };
  },
  hcpOf(r) { const hc = r.handicap; return hc && hc.enabled && hc.team !== '' && hc.team != null && !isNaN(+hc.team) ? +hc.team : null; },
  parTotal(r) { const info = r.holeInfo || []; return info.length ? info.reduce((t, h) => t + h.par, 0) : (r.parTotal ? +r.parTotal : null); },

  /* Rounds entered from memory with only a total (and optionally nine-hole totals) */
  quickSummary(r) {
    const info = r.holeInfo || [], n = Calc.nHoles(r), hv = Calc.halves(r), q = r.quick || {};
    const num = v => v === '' || v == null || isNaN(+v) ? null : +v;
    const gross = num(q.gross), totalPar = Calc.parTotal(r);
    const fp = info.filter(h => h.n <= 9).reduce((t, h) => t + h.par, 0) || null, bp = info.filter(h => h.n > 9).reduce((t, h) => t + h.par, 0) || null;
    const front = num(q.front), back = num(q.back);
    const hcp = Calc.hcpOf(r);
    return { quick: true, played: n, total: n, gross, par: totalPar, totalPar, toPar: gross != null && totalPar ? gross - totalPar : null,
      front: front || 0, back: back || 0, frontN: front != null ? hv.f : 0, backN: back != null ? hv.b : 0, frontPar: fp || 0, backPar: bp || 0, frontTotal: hv.f, backTotal: hv.b,
      frontFull: front != null && hv.f === 9 && !!fp, backFull: back != null && hv.b === 9 && !!bp,
      counts: { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 }, putts: 0, puttsN: 0, pens: 0, drives: {}, approaches: {}, puttsHoled: {}, teeN: 0, apprN: 0, puttByN: 0,
      bestStreak: 0, complete: gross != null, puttsAll: false, hcp, net: hcp != null && gross != null ? Math.round((gross - hcp) * 10) / 10 : null };
  },

  /* One player's score in an individual stroke-play round */
  indiv(r, pid) {
    const d = (r.indiv || {})[pid] || {};
    const info = r.holeInfo || [], n = Calc.nHoles(r), totalPar = Calc.parTotal(r);
    const s = { played: 0, gross: null, toPar: null, counts: { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 }, putts: 0, puttsN: 0, total: n, quick: r.entry === 'quick' };
    if (r.entry === 'quick') { s.gross = d.gross === '' || d.gross == null ? null : +d.gross; s.played = n; }
    else {
      let g = 0, par = 0;
      for (const h of info) {
        const v = d.holes && d.holes['h' + h.n]; if (!(v > 0)) continue;
        s.played++; g += v; par += h.par; s.counts[Calc.cls(v - h.par)]++;
        const pt = d.putts && d.putts['h' + h.n]; if (pt != null) { s.putts += pt; s.puttsN++; }
      }
      if (s.played) { s.gross = g; s.toPar = g - par; }
      s.complete = s.played === info.length && info.length > 0;
      return s;
    }
    s.toPar = s.gross != null && totalPar ? s.gross - totalPar : null;
    s.complete = s.gross != null;
    return s;
  },

  summary(r) {
    if (r.mode === 'stroke') {
      const ps = (r.players || []).map(p => ({ p, s: Calc.indiv(r, p.id) }));
      const z = Calc.quickSummary({ ...r, quick: {} });
      return { ...z, stroke: true, quick: r.entry === 'quick', players: ps, gross: null, toPar: null, complete: ps.every(x => x.s.complete), hcp: null, net: null };
    }
    if (r.entry === 'quick') return Calc.quickSummary(r);
    const info = r.holeInfo || [];
    const s = { played: 0, gross: 0, par: 0, front: 0, back: 0, frontPar: 0, backPar: 0, frontN: 0, backN: 0, frontTotal: 0, backTotal: 0,
      counts: { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 }, putts: 0, puttsN: 0, pens: 0,
      drives: {}, approaches: {}, puttsHoled: {}, teeN: 0, apprN: 0, puttByN: 0, total: info.length, bestStreak: 0, totalPar: 0 };
    let streak = 0;
    for (const h of info) {
      s.totalPar += h.par;
      if (h.n <= 9) s.frontTotal++; else s.backTotal++;
      const x = Calc.hole(r, h.n);
      if (!x || !(x.strokes > 0)) { streak = 0; continue; }
      s.played++; s.gross += x.strokes; s.par += h.par;
      const d = x.strokes - h.par;
      s.counts[Calc.cls(d)]++;
      if (h.n <= 9) { s.front += x.strokes; s.frontPar += h.par; s.frontN++; } else { s.back += x.strokes; s.backPar += h.par; s.backN++; }
      if (x.putts != null) { s.putts += x.putts; s.puttsN++; }
      s.pens += x.pen || 0;
      if (x.tee) { s.drives[x.tee] = (s.drives[x.tee] || 0) + 1; s.teeN++; }
      if (x.approach && x.approach !== 'na') { s.approaches[x.approach] = (s.approaches[x.approach] || 0) + 1; s.apprN++; }
      if (x.puttBy && x.putts > 0) { s.puttsHoled[x.puttBy] = (s.puttsHoled[x.puttBy] || 0) + 1; s.puttByN++; }
      if (d <= 0) { streak++; if (streak > s.bestStreak) s.bestStreak = streak; } else streak = 0;
    }
    s.toPar = s.played ? s.gross - s.par : null;
    s.complete = info.length > 0 && s.played === info.length;
    s.frontFull = s.frontTotal === 9 && s.frontN === 9;
    s.backFull = s.backTotal === 9 && s.backN === 9;
    const hc = r.handicap;
    s.hcp = hc && hc.enabled && hc.team !== '' && hc.team != null && !isNaN(+hc.team) ? +hc.team : null;
    s.net = s.hcp != null && s.played ? Math.round((s.gross - s.hcp) * 10) / 10 : null;
    s.puttsAll = s.puttsN === s.played && s.played > 0;
    return s;
  },

  /* Minimum-drive progress for each player during a round */
  driveProgress(r) {
    const info = r.holeInfo || [];
    const md = r.minDrives;
    if (!md || !md.enabled) return null;
    const s = Calc.summary(r);
    let remaining = 0;
    for (const h of info) { const x = Calc.hole(r, h.n); if (!x || !x.tee) remaining++; }
    return (r.players || []).map(p => {
      const need = +(md.counts && md.counts[p.id]) || 0;
      const used = s.drives[p.id] || 0;
      const short = Math.max(0, need - used);
      let state = 'ok', msg = 'Requirement met';
      if (short > 0) {
        if (short > remaining) { state = 'bad'; msg = `Short by ${short - remaining}: only ${remaining} hole${remaining === 1 ? '' : 's'} left`; }
        else if (short === remaining) { state = 'bad'; msg = `Must use every remaining drive (${short})`; }
        else if (short >= remaining - 2) { state = 'warn'; msg = `Needs ${short} more in the last ${remaining} holes`; }
        else { state = 'track'; msg = `${short} more needed · ${remaining} holes left`; }
      }
      return { p, need, used, short, remaining, state, msg };
    });
  },

  /* Team handicap calculator */
  teamHcp(h, tee, holesPlayed) {
    const num = v => v === '' || v == null || isNaN(+v) ? null : +v;
    let a = num(h.a), b = num(h.b);
    const canConvert = tee && num(tee.slope) && num(tee.cr);
    const teePar = tee ? (tee.holes || []).reduce((t, x) => t + (+x.par || 0), 0) : 0;
    const conv = v => {
      if (v == null) return null;
      if (h.aType !== 'index') return v;
      if (!canConvert) return null;
      const daily = (v * +tee.slope / 113 + (+tee.cr - teePar)) * (h.apply93 ? 0.93 : 1);
      return Math.round(daily);
    };
    const da = conv(a), db = conv(b);
    if (da == null || db == null) return { da, db, team: null, canConvert };
    let t;
    if (h.method === 'weighted') { const lo = Math.min(da, db), hi = Math.max(da, db); t = (lo * (+h.low || 0) + hi * (+h.high || 0)) / 100; }
    else t = (da + db) / (+h.divisor || 4);
    if (h.halve && holesPlayed === 9) t = t / 2;
    if (h.rounding === 'down') t = Math.floor(t);
    else if (h.rounding === 'tenth') t = Math.round(t * 10) / 10;
    else if (h.rounding === 'half') t = Math.round(t * 2) / 2;
    else t = Math.round(t);
    const cap = num(h.cap);
    if (cap != null && t > cap) t = cap;
    return { da, db, team: t, canConvert };
  },

  /* Filters over completed rounds */
  completed(rounds, f = {}) {
    return Object.entries(rounds || {}).map(([id, r]) => ({ ...r, id: r.id || id }))
      .filter(r => r.status === 'complete')
      .filter(r => f.fmt === 'stroke' ? r.mode === 'stroke' : r.mode !== 'stroke')
      .filter(r => !f.course || r.courseId === f.course)
      .filter(r => !f.year || (r.date || '').slice(0, 4) === f.year)
      .filter(r => !f.month || (r.date || '').slice(5, 7) === f.month)
      .filter(r => !f.holes || f.holes === 'all' || String(Calc.nHoles(r)) === f.holes)
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.completedAt || 0) - (b.completedAt || 0));
  },
  mean(a) { return a.length ? a.reduce((t, x) => t + x, 0) / a.length : null; },

  overview(list) {
    const rows = list.map(r => ({ r, s: Calc.summary(r) }));
    const h18 = rows.filter(x => Calc.nHoles(x.r) === 18), h9 = rows.filter(x => Calc.nHoles(x.r) === 9);
    const counts = { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 };
    rows.forEach(x => { for (const k in counts) counts[k] += x.s.counts[k]; });
    const byBest = (a, b) => a.s.gross - b.s.gross || (a.s.toPar ?? 99) - (b.s.toPar ?? 99);
    const best18 = h18.filter(x => x.s.gross != null).sort(byBest)[0] || null;
    const best9 = h9.filter(x => x.s.gross != null).sort(byBest)[0] || null;
    const nets = rows.filter(x => x.s.net != null).sort((a, b) => a.s.net - b.s.net);
    return {
      n: rows.length, n18: h18.length, n9: h9.length, detailed: rows.filter(x => !x.s.quick).length,
      avg18: Calc.meanNN(h18.map(x => x.s.gross)), avg9: Calc.meanNN(h9.map(x => x.s.gross)),
      avgToPar: Calc.meanNN(rows.map(x => x.s.toPar)),
      avgPutts18: Calc.mean(h18.filter(x => x.s.puttsAll).map(x => x.s.putts)),
      best: best18 || best9, best18, best9, bestNet: nets[0] || null, counts, rows
    };
  },

  perCourse(list) {
    const g = {};
    for (const r of list) {
      const k = r.courseId + '|' + Calc.nHoles(r);
      (g[k] ||= { courseId: r.courseId, name: r.courseName, holes: Calc.nHoles(r), rows: [] }).rows.push({ r, s: Calc.summary(r) });
    }
    return Object.values(g).map(x => {
      const best = x.rows.slice().sort((a, b) => a.s.gross - b.s.gross || (a.s.toPar ?? 99) - (b.s.toPar ?? 99))[0];
      return { ...x, n: x.rows.length, best, avg: Calc.meanNN(x.rows.map(y => y.s.gross)), avgToPar: Calc.meanNN(x.rows.map(y => y.s.toPar)) };
    }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  },

  records(list) {
    const rows = list.map(r => ({ r, s: Calc.summary(r) }));
    const pick = (arr, val, better) => arr.reduce((bst, x) => { const v = val(x); if (v == null) return bst; return !bst || better(v, bst.v) ? { x, v } : bst; }, null);
    const lt = (a, b) => a < b, gt = (a, b) => a > b;
    const h18 = rows.filter(x => Calc.nHoles(x.r) === 18), h9 = rows.filter(x => Calc.nHoles(x.r) === 9);
    const det = rows.filter(x => !x.s.quick);
    const out = [];
    const add = (label, res, fmt) => { if (res) out.push({ label, value: fmt(res.v, res.x), r: res.x.r }); };
    add('Lowest 18-hole score', pick(h18, x => x.s.gross, lt), v => String(v));
    add('Lowest 9-hole score', pick(h9, x => x.s.gross, lt), v => String(v));
    add('Best score to par', pick(rows, x => x.s.toPar, lt), v => fmtToPar(v));
    add('Lowest net score', pick(rows, x => x.s.net, lt), v => String(v));
    add('Most birdies in a round', pick(rows, x => x.s.counts.birdie || null, gt), v => String(v));
    add('Most eagles in a round', pick(rows, x => x.s.counts.eagle || null, gt), v => String(v));
    add('Most pars or better', pick(rows, x => (x.s.counts.par + x.s.counts.birdie + x.s.counts.eagle) || null, gt), v => String(v));
    add('Longest par-or-better streak', pick(rows, x => x.s.bestStreak || null, gt), v => v + ' holes');
    add('Fewest putts (18 holes)', pick(h18.filter(x => x.s.puttsAll), x => x.s.putts, lt), v => String(v));
    add('Fewest penalty strokes (18 holes)', pick(h18.filter(x => !x.s.quick), x => x.s.pens, lt), v => String(v));
    return out;
  },

  bestNines(list) {
    let front = null, back = null;
    for (const r of list) {
      const s = Calc.summary(r);
      if (s.frontFull) { const tp = s.front - s.frontPar; if (!front || tp < front.toPar || (tp === front.toPar && s.front < front.score)) front = { r, score: s.front, toPar: tp }; }
      if (s.backFull) { const tp = s.back - s.backPar; if (!back || tp < back.toPar || (tp === back.toPar && s.back < back.score)) back = { r, score: s.back, toPar: tp }; }
    }
    return { front, back };
  },

  holeDifficulty(list) {
    const g = {};
    for (const r of list) for (const h of r.holeInfo) {
      const x = Calc.hole(r, h.n); if (!x || !(x.strokes > 0)) continue;
      const k = r.courseId + '|' + h.n;
      const e = (g[k] ||= { courseId: r.courseId, name: r.courseName, n: h.n, par: h.par, si: h.si, diffs: [], strokes: [] });
      e.diffs.push(x.strokes - h.par); e.strokes.push(x.strokes);
    }
    return Object.values(g).map(e => ({ ...e, plays: e.diffs.length, avgDiff: Calc.mean(e.diffs), avg: Calc.mean(e.strokes) }));
  },

  contributions(list, players) {
    const out = {};
    for (const p of players) out[p.id] = { p, rounds: 0, drives: 0, teeN: 0, appr: 0, apprN: 0, putts: 0, puttN: 0 };
    for (const r of list) {
      const s = Calc.summary(r);
      for (const p of r.players || []) {
        const o = out[p.id]; if (!o) continue;
        o.rounds++; o.drives += s.drives[p.id] || 0; o.teeN += s.teeN; o.appr += s.approaches[p.id] || 0; o.apprN += s.apprN; o.putts += s.puttsHoled[p.id] || 0; o.puttN += s.puttByN;
      }
    }
    return Object.values(out);
  },

  monthly(list) {
    const g = {};
    for (const r of list) { const k = (r.date || '').slice(0, 7); const s = Calc.summary(r); (g[k] ||= []).push(s); }
    return Object.keys(g).sort().map(k => ({ k, avg: Calc.meanNN(g[k].map(s => s.toPar)), avg18: Calc.meanNN(g[k].filter(s => s.total === 18).map(s => s.gross)), avg9: Calc.meanNN(g[k].filter(s => s.total === 9).map(s => s.gross)), n: g[k].length })).filter(m => m.avg != null || m.avg18 != null || m.avg9 != null);
  },

  yearly(list) {
    const g = {};
    for (const r of list) { const k = (r.date || '').slice(0, 4); (g[k] ||= []).push({ r, s: Calc.summary(r) }); }
    return Object.keys(g).sort().reverse().map(k => {
      const rows = g[k], r18 = rows.filter(x => x.s.total === 18), r9 = rows.filter(x => x.s.total === 9);
      const low = a => a.filter(x => x.s.gross != null).sort((a, b) => a.s.gross - b.s.gross)[0] || null;
      return { year: k, n: rows.length, avg18: Calc.meanNN(r18.map(x => x.s.gross)), avg9: Calc.meanNN(r9.map(x => x.s.gross)), avgToPar: Calc.meanNN(rows.map(x => x.s.toPar)), best18: low(r18), best9: low(r9) };
    });
  },

  /* Last 5 / last 10 / all, compared within one round length so 9s and 18s never mix */
  recentForm(list, holes) {
    const rows = list.filter(r => Calc.nHoles(r) === holes).map(r => ({ r, s: Calc.summary(r) })).filter(x => x.s.gross != null);
    const win = n => { const a = rows.slice(-n); return a.length ? { n: a.length, avg: Calc.mean(a.map(x => x.s.gross)), toPar: Calc.meanNN(a.map(x => x.s.toPar)) } : null; };
    return { last5: win(5), last10: win(10), all: win(rows.length), count: rows.length };
  },

  together(list, a, b) { return list.filter(r => (r.players || []).some(p => p.id === a) && (r.players || []).some(p => p.id === b)).length; },

  milestones(list) {
    const out = [];
    const rows = list.map(r => ({ r, s: Calc.summary(r) }));
    [1, 10, 25, 50, 100, 200, 500].forEach(n => { const x = rows[n - 1]; if (x) out.push({ label: n === 1 ? 'First round recorded' : `${n}th round together`, r: x.r }); });
    const first = (label, test) => { const x = rows.find(test); if (x) out.push({ label, r: x.r }); };
    first('First birdie', x => x.s.counts.birdie > 0);
    first('First eagle', x => x.s.counts.eagle > 0);
    first('First round at or under par', x => x.s.toPar != null && x.s.toPar <= 0);
    first('First bogey-free round', x => !x.s.quick && x.s.complete && x.s.counts.bogey === 0 && x.s.counts.double === 0);
    [100, 90, 80, 75, 72, 70].forEach(t => first(`First 18-hole score under ${t}`, x => x.s.total === 18 && x.s.gross != null && x.s.gross < t));
    [45, 40, 36].forEach(t => first(`First 9-hole score under ${t}`, x => x.s.total === 9 && x.s.gross != null && x.s.gross < t));
    // personal bests in order: each time the lowest 18-hole score improved
    let best = null;
    for (const x of rows) if (x.s.total === 18 && x.s.gross != null && (best == null || x.s.gross < best)) { if (best != null) out.push({ label: `New 18-hole best: ${x.s.gross}`, r: x.r }); best = x.s.gross; }
    return out.sort((a, b) => (a.r.date || '').localeCompare(b.r.date || ''));
  },

  playerRecords(list, players) {
    return players.map(p => {
      let drives = null, putts = null;
      for (const r of list) {
        if (r.mode === 'team' || !(r.players || []).some(q => q.id === p.id)) continue;
        const s = Calc.summary(r); if (s.quick) continue;
        const d = s.drives[p.id] || 0, pt = s.puttsHoled[p.id] || 0;
        if (d && (!drives || d > drives.v)) drives = { v: d, r };
        if (pt && (!putts || pt > putts.v)) putts = { v: pt, r };
      }
      return { p, drives, putts };
    });
  },

  strokeStats(list, players) {
    return players.map(p => {
      const rows = list.filter(r => (r.players || []).some(q => q.id === p.id)).map(r => ({ r, s: Calc.indiv(r, p.id) })).filter(x => x.s.gross != null);
      const r18 = rows.filter(x => x.s.total === 18), r9 = rows.filter(x => x.s.total === 9);
      const low = a => a.slice().sort((a, b) => a.s.gross - b.s.gross)[0] || null;
      return { p, n: rows.length, avg18: Calc.meanNN(r18.map(x => x.s.gross)), avg9: Calc.meanNN(r9.map(x => x.s.gross)), avgToPar: Calc.meanNN(rows.map(x => x.s.toPar)), best18: low(r18), best9: low(r9), birdies: rows.reduce((t, x) => t + x.s.counts.birdie, 0) };
    }).filter(x => x.n);
  }
};
