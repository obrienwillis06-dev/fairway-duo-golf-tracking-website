/* Fairway Duo — sign-in, sign-up, password reset, team set-up, profile and team settings (Supabase mode). */
'use strict';
const authShell = (title, sub, body) => `<div class="auth"><div class="auth-hero"><svg width="54" height="54" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#165440" stroke="#c9a24a" stroke-width="1.5"/><path d="M12 24V8l9 3.5-9 3.5" fill="#f3d98f" stroke="#f3d98f" stroke-width="1.2" stroke-linejoin="round"/><ellipse cx="16" cy="24.5" rx="7" ry="1.6" fill="#0f3b2c"/></svg>
  <h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="card stack-v">${body}</div></div>`;
const authErr = () => ui.auth && ui.auth.err ? `<div class="err" role="alert">${esc(ui.auth.err)}</div>` : '';
const authMsg = () => ui.auth && ui.auth.msg ? `<div class="note-ok small" role="status">${esc(ui.auth.msg)}</div>` : '';
const busyAttr = () => ui.auth && ui.auth.busy ? 'disabled' : '';

V.auth = () => {
  const a = ui.auth, s = a.screen;
  if (s === 'loading') return `<p class="muted" style="padding:60px 0;text-align:center">Signing you in…</p>`;
  if (s === 'signin') return authShell('Fairway Duo', 'Sign in to your shared Ambrose scorecard.', `
    <form class="stack-v" data-form="signin" novalidate>
      <label class="f">Email<input type="email" id="a-email" autocomplete="email" inputmode="email" required value="${esc(a.email || '')}"></label>
      <label class="f">Password<input type="password" id="a-pass" autocomplete="current-password" required></label>
      <label class="check"><input type="checkbox" id="a-remember" ${SB.remember() ? 'checked' : ''}>Keep me signed in on this device</label>
      ${authErr()}${authMsg()}
      <button class="btn pri block" type="submit" ${busyAttr()}>${a.busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <div class="row between"><button class="link" data-act="authGo" data-v="forgot">Forgot password?</button><button class="link" data-act="authGo" data-v="signup">Create an account</button></div>
    ${LS.get('fd.invite', '') ? `<p class="small muted">You have an invite code (${esc(LS.get('fd.invite', ''))}). Sign in or create an account to join the team.</p>` : ''}`);
  if (s === 'signup') return authShell('Create your account', 'Each player has their own login. One of you creates the team and invites the other.', `
    <form class="stack-v" data-form="signup" novalidate>
      <label class="f">Your name<input type="text" id="a-name" autocomplete="name" required value="${esc(a.name || '')}"></label>
      <label class="f">You are the<select id="a-role">${['Father', 'Son', 'Guest'].map(r => `<option ${a.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="f">Email<input type="email" id="a-email" autocomplete="email" inputmode="email" required value="${esc(a.email || '')}"></label>
      <label class="f">Password<span class="hint">At least 8 characters</span><input type="password" id="a-pass" autocomplete="new-password" minlength="8" required></label>
      ${authErr()}${authMsg()}
      <button class="btn pri block" type="submit" ${busyAttr()}>${a.busy ? 'Creating account…' : 'Create account'}</button>
    </form>
    <button class="link" data-act="authGo" data-v="signin">I already have an account</button>`);
  if (s === 'forgot') return authShell('Reset your password', "Enter your email and we'll send a link to choose a new password.", `
    <form class="stack-v" data-form="forgot" novalidate>
      <label class="f">Email<input type="email" id="a-email" autocomplete="email" inputmode="email" required value="${esc(a.email || '')}"></label>
      ${authErr()}${authMsg()}
      <button class="btn pri block" type="submit" ${busyAttr()}>${a.busy ? 'Sending…' : 'Send reset link'}</button>
    </form>
    <button class="link" data-act="authGo" data-v="signin">Back to sign in</button>`);
  if (s === 'recovery') return authShell('Choose a new password', '', `
    <form class="stack-v" data-form="recovery" novalidate>
      <label class="f">New password<span class="hint">At least 8 characters</span><input type="password" id="a-pass" autocomplete="new-password" minlength="8" required></label>
      <label class="f">Type it again<input type="password" id="a-pass2" autocomplete="new-password" required></label>
      ${authErr()}${authMsg()}
      <button class="btn pri block" type="submit" ${busyAttr()}>Save new password</button>
    </form>`);
  if (s === 'team') return authShell('Set up your team', 'Your rounds, courses and statistics belong to a team that both of you share.', `
    <form class="stack-v" data-form="join" novalidate>
      <h2 style="margin:0">Join your partner's team</h2>
      <label class="f">Invite code<span class="hint">Your partner gets this from Settings, Team</span><input type="text" id="a-code" autocomplete="off" autocapitalize="characters" value="${esc(a.code || LS.get('fd.invite', '') || '')}"></label>
      <button class="btn pri block" type="submit" ${busyAttr()}>Join team</button>
    </form>
    <div class="row" style="gap:12px"><hr style="flex:1;border:0;border-top:1px solid var(--line)"><span class="small muted">or</span><hr style="flex:1;border:0;border-top:1px solid var(--line)"></div>
    <form class="stack-v" data-form="create" novalidate>
      <h2 style="margin:0">Start a new team</h2>
      <label class="f">Team name<input type="text" id="a-team" value="${esc(a.team || '')}" placeholder="e.g. the family name"></label>
      <button class="btn block" type="submit" ${busyAttr()}>Create team</button>
    </form>
    ${authErr()}
    <button class="link" data-act="signOut">Sign out</button>`);
  return '';
};

V.setupNeeded = () => `<div class="stack-v"><h1>Connect a database</h1><div class="card stack-v">
  <p>This copy of Fairway Duo isn't connected to a database yet, so it can't sign anyone in or save rounds.</p>
  <ol class="small" style="margin:0;padding-left:20px;display:grid;gap:6px">
    <li>Create a free project at supabase.com.</li>
    <li>Run <code>supabase/migrations/20261219000000_fairway_duo.sql</code> in its SQL editor.</li>
    <li>Paste the project URL and publishable key into <code>js/config.js</code> and publish again.</li></ol>
  <p class="small muted">The full steps are in README.md in the project.</p></div></div>`;

/* Profile, team and account cards shown in Settings when signed in with Supabase */
function accountCards() {
  if (Backend.mode !== 'supabase' || !SB.user) return '';
  const p = ui.prof || (ui.prof = { display_name: (SB.profile || {}).display_name || '', role: (SB.profile || {}).role || 'Guest', ga_handicap: (SB.profile || {}).ga_handicap ?? '' });
  const t = ui.team || {};
  return `<div class="card stack-v"><h2 style="margin:0">Your profile</h2>
      <div class="grid2"><label class="f">Name<input type="text" id="p-name" value="${esc(p.display_name)}"></label>
      <label class="f">Role<select id="p-role">${['Father', 'Son', 'Guest'].map(r => `<option ${p.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label></div>
      <label class="f">GA Handicap<span class="hint">Optional; pre-fills the team handicap calculator</span><input type="number" inputmode="decimal" step="0.1" id="p-hcp" value="${esc(p.ga_handicap ?? '')}"></label>
      ${ui.profErr ? `<div class="err">${esc(ui.profErr)}</div>` : ''}
      <button class="btn pri" data-act="saveProfile">Save profile</button>
      <p class="tiny muted">Signed in as ${esc(SB.user.email || '')}</p></div>
    <div class="card stack-v"><h2 style="margin:0">Team${t.name ? ': ' + esc(t.name) : ''}</h2>
      ${t.members ? `<div class="rlist">${t.members.map(m => `<div class="ritem" style="box-shadow:none"><div class="main"><div class="t">${esc(m.profile.display_name || 'Player')}${m.user_id === SB.user.id ? ' (you)' : ''}</div><div class="m">${esc(m.profile.role || '')}${m.role === 'owner' ? ' · created the team' : ''}</div></div></div>`).join('')}</div>` : `<p class="small muted">${t.err ? esc(t.err) : 'Loading members…'}</p>`}
      ${t.invite ? `<div class="stack-v" style="background:var(--card2);border-radius:12px;padding:14px">
          <div class="small">Invite code</div><div style="font-family:Outfit;font-size:30px;font-weight:800;letter-spacing:.08em">${esc(t.invite)}</div>
          <div class="small muted">Valid for 14 days and for one person. They open the link below, create an account, and join automatically.</div>
          <code style="font-size:13px">${esc(inviteLink(t.invite))}</code>
          <div class="grid2"><button class="btn sm" data-act="copyInvite">Copy link</button>${navigator.share ? '<button class="btn sm" data-act="shareInvite">Share…</button>' : ''}</div></div>`
        : `<button class="btn" data-act="makeInvite">Invite your playing partner</button>`}
      <button class="btn danger sm" data-act="leaveTeam">Leave this team</button></div>
    <div class="card stack-v"><h2 style="margin:0">Account</h2>
      <div class="grid2"><button class="btn" data-act="authToRecovery">Change password</button><button class="btn" data-act="signOut">Sign out</button></div></div>`;
}
function inviteLink(code) { return location.origin + location.pathname + '?invite=' + encodeURIComponent(code); }
async function loadTeamInfo() {
  try { const [name, members] = await Promise.all([SB.teamName(), SB.members()]); ui.team = { ...(ui.team || {}), name, members, err: '' }; LS.set('fd.sb.hcps.' + SB.teamId, Object.fromEntries(members.filter(m => m.profile.ga_handicap != null).map(m => [m.user_id, m.profile.ga_handicap]))); }
  catch (e) { ui.team = { ...(ui.team || {}), err: navigator.onLine === false ? 'Team details need a connection.' : (e.message || 'Could not load team') }; }
  if (ui.sub && ui.sub.t === 'settings') render();
}

/* Link the signed-in person to a player on the team's scorecard, so their name and stats follow them. */
let ensuredPlayer = false;
function ensureMyPlayer(force) {
  if (Backend.mode !== 'supabase' || !SB.user || !SB.profile || !Store.st.loaded.settings) return;
  if (ensuredPlayer && !force) return;
  ensuredPlayer = true;
  const me = SB.user.id, prof = SB.profile;
  const s = clone(Store.state.settings) || {};
  const players = s.players || [];
  let p = players.find(x => x.userId === me);
  const name = (prof.display_name || '').trim();
  if (p) {
    if (!name || (p.name === name && (prof.role === 'Guest' || p.role === prof.role))) return;
    p.name = name;
    if (prof.role !== 'Guest' && !players.some(x => x !== p && x.role === prof.role)) p.role = prof.role;
  } else {
    p = prof.role !== 'Guest' && players.find(x => x.role === prof.role && !x.userId);
    if (p) { p.userId = me; if (name) p.name = name; }
    else players.push({ id: uid(), name: name || 'Player', role: prof.role !== 'Guest' && !players.some(x => x.role === prof.role) ? prof.role : 'Guest', userId: me });
  }
  Store.set('settings/app', { ...s, players, updatedAt: Date.now() });
}

const AUTH_ACT = {
  authGo(el) { ui.auth = { screen: el.dataset.v, email: (ui.auth || {}).email || '' }; render(true); },
  authToRecovery() { ui.auth = { screen: 'recovery', fromSettings: true }; render(true); },
  async signOut() { try { await SB.signOut(); } catch { } LS.set('fd.sb.last', null); location.reload(); },
  async saveProfile() {
    const name = $('#p-name').value.trim(), role = $('#p-role').value, h = $('#p-hcp').value.trim();
    ui.prof = { display_name: name, role, ga_handicap: h };
    if (!name) { ui.profErr = 'Enter your name.'; return render(true); }
    if (h !== '' && (isNaN(+h) || +h < -10 || +h > 54)) { ui.profErr = 'GA Handicaps run from +10 (enter −10) to 54.'; return render(true); }
    ui.profErr = '';
    try { await SB.saveProfile({ display_name: name, role, ga_handicap: h === '' ? null : +h }); ensureMyPlayer(true); toast('Profile saved'); }
    catch (e) { ui.profErr = navigator.onLine === false ? 'Profile changes need a connection.' : e.message; }
    render(true);
  },
  async makeInvite() {
    try { const code = await SB.createInvite(); ui.team = { ...(ui.team || {}), invite: code }; }
    catch (e) { toast(navigator.onLine === false ? 'Invites need a connection' : 'Could not create invite'); }
    render(true);
  },
  async copyInvite() { try { await navigator.clipboard.writeText(inviteLink(ui.team.invite)); toast('Invite link copied'); } catch { toast('Copy blocked; select the link instead'); } },
  async shareInvite() { try { await navigator.share({ title: 'Join our Fairway Duo team', text: `Join our golf team on Fairway Duo. Invite code: ${ui.team.invite}`, url: inviteLink(ui.team.invite) }); } catch { } },
  leaveTeam() {
    confirmBox('Leave this team?', "You'll lose access to its rounds and courses on every device. Your partner keeps everything. You can rejoin with a new invite code.", 'Leave team', async () => {
      try { await SB.leaveTeam(); LS.set('fd.sb.last', null); location.reload(); } catch (e) { toast('Could not leave: ' + e.message); }
    });
  }
};

async function onAuthForm(form) {
  const a = ui.auth, kind = form.dataset.form;
  // Read every field before anything re-renders the form (a re-render empties password boxes).
  const vals = {}; form.querySelectorAll('input,select').forEach(el => { if (el.id) vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const val = id => vals[id] ?? '';
  a.err = ''; a.msg = '';
  const email = val('a-email').trim();
  if (email) a.email = email;
  const bad = m => { a.err = m; a.busy = false; render(true); };
  const fail = e => bad(navigator.onLine === false ? "You're offline. Connect to sign in." : friendlyAuthError(e));
  try {
    if (kind === 'signin') {
      if (!email || !val('a-pass')) return bad('Enter your email and password.');
      if (!/^\S+@\S+\.\S+$/.test(email)) return bad('Enter your email address (like name@gmail.com), not your name. New here? Tap Create an account.');
      a.busy = true; render(true);
      const d = await SB.signIn(email, val('a-pass'), !!vals['a-remember']);
      SB.user = d.user; a.busy = false; return afterLogin();
    }
    if (kind === 'signup') {
      a.name = val('a-name').trim(); a.role = val('a-role');
      if (!a.name) return bad('Enter your name.');
      if (!/^\S+@\S+\.\S+$/.test(email)) return bad('Enter a valid email address.');
      if (val('a-pass').length < 8) return bad('Use a password of at least 8 characters.');
      a.busy = true; render(true);
      const d = await SB.signUp(email, val('a-pass'), a.name, a.role);
      a.busy = false;
      if (d.session) { SB.user = d.user; return afterLogin(); }
      ui.auth = { screen: 'signin', email, msg: 'Check your email and tap the confirmation link, then sign in here.' };
      return render(true);
    }
    if (kind === 'forgot') {
      if (!/^\S+@\S+\.\S+$/.test(email)) return bad('Enter the email you signed up with.');
      a.busy = true; render(true);
      await SB.sendReset(email);
      a.busy = false; a.msg = "If that email has an account, a reset link is on its way. Open it on this phone."; return render(true);
    }
    if (kind === 'recovery') {
      const p1 = val('a-pass'), p2 = val('a-pass2');
      if (p1.length < 8) return bad('Use a password of at least 8 characters.');
      if (p1 !== p2) return bad("The two passwords don't match.");
      a.busy = true; render(true);
      await SB.setPassword(p1);
      const back = a.fromSettings;
      ui.auth = null; toast('Password updated');
      if (back) { render(true); return; }
      const { data } = await SB.client.auth.getSession(); SB.user = data.session && data.session.user; return afterLogin();
    }
    if (kind === 'join') {
      const code = val('a-code').trim();
      if (!code) return bad('Enter the invite code from your partner.');
      a.busy = true; render(true);
      const teamId = await SB.acceptInvite(code);
      LS.set('fd.invite', null); a.busy = false; return openTeam(teamId);
    }
    if (kind === 'create') {
      a.team = val('a-team').trim();
      a.busy = true; render(true);
      const teamId = await SB.createTeam(a.team || ((SB.profile && SB.profile.display_name) ? SB.profile.display_name + "'s team" : 'Our team'));
      a.busy = false; return openTeam(teamId);
    }
  } catch (e) { fail(e); }
}
function friendlyAuthError(e) {
  const m = String(e && e.message || e || '');
  if (/invalid login/i.test(m)) return 'That email and password don\'t match an account.';
  if (/email not confirmed/i.test(m)) return 'Confirm your email first: tap the link we sent you.';
  if (/already registered|already been registered/i.test(m)) return 'There is already an account with that email. Sign in instead.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  if (/weak|password should/i.test(m)) return 'Choose a stronger password (at least 8 characters).';
  return m || 'Something went wrong. Try again.';
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
async function bootSupabase() {
  ui.auth = { screen: 'loading' }; render(true);
  try { await SB.init(); } catch (e) { ui.auth = { screen: 'signin', err: 'Could not start sign-in. Check your connection and reload.' }; return render(true); }
  const q = new URLSearchParams(location.search);
  if (q.get('invite')) { LS.set('fd.invite', q.get('invite').trim().toUpperCase()); history.replaceState(null, '', location.pathname + location.hash); }
  let recovering = /type=recovery/.test(location.hash);
  SB.client.auth.onAuthStateChange((ev) => {
    if (ev === 'PASSWORD_RECOVERY') { recovering = true; ui.auth = { screen: 'recovery' }; render(true); }
  });
  let session = null;
  try { session = (await withTimeout(SB.client.auth.getSession(), 6000)).data.session; } catch { session = null; }
  if (recovering) { ui.auth = { screen: 'recovery' }; return render(true); }
  if (!session) {
    const last = LS.get('fd.sb.last', null);
    if (last && SB.hasStoredSession()) {   // offline with a saved login: open the team from this phone's copy
      SB.user = { id: last.userId, email: last.email || '' }; SB.profile = LS.get('fd.sb.profile.' + last.userId, null);
      return openTeam(last.teamId);
    }
    ui.auth = { screen: 'signin' }; return render(true);
  }
  SB.user = session.user;
  return afterLogin();
}
async function afterLogin() {
  ui.auth = { screen: 'loading' }; render(true);
  const last = LS.get('fd.sb.last', null);
  // No signal: open the team from this phone's copy straight away; everything syncs when the connection returns.
  if (navigator.onLine === false && last && last.userId === SB.user.id) { SB.profile = LS.get('fd.sb.profile.' + SB.user.id, null); return openTeam(last.teamId); }
  try { await withTimeout(SB.loadProfile(), 8000); } catch { SB.profile = LS.get('fd.sb.profile.' + SB.user.id, null); }
  let teams = null, teamErr = null;
  try { teams = await withTimeout(SB.myTeams(), 8000); } catch (e) { teams = null; teamErr = e; }
  if (!teams) {
    if (last && last.userId === SB.user.id) return openTeam(last.teamId);
    const m = teamErr && (teamErr.message || '') + (teamErr.code ? ' (' + teamErr.code + ')' : '');
    const offline = navigator.onLine === false || !teamErr || /timeout|fetch|network|load failed/i.test(m || '');
    ui.auth = { screen: 'signin', err: offline ? "Couldn't reach the server. Check your connection." : 'Signed in, but the database refused the request: ' + m + '. If this mentions permission, run supabase/migrations/20261219000100_grants.sql in Supabase.' };
    return render(true);
  }
  const code = LS.get('fd.invite', '');
  if (code) {
    try { const t = await SB.acceptInvite(code); LS.set('fd.invite', null); return openTeam(t); }
    catch (e) { LS.set('fd.invite', null); if (!teams.length) { ui.auth = { screen: 'team', err: friendlyAuthError(e) }; return render(true); } toast(friendlyAuthError(e)); }
  }
  if (!teams.length) { ui.auth = { screen: 'team' }; return render(true); }
  const pick = last && last.userId === SB.user.id && teams.find(t => t.id === last.teamId) ? last.teamId : teams[0].id;
  return openTeam(pick);
}
function openTeam(teamId) {
  SB.teamId = teamId;
  LS.set('fd.sb.last', { userId: SB.user.id, email: SB.user.email || '', teamId });
  ui.auth = null;
  Store.readOnlyMsg = 'Your account is no longer a member of this team, so changes can\'t be saved. Sign out and back in.';
  Store.init('sb.' + teamId);
  Store.on(() => ensureMyPlayer());
  render(true);
  Store.connect(async () => SB.db(teamId));
}
