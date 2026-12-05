# Mezmur · መዝሙር

**Discover. Prepare. Worship. · ያግኙ። ያዘጋጁ። ያምልኩ።**

A browser-based worship lyrics presentation platform for Ethiopian and Eritrean churches.
Amharic first, English fully supported. See [`docs/SPEC.md`](docs/SPEC.md) for the full
product specification and [`docs/PROGRESS.md`](docs/PROGRESS.md) for current status.

## Stack (versions pinned at setup, 2026-11-27)

| Concern                  | Choice                                                        | Version          |
| ------------------------ | ------------------------------------------------------------- | ---------------- |
| Runtime                  | Node.js                                                       | 22.x             |
| Package manager          | pnpm                                                          | 10.28.0          |
| Framework                | Next.js (App Router, Turbopack)                               | 16.4.6           |
| UI library               | React                                                         | 19.3.1           |
| Language                 | TypeScript (`strict`)                                         | 6.0.3            |
| Styling                  | Tailwind CSS                                                  | 4.3.5            |
| UI primitives            | Radix (`radix-ui`) + shadcn/ui-style components, lucide-react | 1.8.1 / 1.82.0   |
| i18n                     | next-intl (`am` default, `en`)                                | 4.16.2           |
| Backend                  | Supabase (`@supabase/ssr`, `@supabase/supabase-js`)           | 0.12.7 / 2.119.2 |
| Local stack              | Supabase CLI (Postgres 17)                                    | 3.4.0            |
| Validation / forms       | Zod, react-hook-form                                          | 4.6.7 / 7.92.0   |
| Unit + integration tests | Vitest                                                        | 5.1.2            |
| E2E tests                | Playwright                                                    | 1.63.0           |
| Fonts                    | Noto Sans/Serif Ethiopic, Inter (OFL, self-hosted)            | fontsource 5.3.0 |

## Getting started

Prerequisites: Node 22, pnpm 10 (`npm install -g pnpm@10.28.0`), and Docker Desktop running
(for the local Supabase stack). On Windows, any terminal works (PowerShell, Command Prompt or
Git Bash).

**Easiest — one command** (Docker Desktop must be open):

```bash
pnpm install
pnpm local                    # database + .env.local + new database changes (data kept) + build + start
```

Then open <http://localhost:3000>. `pnpm local --dev` starts the development server instead of a
build. Run `pnpm local` again after every `git pull`: it applies new database changes without
erasing anything (unlike `pnpm db:reset`).

Step by step, if you prefer:

```bash
pnpm install
pnpm db:start                 # starts Postgres, Auth, Storage, Mailpit (first run pulls images)
pnpm env:local                # writes .env.local from the running stack
pnpm dev                      # http://localhost:3000
```

- Auth emails (sign-up confirmation, password reset) are caught by Mailpit at
  <http://127.0.0.1:54324>.
- `pnpm db:reset` re-applies every migration in `supabase/migrations` and `supabase/seed.sql`.
- After changing the schema, run `pnpm db:types` to regenerate `lib/supabase/database.types.ts`.
- Environment variables are documented in [`.env.example`](.env.example). The secret key is
  server-only and must never get a `NEXT_PUBLIC_` prefix.
