/* Fairway Duo — which database this copy talks to, plus Supabase sign-in, teams and sync.
   - On claude.ai the page uses claude.ai's own database (mode 'artifact').
   - Anywhere else, with js/config.js filled in, it uses Supabase (mode 'supabase').
   - Anywhere else without config it shows setup instructions (mode 'unconfigured'). */
'use strict';
const Backend = {
  mode: (window.claude && window.claude.use) ? 'artifact'
    : (window.FD_CONFIG && FD_CONFIG.supabaseUrl && FD_CONFIG.supabaseAnonKey) ? 'supabase' : 'unconfigured'
};

/* Map Supabase/PostgREST errors onto the store's error codes */
function sbCode(err) {
  if (!err) return 'unavailable';
  const m = String(err.message || err || '');
  if (err.name === 'TypeError' || /fetch|network|load failed|timeout/i.test(m)) return 'unavailable';
  if (err.code === 'PGRST301' || err.status === 401 || /JWT/i.test(m)) return 'unavailable';
  if (err.code === '42501' || err.code === 'P0002' || err.code === '23503' || err.code === '23514' || /row-level security|violates/i.test(m)) return 'invalid_argument';
  if (err.code === '54000' || /quota|too large/i.test(m)) return 'quota_exceeded';
  return 'unavailable';
}

