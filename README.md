# That Naija Ballboy: NPFL predictions

A free, mobile-first site with data-driven NPFL match predictions and the
_Call It_ prediction game (it used to be called Beat the Ballboy). Free to play. No money involved, ever.

| Folder               | What it holds                                                                      |
| -------------------- | ---------------------------------------------------------------------------------- |
| `web/`               | The site: Next.js (App Router), TypeScript, Tailwind, shadcn/ui. Hosted on Vercel. |
| `model/`             | The prediction engine (Python), run by GitHub Actions                              |
| `supabase/`          | Database migrations, seed script, auth email templates, tests                      |
| `data/`              | Source CSVs (the 2026/27 fixtures)                                                 |
| `.github/workflows/` | CI, and the model run                                                              |

Choices the spec left open are recorded in `DECISIONS.md`.

## Adding results (the weekly job)

1. Log in and open **/admin**. _Needs results_ lists every match that has
   kicked off without a score, oldest first.
2. Set the score with + and −, pick the status (Played, Postponed, Abandoned,
   Awarded) and press **Save**, then **Confirm**.
3. That's it: the table and everyone's points update at once, and a model
   run starts. The line at the top shows _queued → running → done_ (about a
   minute). If it says _failed_, the reason is shown and the previous
   predictions stay up.

Wrong score? Fix it in **Results history**: picks are rescored and the
model runs again. New fixtures or changed kick-off times go in **Fixtures**
(one at a time, or a CSV with `date,time,home,away,matchday`).

## Running it locally

```bash
cp .env.example web/.env.local          # fill in the Supabase values
cd web && npm install && npm run dev    # http://localhost:3000
```

The model (Python 3.11):

```bash
pip install -r model/requirements.txt
python -m model.evaluate --source files   # walk-forward test from the source files
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python -m model.run --dry-run
```

## Tests

CI runs all of these on every push.

```bash
supabase/tests/run_db_tests.sh postgresql://postgres@localhost:5432/postgres   # migrations, RLS, scoring
supabase/tests/run_seed_test.sh postgresql://postgres@localhost:5432/postgres  # seed, needs postgrest
supabase/tests/run_e2e.sh postgresql://postgres@localhost:5432/postgres        # end to end, needs postgrest + Playwright
python -m pytest -q model/tests && (cd supabase/seed && pytest -q)
cd web && npm run lint && npm run typecheck && npm run build
```

Point these at a throwaway Postgres server, never at the Supabase project.

## Deploying

The site deploys to **Vercel** from `main`. In Vercel: _Add New → Project →_
import this repository, set **Root Directory** to `web`, add the environment
variables below, and deploy. Vercel picks up the two daily cron jobs from
`web/vercel.json` (email at 03:00 UTC, keep-awake at 06:17 UTC).

Database changes go in `supabase/migrations`. Apply them with
`npx supabase link --project-ref <ref>` then `npx supabase db push`, and
regenerate `web/src/lib/supabase/database.types.ts` with
`npx supabase gen types typescript --project-id <ref> --schema public`.

### Environment variables (Vercel → Project → Settings → Environment Variables)

Every variable is described in `.env.example`. For three of them, invent a
long random string (32 or more characters) and keep a copy:
`REVALIDATE_SECRET`, `CRON_SECRET`, `UNSUBSCRIBE_SECRET` and `APPROVAL_SECRET`.