- **Offline mode works only in a production build** (the service worker is not registered by
  `pnpm dev`, so code changes are never hidden by a cache). To try it: `pnpm build && pnpm start`,
  open a service, choose **Download for offline**, then turn the network off (or use the
  browser's DevTools → Network → Offline) and open the service's studio.

## Scripts

| Script                                                | What it does                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| `pnpm dev` / `pnpm build` / `pnpm start`              | Next.js dev server / production build / serve the build            |
| `pnpm lint`                                           | ESLint (zero warnings allowed)                                     |
| `pnpm typecheck`                                      | Generates Next route types, then `tsc --noEmit`                    |
| `pnpm format` / `pnpm format:check`                   | Prettier                                                           |
| `pnpm test`                                           | Unit tests (Vitest, jsdom)                                         |
| `pnpm test:integration`                               | RLS/integration tests against the local Supabase stack             |
| `pnpm test:e2e`                                       | Playwright E2E (starts `pnpm dev`, or `pnpm start` when `CI=1`)    |
| `pnpm db:start` / `db:stop` / `db:reset` / `db:types` | Local Supabase helpers                                             |
| `pnpm env:local`                                      | Writes `.env.local` from the running local Supabase stack (any OS) |
| `pnpm local`                                          | Everything to run on this computer (keeps data), then starts it    |
| `pnpm catalog:import`                                 | Loads the singer/album list from `data/catalog/` (safe to re-run)  |
| `pnpm db:deploy`                                      | Applies new database changes to the **live** database (see below)  |
| `pnpm deploy:prod --confirm`                          | Releases the code to the **live** site (owner approval only)       |
| `pnpm test:live`                                      | Read-only checks of the live site (creates nothing)                |
| `pnpm og:images`                                      | Redraws the link-preview pictures in `public/og/` (Facebook, X, …) |

CI (`.github/workflows/ci.yml`) runs format, lint, typecheck and unit tests, then starts the
Supabase CLI stack and runs the integration and E2E suites against a production build.

## Going live (mezmur23.com)

The live site runs on **Vercel** (free Hobby plan, region `fra1` Frankfurt) with a **Supabase**
project `mezmur` (free plan, `eu-central-1` Frankfurt, ref `nohmnkhsqsdeivocgtte`). The domain
and the mailboxes stay at **IONOS**: IONOS Web Hosting can't run this app, so its DNS points at
Vercel (`A @ → 76.76.21.21`, `CNAME www → cname.vercel-dns.com`, no `AAAA` on `@`).

**Pushing to GitHub does not change the live site.** A release is deliberate and needs the
owner's go-ahead (docs/SPEC.md):

1. New database changes first, through Supabase's API (no database password needed; each
   change runs all-or-nothing and is recorded where `supabase db push` looks too):
   `SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=nohmnkhsqsdeivocgtte pnpm db:deploy --dry-run`,
   then without `--dry-run`.
2. Then the code: `pnpm deploy:prod --confirm` (with `VERCEL_TOKEN`, or after
   `pnpm dlx vercel@66.5.0 login`).
3. Check it: `pnpm test:live` (a visitor finds a song and presents it; nothing is created).

The singer list is loaded with `pnpm catalog:import` pointed at the live project
(`NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` from Supabase → Project settings → API
keys, set only for that command). The live site's settings (Supabase URL and keys, site URL)
live in the Vercel project, never in this repository. `GET /api/health` reports whether the site
can reach its database; Vercel calls it daily so the free database never pauses for inactivity.

### Being found on Google and Bing

The site already tells search engines what it is: titles, descriptions and keywords in both
languages, canonical and language links (`hreflang`), link-preview pictures, structured data
(organisation, site search box, app, FAQ), `/robots.txt` and `/sitemap.xml` (the two homepages, the
library and every public, approved song — refreshed hourly; demo songs are left out). Account
pages, the studio and the projector window are kept out of search results.

To get listed faster (owner, once):

1. **Google Search Console** (search.google.com/search-console) → Add property → **Domain** →
   `mezmur23.com` → copy the `google-site-verification=…` TXT record → IONOS → Domains → DNS →
   add a **TXT** record on `@` with that value → Verify. Then Sitemaps → submit
   `https://mezmur23.com/sitemap.xml`, and URL inspection → `https://mezmur23.com/am` → Request
   indexing.
2. **Bing Webmaster Tools** (bing.com/webmasters) → Import from Google Search Console (one click
   once step 1 is done). Bing also feeds DuckDuckGo and Yahoo.

If you prefer the HTML-tag method instead of DNS, set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` /
`NEXT_PUBLIC_BING_SITE_VERIFICATION` in Vercel and release.

Free-plan limits to know: Vercel Hobby is for **non-commercial** use (charging churches — M5 —
needs Vercel Pro); Supabase Free has 500 MB of database and 1 GB of file storage, and sends sign-up
emails only once a custom SMTP server (the IONOS mailbox) is connected.

## Project layout

```
app/[locale]/(marketing)   landing page            app/[locale]/(auth)   login, register, verify, reset
app/[locale]/(app)         signed-in app shell     app/auth/confirm      email-link handler
components/ui              design-system primitives (Button, Dialog, Select, Table, …)
components/layout          app shell, workspace + language switchers
i18n/, messages/           next-intl routing and am/en catalogues
lib/                       auth, supabase clients, validation, rate limiting, security headers
supabase/migrations        schema + RLS (the only way the schema changes)
tests/unit | integration | e2e
docs/                      SPEC, PROGRESS, DECISIONS
```

## Working on this repo

Every session starts by reading `docs/SPEC.md`, `docs/PROGRESS.md` and `docs/DECISIONS.md`
(see Spec §0). Record decisions in `DECISIONS.md` and progress in `PROGRESS.md`.

Fonts in `assets/fonts` are licensed under the SIL Open Font License (see the `OFL-*.txt`
files next to them).
