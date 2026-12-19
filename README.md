# Fairway Duo

A mobile-first golf tracker for two people who play two-person Ambrose together: live scorecard,
whose drive / approach / putt was used, past rounds, an Australian course directory, statistics,
and syncing between both players' phones.

The same code runs in two places:

| | **Standalone app** (this repo, on GitHub Pages) | **claude.ai page** |
|---|---|---|
| Accounts | Email + password sign-up, password reset by email, a profile for each player | Your claude.ai login |
| Sharing | Invite your partner with a code or link; both join one team | Share the page from claude.ai |
| Database | Your own Supabase project (Postgres) | claude.ai's built-in page database |
| Install on iPhone | Yes (Add to Home Screen; opens and scores offline) | No |
| Scorecard photo scanning | Optional server function (needs a Claude API key) | Built in (uses the viewer's Claude account) |

Both save every change on the phone first and sync when there's a connection.

---

## 1. Set up the database (Supabase, free tier is enough)

1. Create a project at <https://supabase.com> (choose the **Sydney** region).
2. Open **SQL Editor → New query**, paste the whole of
   [`supabase/migrations/20261219000000_fairway_duo.sql`](supabase/migrations/20261219000000_fairway_duo.sql)
   and click **Run**. It creates the tables, the row-level security rules (each person only sees
   their own team's data) and turns on live sync. Then do the same with
   [`supabase/migrations/20261219000100_grants.sql`](supabase/migrations/20261219000100_grants.sql),
   which lets signed-in users reach those tables (newer Supabase projects don't allow it automatically).
3. **Authentication → Sign In / Providers → Email**: keep Email enabled and **Confirm email** on.
   Set the minimum password length to 8.
4. **Authentication → URL Configuration**:
   - **Site URL**: `https://obrienwillis06-dev.github.io/fairway-duo-golf-tracking-website/`
   - **Redirect URLs**: add the same address, and the same address followed by `**`.

   These are where the confirmation and password-reset emails send people back to.
5. **Email delivery.** Supabase's built-in sender is for testing only: it sends very few emails per
   hour, and it may only deliver to members of your Supabase organisation. For real use, open
   **Authentication → Emails → SMTP Settings** and enter an email provider's SMTP details (for example
   Resend, Postmark, or your own email host). Until then, sign-up confirmation and password-reset
   emails may not arrive.
6. **Project Settings → API Keys** (or **Data API**): copy the **Project URL** and the
   **publishable** key (older projects call it the `anon` key).
7. Put them in [`js/config.js`](js/config.js):

   ```js
   window.FD_CONFIG = {
     supabaseUrl: 'https://YOUR-PROJECT.supabase.co',
     supabaseAnonKey: 'sb_publishable_...'
   };
   ```

   The publishable key is designed to be public; the database rules protect your data. **Never** put
   the `service_role` / secret key in this file or anywhere in the repo.

## 2. Publish the website (GitHub Pages)

1. Commit and push the `js/config.js` change.
2. On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`,
   folder `/ (root)`, **Save**.
3. After a minute the app is live at
   `https://obrienwillis06-dev.github.io/fairway-duo-golf-tracking-website/`.

Any static host works (Netlify, Cloudflare Pages, Vercel): it's plain HTML, CSS and JavaScript with
no build step. If you use a different address, update the Supabase URL settings in step 1.4.

When you change the app later, bump `VERSION` at the top of [`sw.js`](sw.js) so installed copies
pick up the new files.

## 3. Start using it

1. **First player** opens the site → **Create an account** (name, Father/Son, email, password) →
   taps the link in the confirmation email → **Start a new team**.
2. In **Settings → Team → Invite your playing partner**, copy or share the invite link (or read out
   the 10-character code). Codes last 14 days and work once.
3. **Second player** opens the link on their phone → creates an account → confirms the email → joins
   automatically. Both accounts are linked to the Father / Son players on the scorecard.
4. **Install on iPhone**: open the site in Safari → **Share** → **Add to Home Screen**. It then opens
   full screen, starts without signal, and syncs scores when you're back in range.

### Moving data over from the claude.ai page

On the claude.ai page open **Settings → Backup and moving data → Copy backup**, then in the new app
open the same section → **Import a backup**, paste, and **Import**.

## 4. Optional: scorecard photo scanning

Past rounds can be filled in from a photo of an old scorecard; you check every number before saving.
On the standalone app this runs in a Supabase Edge Function that calls the Claude API, so it needs
an Anthropic API key (usage is billed to that key).

```bash
npm install -g supabase
```

```bash
supabase login
```

```bash
supabase link --project-ref YOUR-PROJECT-REF
```

```bash
supabase secrets set ANTHROPIC_API_KEY=your-key-from-console.anthropic.com
```

```bash
supabase functions deploy scan-scorecard
```

The key stays on Supabase's servers; the app never sees it. Without this step the Scan photo button
explains that scanning isn't set up, and everything else works.

---

## Course directory

[`data/au-courses.json`](data/au-courses.json) is the built-in Australian course directory. Every
entry names its source and the date it was checked. Nothing in it is estimated.

- **Verified scorecard** (pars and metres for each hole, from the club's own published material) can
  be saved to your courses in one tap.
- **Directory only** entries (course exists, maybe official par/length totals) open the course editor
  so you can enter the holes from the club scorecard; your entries are then saved for both of you.

It currently covers the priority Southern Highlands / Illawarra / Shoalhaven courses that could be
checked (see the file for exactly what is verified). It does **not** yet list every Australian
course. Add entries by following the same shape, with a `source` for each.

## Project layout

```
index.html            app shell
css/app.css           styles
js/store.js           local-first save queue and sync
js/backend.js         chooses claude.ai or Supabase; Supabase auth, teams, sync adapter
js/auth.js            sign-in, sign-up, password reset, team and profile screens
js/calc.js            scoring and statistics
js/views.js           screens
js/past.js            past rounds, course picker, directory, photo scanning
js/app.js             routing and actions
sw.js, manifest.webmanifest, icons/   installable app / offline
supabase/migrations/  database schema and security rules
supabase/functions/scan-scorecard/    photo scanning function
data/au-courses.json  course directory
vendor/supabase.js    Supabase JS client v2.120.1 (MIT, see vendor/supabase-js.LICENSE)
```