| Variable                                                                    | Value                                                                                               |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                                                      | The site's address, e.g. `https://ballboy-sabi.vercel.app` (your real address, no slash at the end) |
| `NEXT_PUBLIC_SUPABASE_URL`                                                  | `https://<project-ref>.supabase.co`                                                                 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                             | Supabase publishable key (`sb_publishable_…`)                                                       |
| `SUPABASE_SERVICE_ROLE_KEY`                                                 | Supabase secret key (`sb_secret_…`)                                                                 |
| `GITHUB_DISPATCH_TOKEN`                                                     | Fine-grained GitHub token, this repo only: Contents and Actions, read and write                     |
| `GITHUB_REPOSITORY`                                                         | `vans-repo/ballboy-sabi`                                                                            |
| `REVALIDATE_SECRET`, `CRON_SECRET`, `UNSUBSCRIBE_SECRET`, `APPROVAL_SECRET` | Your random strings                                                                                 |
| `APPROVAL_EMAIL`                                                            | Where new publish batches go for approval                                                           |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`                                    | Optional: Telegram approvals (`docs/telegram-setup.md`)                                             |
| `BREVO_API_KEY`                                                             | Brevo → SMTP & API → API keys                                                                       |
| `EMAIL_FROM_ADDRESS`                                                        | A sender verified in Brevo                                                                          |
| `EMAIL_FROM_NAME`                                                           | `That Naija Ballboy`                                                                                |
| Optional                                                                    | `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `EMAIL_DAILY_LIMIT`, `EMAIL_TEST_ADDRESS`     |

## Launch checklist

- [ ] **Merge to `main`.** GitHub runs the model workflow only from the default branch.
- [ ] **Vercel:** project created (Root Directory `web`), every variable above set, deployed.
- [ ] **GitHub → Settings → Secrets and variables → Actions:**
      secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (done),
      `REVALIDATE_URL` = `https://<your site>/api/revalidate`, `REVALIDATE_SECRET` (same as Vercel);
      variable `NEXT_PUBLIC_SUPABASE_ANON_KEY` (done).
- [ ] **Supabase → Authentication → URL Configuration:** Site URL = your site;
      add `https://<your site>/auth/callback` to Redirect URLs.
- [ ] **Google sign-in:** in Google Cloud Console create an OAuth client (Web
      application) with the redirect URI
      `https://<project-ref>.supabase.co/auth/v1/callback`; then Supabase →
      Authentication → Sign In / Providers → Google: paste the client ID and secret, enable.
- [ ] **Brevo SMTP for auth emails:** Supabase → Authentication → Emails →
      SMTP settings: host `smtp-relay.brevo.com`, port `587`, the SMTP login and
      key from Brevo (SMTP & API → SMTP), sender = your verified Brevo sender.
      Then paste `supabase/templates/confirm.html` and `recovery.html` into the
      Confirm signup and Reset password templates (subjects in `supabase/templates/README.md`).
- [ ] **Make yourself admin:** sign up on the site, then in Supabase → SQL Editor run
      `update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');`
- [ ] **Smoke test:** open `/api/health` (should say `ok`), save a result in
      /admin and watch the run reach _done_, send a test preview from
      /admin → Emails, and share a match on WhatsApp to see its image.

### Redesign, Match of the Week and crests (November 2026)

- [ ] **Before merging**, run `supabase/migrations/20261123000100_crests_and_settings.sql`
      in Supabase → SQL Editor (paste the whole file, Run). It adds the crest
      column, the `crests` storage bucket and two settings. The new site reads
      the crest column, so it must exist first.
- [ ] Paste `supabase/templates/confirm.html` and `recovery.html` into the
      Supabase auth email templates again (new colours).
- [ ] **After it's live**, run `supabase/data/2026-27-clubs.sql` in the SQL
      Editor: colours, cities and crests for the 20 clubs. Then check them in admin.
- [ ] /admin → Teams & Seasons: check each team's colours (they appear on the
      Match of the Week images) and upload crests if you want them on the site.
      "Hide all crests" removes every crest at once.
- [ ] /admin → Match of the Week: check this week's pick, or choose another match.

### Data check (November 2026)

- [ ] Run `supabase/migrations/20261124000100_data_suggestions.sql` in the SQL Editor.
- [ ] Vercel → Environment Variables: `DATA_CHECK_SECRET` (Sensitive) = the same
      value saved as the "Data check key" in the Claude environment. Redeploy.

### Goal deductions and news images (November 2026)

- [ ] Run `supabase/migrations/20261124000200_goal_deductions_and_news_images.sql`
      in the SQL Editor before merging.
- [ ] /admin → Images: add 3 to 5 generic images per category.

### Google Search (November 2026)