const SB = {
  client: null, user: null, teamId: null, profile: null,
  rememberKey: 'fd.remember',
  remember() { return LS.get(this.rememberKey, true) !== false; },
  storage: {
    getItem(k) { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
    setItem(k, v) { try { if (SB.remember()) { localStorage.setItem(k, v); sessionStorage.removeItem(k); } else { sessionStorage.setItem(k, v); localStorage.removeItem(k); } } catch { } },
    removeItem(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { } }
  },
  loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/supabase.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the sign-in library')); document.head.appendChild(s); });
  },
  async init() {
    await this.loadLib();
    this.client = window.supabase.createClient(FD_CONFIG.supabaseUrl, FD_CONFIG.supabaseAnonKey, {
      auth: { storage: this.storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' }
    });
    return this.client;
  },
  /* A session stored on this phone, even if the network is down right now */
  hasStoredSession() { try { return !!this.storage.getItem(this.client.auth.storageKey); } catch { return false; } },
  redirectUrl() { return location.origin + location.pathname; },

  async signUp(email, password, name, role) {
    const { data, error } = await this.client.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: this.redirectUrl() } });
    if (error) throw error;
    if (data.session && role) await this.client.from('profiles').update({ display_name: name, role, updated_at: new Date().toISOString() }).eq('id', data.user.id);
    else LS.set('fd.pendingRole', role);
    return data;
  },
  async signIn(email, password, remember) {
    LS.set(this.rememberKey, !!remember);
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async signOut() { await this.client.auth.signOut({ scope: 'local' }); },
  async sendReset(email) { const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo: this.redirectUrl() }); if (error) throw error; },
  async setPassword(pw) { const { error } = await this.client.auth.updateUser({ password: pw }); if (error) throw error; },

  async myTeams() {
    const { data, error } = await this.client.from('team_members').select('team_id, role, teams(name)').eq('user_id', this.user.id);
    if (error) throw error;
    return data.map(r => ({ id: r.team_id, role: r.role, name: r.teams ? r.teams.name : 'Team' }));
  },
  async createTeam(name) { const { data, error } = await this.client.rpc('create_team', { p_name: name }); if (error) throw error; return data; },
  async createInvite() { const { data, error } = await this.client.rpc('create_invite', { p_team: this.teamId }); if (error) throw error; return data; },
  async acceptInvite(code) { const { data, error } = await this.client.rpc('accept_invite', { p_code: code }); if (error) throw error; return data; },
  async leaveTeam() { const { error } = await this.client.from('team_members').delete().eq('team_id', this.teamId).eq('user_id', this.user.id); if (error) throw error; },
  async members() {
    const { data: m, error } = await this.client.from('team_members').select('user_id, role, joined_at').eq('team_id', this.teamId);
    if (error) throw error;
    const { data: p } = await this.client.from('profiles').select('id, display_name, role, ga_handicap').in('id', m.map(x => x.user_id));
    return m.map(x => ({ ...x, profile: (p || []).find(y => y.id === x.user_id) || {} }));
  },
  async teamName() { const { data } = await this.client.from('teams').select('name').eq('id', this.teamId).maybeSingle(); return data ? data.name : ''; },
  async renameTeam(name) { const { error } = await this.client.from('teams').update({ name }).eq('id', this.teamId); if (error) throw error; },
  async loadProfile() {
    const { data, error } = await this.client.from('profiles').select('*').eq('id', this.user.id).maybeSingle();
    if (error) throw error;
    this.profile = data || { id: this.user.id, display_name: '', role: 'Guest', ga_handicap: null };
    const pending = LS.get('fd.pendingRole', null);
    if (pending && this.profile.role === 'Guest') { await this.saveProfile({ role: pending }); LS.set('fd.pendingRole', null); }
    LS.set('fd.sb.profile.' + this.user.id, this.profile);
    return this.profile;
  },
  async saveProfile(patch) {
    const { data, error } = await this.client.from('profiles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', this.user.id).select().single();
    if (error) throw error;
    this.profile = data; LS.set('fd.sb.profile.' + this.user.id, data);
    return data;
  },
  async scanScorecard(base64, mediaType, hint) {
    const { data, error } = await this.client.functions.invoke('scan-scorecard', { body: { image: base64, mediaType, hint } });
    if (error) { const e = new Error(error.message || 'Scan failed'); e.code = error.context && error.context.status === 404 ? 'not_deployed' : 'failed'; throw e; }
    if (data && data.error) { const e = new Error(data.error); e.code = data.code || 'failed'; throw e; }
    return data;
  },

  /* A db object with the same small interface as claude.ai's database, backed by the docs table. */
  db(teamId) {
    const client = this.client;
    const rows = new Map();
    const listeners = new Set();
    let loaded = false, started = false, lastErr = null;
    const snapDoc = (path) => ({ id: path.split('/').pop(), exists: rows.has(path), data: () => rows.get(path), metadata: { fromCache: !loaded, hasPendingWrites: false } });
    const notify = () => { for (const l of listeners) { try { l(); } catch (e) { console.error(e); } } };
    async function refresh() {
      const { data, error } = await client.from('docs').select('path,data').eq('team_id', teamId).limit(20000);
      if (error) { lastErr = error; return; }
      rows.clear(); for (const r of data) rows.set(r.path, r.data);
      loaded = true; notify();
    }
    function start() {
      if (started) return; started = true;
      refresh();
      client.channel('docs-' + teamId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'team_id=eq.' + teamId }, (p) => {
          if (p.eventType === 'DELETE') { if (p.old && p.old.team_id === teamId) rows.delete(p.old.path); }
          else if (p.new && p.new.team_id === teamId) rows.set(p.new.path, p.new.data);
          notify();
        })
        .subscribe(status => { if (status === 'SUBSCRIBED') refresh(); });
      // Fallback for networks that block the live connection, and for phones waking from sleep.
      setInterval(refresh, 30000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
      addEventListener('online', refresh);
    }
    const fail = (error) => { const e = { code: sbCode(error), message: error && error.message || String(error) }; throw e; };
    const docRef = (path) => ({
      path,
      async get() {
        const { data, error } = await client.from('docs').select('data').eq('team_id', teamId).eq('path', path).maybeSingle();
        if (error) fail(error);
        return { id: path.split('/').pop(), exists: !!data, data: () => data ? data.data : undefined, metadata: { fromCache: false, hasPendingWrites: false } };
      },
      async set(data) {
        const { error } = await client.from('docs').upsert({ team_id: teamId, path, data, updated_at: new Date().toISOString() }, { onConflict: 'team_id,path' });
        if (error) fail(error);
        rows.set(path, data); notify();
      },
      async update(patch) {
        const { error } = await client.rpc('merge_doc', { p_team: teamId, p_path: path, p_patch: patch });
        if (error) fail(error);
        if (rows.has(path)) { rows.set(path, deepMerge(rows.get(path), patch)); notify(); }
      },
      async delete() {
        const { error } = await client.from('docs').delete().eq('team_id', teamId).eq('path', path);
        if (error) fail(error);
        rows.delete(path); notify();
      },
      onSnapshot(next) {
        const l = () => { if (loaded) next(snapDoc(path)); };
        listeners.add(l); start(); if (loaded) setTimeout(l, 0);
        return () => listeners.delete(l);
      }
    });
    return {
      doc: docRef,
      collection(name) {
        return {
          path: name,
          doc: id => docRef(name + '/' + id),
          onSnapshot(next) {
            const l = () => {
              if (!loaded) return;
              const docs = [...rows.keys()].filter(k => k.startsWith(name + '/')).map(snapDoc);
              next({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false } });
            };
            listeners.add(l); start(); if (loaded) setTimeout(l, 0);
            return () => listeners.delete(l);
          }
        };
      },
      _lastError: () => lastErr
    };
  }
};
