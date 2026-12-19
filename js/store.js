/* Fairway Duo — data layer.
   Shared documents live in the artifact database:
     courses/{id}   one document per course
     rounds/{id}    one document per round (holes kept as a map h1..h18 so per-hole merges never clobber)
     settings/app   players and default rules
   Every change is applied locally first, kept in a queue in this browser, and pushed to the
   database in order. If the network drops, the queue waits and flushes when it returns. */
'use strict';
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
};
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
function deepMerge(base, patch) {
  const out = (base && typeof base === 'object' && !Array.isArray(base)) ? { ...base } : {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

const Store = {
  db: null,
  ns: '',
  readOnlyMsg: 'This account can view but not save. Ask the owner to share the page with you as Contributor or Editor.',
  server: { courses: {}, rounds: {}, settings: null },
  queue: [],
  state: { courses: {}, rounds: {}, settings: null },
  st: { db: 'connecting', online: navigator.onLine !== false, flushing: false, readOnly: false, error: '', loaded: { courses: false, rounds: false, settings: false }, slow: false },
  subs: new Set(),
  _flushTimer: null, _retryTimer: null,

  /* ns '' keeps the original keys (claude.ai page); a Supabase team gets its own keys so
     two accounts on one phone never see each other's cached data. */
  key(k) { return this.ns ? `fd.${this.ns}.${k}` : `fd.${k}`; },
  init(ns = '') {
    this.ns = ns;
    this.server = LS.get(this.key('cache'), { courses: {}, rounds: {}, settings: null });
    this.queue = LS.get(this.key('queue'), []);
    this.recompute();
  },
  on(fn) { this.subs.add(fn); },
  emit() { for (const f of this.subs) try { f(); } catch (e) { console.error(e); } },

  recompute() {
    const s = clone(this.server);
    s.courses ||= {}; s.rounds ||= {};
    for (const op of this.queue) this.applyOp(s, op);
    this.state = s;
    this.emit();
  },
  split(path) { const [col, id] = path.split('/'); return { col, id }; },
  applyOp(s, op) {
    const { col, id } = this.split(op.path);
    if (col === 'settings') {
      if (op.op === 'set') s.settings = clone(op.data);
      else if (op.op === 'update') s.settings = deepMerge(s.settings, op.data);
      else s.settings = null;
      return;
    }
    s[col] ||= {};
    if (op.op === 'set') s[col][id] = clone(op.data);
    else if (op.op === 'update') { if (s[col][id]) s[col][id] = deepMerge(s[col][id], op.data); }
    else delete s[col][id];
  },
  saveQueue() { LS.set(this.key('queue'), this.queue.map(({ inflight, ...o }) => o)); },
  saveCache() { LS.set(this.key('cache'), this.server); },

  /* Public write API */
  set(path, data) { this.push({ op: 'set', path, data: clone(data) }); },
  update(path, data, delay) { this.push({ op: 'update', path, data: clone(data) }, delay); },
  del(path) { this.push({ op: 'delete', path }); },
  push(op, delay = 0) {
    const q = this.queue;
    const last = q[q.length - 1];
    // Coalesce bursts of edits to the same document into one write.
    if (last && !last.inflight && last.path === op.path) {
      if (op.op === 'update' && (last.op === 'update' || last.op === 'set')) { last.data = deepMerge(last.data, op.data); }
      else if (op.op === 'set' || op.op === 'delete') { q.pop(); q.push(op); }
      else q.push(op);
    } else q.push(op);
    this.saveQueue();
    this.recompute();
    this.scheduleFlush(delay);
  },
  scheduleFlush(delay = 0) {
    clearTimeout(this._flushTimer);
    this._flushTimer = setTimeout(() => this.flush(), delay);
  },
  async exec(op) {
    const ref = this.db.doc(op.path);
    if (op.op === 'set') return ref.set(op.data);
    if (op.op === 'update') return ref.update(op.data);
    return ref.delete();
  },
  timeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), ms))]); },
  async flush() {
    if (!this.db || this.st.flushing || this.st.readOnly || !this.queue.length) return;
    this.st.flushing = true; this.emit();
    try {
      while (this.queue.length) {
        const op = this.queue[0];
        op.inflight = true;
        try {
          await this.timeout(this.exec(op), 15000);
        } catch (e) {
          op.inflight = false;
          const code = e && e.code;
          if (code === 'invalid_argument' && op.op === 'update') {
            // Either the document was deleted on another device, or this viewer may not write.
            let exists = true;
            try { exists = (await this.timeout(this.db.doc(op.path).get(), 10000)).exists; } catch { }
            if (!exists) { this.queue.shift(); this.saveQueue(); continue; }
            this.st.readOnly = true; this.st.error = this.readOnlyMsg;
            break;
          }
          if (code === 'invalid_argument') { this.st.readOnly = true; this.st.error = this.readOnlyMsg; break; }
          if (code === 'quota_exceeded') { this.st.error = 'The database is full: ' + (e.message || '') + ' Delete old rounds to make room.'; break; }
          this.st.online = false;
          clearTimeout(this._retryTimer);
          this._retryTimer = setTimeout(() => this.flush(), 12000);
          break;
        }
        this.queue.shift();
        this.applyOp(this.server, op);
        this.saveQueue(); this.saveCache();
        this.st.online = true;
        if (this.st.error && !this.st.readOnly) this.st.error = '';
      }
    } finally {
      this.st.flushing = false;
      this.recompute();
    }
  },

  async connect(getDb) {
    this.recompute();
    addEventListener('online', () => { this.st.online = true; this.emit(); this.flush(); });
    addEventListener('offline', () => { this.st.online = false; this.emit(); });
    setInterval(() => { if (this.queue.length && !this.st.flushing) this.flush(); }, 20000);
    let db = null;
    try { db = await getDb(); } catch { db = null; }
    if (!db) { this.st.db = 'none'; this.emit(); return; }
    this.db = db; this.st.db = 'ok'; this.emit();
    const slow = setTimeout(() => { if (!this.st.loaded.rounds) { this.st.slow = true; this.emit(); } }, 10000);
    const onCol = (name) => (snap) => {
      const m = {};
      for (const d of snap.docs) m[d.id] = d.data();
      this.server[name] = m;
      if (!snap.metadata.fromCache) { this.st.loaded[name] = true; this.st.online = true; if (name === 'rounds') { clearTimeout(slow); this.st.slow = false; } }
      this.saveCache(); this.recompute();
    };
    const onErr = (name) => (e) => { this.st.loaded[name] = true; this.st.error = 'Could not load ' + name + ' (' + (e && e.code || 'error') + '). Showing the copy saved on this device.'; clearTimeout(slow); this.emit(); };
    db.collection('courses').onSnapshot(onCol('courses'), onErr('courses'));
    db.collection('rounds').onSnapshot(onCol('rounds'), onErr('rounds'));
    db.doc('settings/app').onSnapshot(snap => {
      this.server.settings = snap.exists ? snap.data() : null;
      if (!snap.metadata.fromCache) this.st.loaded.settings = true;
      this.saveCache(); this.recompute();
    }, onErr('settings'));
    this.flush();
  },

  status() {
    const st = this.st, n = this.queue.length;
    if (st.readOnly) return { cls: 'offline', text: 'View only' };
    if (st.db === 'none') return { cls: 'offline', text: n ? `On this phone · ${n} to sync` : 'Not connected' };
    if (navigator.onLine === false) return { cls: 'offline', text: n ? `Offline · ${n} waiting` : 'Offline' };
    if (st.db === 'connecting') return { cls: 'saving', text: 'Connecting' };
    if (n && (!st.online || navigator.onLine === false)) return { cls: 'offline', text: `Offline · ${n} waiting` };
    if (n) return { cls: 'saving', text: 'Saving' };
    if (!st.online) return { cls: 'offline', text: 'Offline' };
    return { cls: '', text: 'Synced' };
  }
};