- [ ] Search Console (search.google.com/search-console): Add property →
      "URL prefix" → `https://ballboy-sabi.vercel.app/` → verify with "HTML tag".
      Copy only the `content="…"` value into Vercel → Environment Variables as
      `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, redeploy, then press Verify.
- [ ] Search Console → Sitemaps: submit `sitemap.xml`.
- [ ] Bing Webmaster Tools (bing.com/webmasters): "Import from Google Search
      Console". Bing feeds ChatGPT search and Copilot.

### Google sign-in (November 2026)

- [ ] Supabase → Authentication → URL Configuration: Site URL
      `https://ballboy-sabi.vercel.app`; Redirect URLs include
      `https://ballboy-sabi.vercel.app/**` (and nothing on a `*.vercel.app`
      preview or deployment address, which asks for a Vercel login).

### YouTube links (November 2026)

- [ ] Run `supabase/migrations/20261125000100_match_videos.sql` in the SQL Editor
      before merging.

### Match cards (December 2026)

Card images for X and Instagram, at `/api/cards/<preview|result>/<matchId>`
and `/api/cards/matchday-summary/<matchdayId>`, each with `?format=x`
(1600×900) or `?format=ig` (1080×1350). Check them all on a phone at
**Admin → Match cards**.

Every outgoing image (match cards, Match of the Week, link previews, the fan
card) is drawn from `web/src/lib/card-kit.tsx` and `card-scenes.tsx`: no
photos, a cropped pitch, each club as its crest on a tile of its own colour.
To use a sharp vector crest, drop it in as `web/public/crests/<club-slug>.svg`
(e.g. `enyimba.svg`); it wins over the uploaded PNG. "Hide all crests" still
removes crests, and the tile then shows the club's code.

### Approvals (December 2026)

After every model run (a saved result, "Run now", or the daily 06:00 WAT
run), the site puts new match cards and their captions in a **publish
batch** and sends it to `APPROVAL_EMAIL`, and to Telegram once it's set up.
Approve, Edit or Reject from the email, from Telegram, or in **Admin →
Approvals**. Nothing is posted yet (that's step 3), and a batch nobody
approves expires after 24 hours. Caption wording lives in
`web/src/config/captions.ts`.

- [ ] Run `supabase/migrations/20261201000100_publish_batches.sql` in the SQL Editor
      before merging.
- [ ] In Vercel, add `APPROVAL_EMAIL` and `APPROVAL_SECRET` (a long random
      string), then redeploy.
- [ ] Later, for Telegram: follow `docs/telegram-setup.md`.

### Call It: guest picks, recognition, clubs and squads (December 2026)

The game is now called **Call It**. Guests can pick without an account
(their picks stay in the browser and are saved when they sign up or log
in). New visitors see a home banner with the Ballboy's live record, and
there's a "Challenge a friend" button after picking.

Players are recognised all season (`web/src/config/recognition.ts`):
levels that rise with all-time points and never drop, Called It (a right
pick worth 4+ points), a picking run, the fresh matchday table, and a
Founding Fan mark for the first 100 fans. The **Matchday Honours** card
(top five and every Called It) joins the summary approval batch. Fans can
choose a favourite club (club fans' tables on the leaderboard and team
pages) and start **squads**: private tables shared by link, at `/squad/<code>`.

- [ ] Run `supabase/migrations/20261204000100_recognition_clubs_squads.sql`
      in the SQL Editor before merging.

**For newcomers to the NPFL** (`web/src/lib/club-context.ts`): before kick-off,
every match card shows each club's table place, a ▲/▼ since the last
matchday and its last five results, plus one fact line (a run, a home or
away record, or this season's earlier meeting). Tapping a club opens a
snapshot (position, W-D-L at home and away, last five, current run). Pick
all shows the same, and its end screen sums up the fan's picks against how
results have gone this season. `/new-to-the-npfl` is a five-minute guide,
linked from the guest banner and the footer. All numbers come from the
site's own results and table; there is no new database change.

Free tiers only: Vercel Hobby (non-commercial, so ads and sponsors stay
off), Supabase Free, GitHub Actions free minutes, Brevo Free (300 emails a day).
