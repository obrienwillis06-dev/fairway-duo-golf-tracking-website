/* Fairway Duo — scoring and statistics. Everything here is derived from saved rounds; nothing is made up. */
'use strict';
const Calc = {
  hole(r, n) { return (r.holes || {})['h' + n] || null; },
  cls(diff) { return diff <= -2 ? 'eagle' : diff === -1 ? 'birdie' : diff === 0 ? 'par' : diff === 1 ? 'bogey' : 'double'; },
  emptyHole() { return { strokes: null, tee: null, approach: null, putts: null, puttBy: null, pen: 0, note: '' }; },

  summary(r) {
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
      .filter(r => !f.course || r.courseId === f.course)
      .filter(r => !f.year || (r.date || '').slice(0, 4) === f.year)
      .filter(r => !f.month || (r.date || '').slice(5, 7) === f.month)
      .filter(r => !f.holes || f.holes === 'all' || String((r.holeInfo || []).length) === f.holes)
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.completedAt || 0) - (b.completedAt || 0));
  },
  mean(a) { return a.length ? a.reduce((t, x) => t + x, 0) / a.length : null; },

  overview(list) {
    const rows = list.map(r => ({ r, s: Calc.summary(r) }));
    const h18 = rows.filter(x => x.r.holeInfo.length === 18), h9 = rows.filter(x => x.r.holeInfo.length === 9);
    const counts = { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 };
    rows.forEach(x => { for (const k in counts) counts[k] += x.s.counts[k]; });
    const byBest = (a, b) => a.s.toPar - b.s.toPar || a.s.gross - b.s.gross;
    const pool = h18.length ? h18 : rows;
    const best = pool.slice().sort(byBest)[0] || null;
    return {
      n: rows.length, n18: h18.length, n9: h9.length,
      avg18: Calc.mean(h18.map(x => x.s.gross)), avg9: Calc.mean(h9.map(x => x.s.gross)),
      avgToPar: Calc.mean(rows.map(x => x.s.toPar)),
      avgPutts18: Calc.mean(h18.filter(x => x.s.puttsAll).map(x => x.s.putts)),
      best, counts, rows
    };
  },

  perCourse(list) {
    const g = {};
    for (const r of list) {
      const k = r.courseId + '|' + r.holeInfo.length;
      (g[k] ||= { courseId: r.courseId, name: r.courseName, holes: r.holeInfo.length, rows: [] }).rows.push({ r, s: Calc.summary(r) });
    }
    return Object.values(g).map(x => {
      const best = x.rows.slice().sort((a, b) => a.s.gross - b.s.gross || a.s.toPar - b.s.toPar)[0];
      return { ...x, n: x.rows.length, best, avg: Calc.mean(x.rows.map(y => y.s.gross)), avgToPar: Calc.mean(x.rows.map(y => y.s.toPar)) };
    }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  },

  records(list) {
    const rows = list.map(r => ({ r, s: Calc.summary(r) }));
    const pick = (arr, val, better) => arr.reduce((bst, x) => { const v = val(x); if (v == null) return bst; return !bst || better(v, bst.v) ? { x, v } : bst; }, null);
    const lt = (a, b) => a < b, gt = (a, b) => a > b;
    const h18 = rows.filter(x => x.r.holeInfo.length === 18);
    const out = [];
    const add = (label, res, fmt) => { if (res) out.push({ label, value: fmt(res.v, res.x), r: res.x.r }); };
    add('Lowest 18-hole score', pick(h18, x => x.s.gross, lt), v => String(v));
    add('Best score to par', pick(rows, x => x.s.toPar, lt), v => fmtToPar(v));
    add('Lowest net score', pick(rows, x => x.s.net, lt), v => String(v));
    add('Most birdies in a round', pick(rows, x => x.s.counts.birdie || null, gt), v => String(v));
    add('Most eagles in a round', pick(rows, x => x.s.counts.eagle || null, gt), v => String(v));
    add('Most pars or better', pick(rows, x => (x.s.counts.par + x.s.counts.birdie + x.s.counts.eagle) || null, gt), v => String(v));
    add('Longest par-or-better streak', pick(rows, x => x.s.bestStreak || null, gt), v => v + ' holes');
    add('Fewest putts (18 holes)', pick(h18.filter(x => x.s.puttsAll), x => x.s.putts, lt), v => String(v));
    add('Fewest penalty strokes (18 holes)', pick(h18, x => x.s.pens, lt), v => String(v));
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
    for (const r of list) { const k = (r.date || '').slice(0, 7); const s = Calc.summary(r); (g[k] ||= []).push(s.toPar); }
    return Object.keys(g).sort().map(k => ({ k, avg: Calc.mean(g[k]), n: g[k].length }));
  }
};
