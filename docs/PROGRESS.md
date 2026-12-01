# Mezmur — Progress

> Updated at the end of every session. Read `SPEC.md` first, then this file, then `DECISIONS.md`.

## Current milestone: M0 — Foundation ✅ complete → next: M1 — Songs and search

**Status:** M0 acceptance criteria met and verified in session 1 (2026-11-27). Next session starts M1 (see "Next task" below).

### M0 implementation plan (one page)

**Goal:** a new user can sign up, verify their email, log in, switch language, and see an empty dashboard. RLS tests pass.

1. **Repo + tooling.** Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 6.0 `strict` (+ `noUncheckedIndexedAccess`), pnpm 10, ESLint 9 flat config (`next/core-web-vitals` + `next/typescript`), Prettier, Vitest 5 with two projects (`unit`, `integration`), Playwright 1.63, GitHub Actions CI (lint → typecheck → unit → integration + E2E against the Supabase CLI stack).
2. **Design system.** Tokens as CSS variables in `app/globals.css` (colour, radius, 4px spacing, shadows, motion 100/200/300ms, z-index), mapped into Tailwind v4 via `@theme inline`. Dark-first, light theme for marketing/reading via `data-theme="light"`. Ethiopic-aware line heights. Self-hosted Noto Sans/Serif Ethiopic + Inter via `next/font/local`. Core components in `components/ui` (Button, Input, Textarea, Label, Select, Dialog, Sheet, DropdownMenu, Tabs, Card, Badge, Toast, Skeleton, Table + Pagination, EmptyState, ErrorState, ConfirmDialog) and `components/layout` (AppShell, sidebar, top bar, mobile nav, workspace switcher, language switcher).
3. **i18n.** next-intl with `am` (default) and `en`, `localePrefix: 'always'`, all strings in `messages/{am,en}.json`. A unit test asserts both message files have identical key sets. `dir` is derived from the locale in the root layout (both LTR today).
4. **Database (Supabase CLI local stack).** Migrations: extensions + `set_updated_at` trigger; `profiles`, `organizations`, `organization_members`, `organization_invites`, `platform_admins`; helper functions `is_org_member`, `has_org_role`, `is_platform_admin` (`security definer`, fixed `search_path`); `handle_new_user` trigger that creates profile + personal org + owner membership; role-change guard trigger (no self-promotion, last owner protected, only owner/admin change roles); `accept_invite(token)` RPC; Postgres-backed `rate_limit_hit()` for auth actions. RLS on every table, default deny.
5. **RLS integration tests** (Vitest + local stack): for every M0 table — anon blocked, outsider blocked, member reads, only correct roles write, cross-tenant fails, last owner cannot be demoted, no self-promotion, personal org auto-created.
6. **Auth.** Server Actions for register / login / logout / forgot / reset (Zod-validated, rate-limited), `/auth/confirm` route handler (token-hash verification for signup and recovery), `proxy.ts` composing next-intl routing + Supabase session refresh + route protection for the `(app)` group. Bilingual Supabase email templates.
7. **App shell + dashboard.** Sidebar with only built destinations (Dashboard, Settings), workspace switcher (lists real memberships), language switcher (persists to cookie + `profiles.preferred_locale`), user menu with sign-out, empty dashboard with the four data-view states. Settings page: display name + preferred language.
8. **E2E.** Playwright: register → read confirmation email from Mailpit → verify → log in → switch language → empty dashboard visible. Plus unauthenticated redirect check.

### Concerns about the spec (recorded, not blocking)

1. **Section 0 refers to "Section 6" for design**; the design system is Section 7. I'm following Section 7.
2. **Next.js 16 renamed `middleware` to `proxy`** (`proxy.ts`, Node runtime only). Wherever the spec says "middleware", this repo uses `proxy.ts`.
3. **Studio/display routes are outside `[locale]`.** They still need translated UI strings; plan for M2 is to resolve the locale from the cookie/profile without a URL prefix.
4. **Auth rate limits behind Server Actions.** When sign-up/login run on the server, Supabase Auth sees the server's IP, so its per-IP limits become effectively global. Mitigation: our own Postgres-backed per-IP + per-email limiter in front of the auth actions, and the hosted project's Auth rate limits must be raised accordingly (to document in `DEPLOYMENT.md`, M7).
5. **Payments: Stripe does not onboard Ethiopia-registered businesses.** The owner needs a Stripe-supported legal entity for diaspora card payments, and a local gateway (e.g. Chapa) for ETB. This is a business/legal decision for the owner before M5.
6. **Copyright/takedown process needs legal review** (Ethiopian copyright law, plus DMCA-style process for US/EU diaspora hosting) before the public library (M6) goes live.
7. **Window Management API** needs a permission prompt, a secure context, and a user gesture for fullscreen on another screen. The UI must handle refusal gracefully (M2).
8. **Profile visibility isn't specified.** Decision: a user can read the profiles of people who share an organization with them (needed for member lists); nobody else can.
9. **"Every user gets a personal organization"** means plan limits and entitlements are per-organization; the personal workspace is on the Free plan by default (M5).
10. **Strict CSP:** Next.js hydration needs inline scripts, so a strict CSP needs per-request nonces (which forces dynamic rendering). M0 ships baseline security headers and a CSP; nonce hardening is scheduled for M7.

## M0 task checklist

- [x] Repo + tooling + CI (pushed to GitHub; first CI run not yet confirmed, see known issues)
- [x] Design tokens, fonts, core UI components (Combobox deferred to M1, see DECISIONS)
- [x] i18n (am/en)
- [x] Supabase local stack + M0 migrations + RLS
- [x] RLS integration tests
- [x] Auth flows (register, verify, login, forgot, reset, logout)
- [x] App shell + workspace switcher + language switcher + empty dashboard + settings
- [x] E2E: sign up → verify → log in → switch language → dashboard

**Acceptance (Spec §12 M0):** "a new user can sign up, verify, log in, switch language, and see an empty dashboard. RLS tests pass." → verified by `tests/e2e/auth.spec.ts` (against `next dev` and against a production build) and `tests/integration/rls/identity.test.ts`.

## M1 task checklist (next)

- [ ] Migrations: `artists`, `albums`, `categories`, `songs`, `song_artists`, `song_sections`, `song_arrangements`, `favorites`, `recent_songs` (org-scoped, soft delete, indexes, public-visibility check constraint)
- [ ] `lib/search/ethiopic.ts` normalizer + mirrored SQL function, `pg_trgm`/`unaccent` indexes, unit tests (homophones, punctuation, mixed script, partial lines)
- [ ] RLS for every M1 table + integration tests (anon, outsider, member, roles, cross-tenant)
- [ ] Paste-import parser (pure, unit-tested: blank lines, Verse/Chorus/አዝማች/ቁጥር labels, `---` markers)
- [ ] Song editor: sections with dnd-kit reorder/duplicate, arrangements, rights fields, autosave (saved/saving/offline), duplicate warning
- [ ] Combobox component (artist/category pickers)
- [ ] Library view (scope tabs, filters, debounced search, pagination, four states) + song reading view (font size, favourite), mobile-first
- [ ] Demo seed: original placeholder songs only ("Demo Song 1 / ማሳያ መዝሙር ፩", "Demo Artist")
- [ ] E2E: paste an Amharic song → save → find by partial lyric with a homophone variant → read on a mobile viewport

## Session log

### Session 1 — 2026-11-27

**Environment:** Node 22.23.5, pnpm 10.28.0, Docker 29.9 (daemon started manually), Supabase CLI 3.4.0 (Postgres 17 image), Playwright 1.63 with the preinstalled Chromium. No design skill installed, so Spec §7 is followed.

**Finished**

- Docs: `docs/SPEC.md` (verbatim spec), this file (M0 plan + concerns), `docs/DECISIONS.md`, `README.md`, `CLAUDE.md`, `.env.example`.
- Tooling: Next 16.4.6 / React 19.3.1 / TS 6.0.3 strict, ESLint (zero warnings), Prettier, Vitest projects (`unit`, `integration`), Playwright, GitHub Actions CI, `scripts/write-local-env.sh`.
- Database (`supabase/migrations/2026112700{01..04}00_*.sql`): `profiles`, `organizations`, `organization_members`, `organization_invites`, `platform_admins`; `private` schema helpers (`is_org_member`, `has_org_role`, `is_platform_admin`, `shares_org_with`); sign-up bootstrap trigger (profile + personal org + owner membership); membership guard trigger (no self-promotion, owner/admin-only role changes, admins can't touch owners, last owner protected); `accept_invite()` RPC (hashed tokens, expiry, email match, confirmed email); Postgres rate limiter (server credentials only); explicit grants + RLS on every table.
- App: `proxy.ts` (next-intl routing with Amharic default, session refresh, route protection), auth Server Actions (validated + rate-limited) for register / login / logout / resend verification / forgot / reset, `/auth/confirm` (token-hash + PKCE), bilingual email templates, design tokens + fonts + core components, app shell (sidebar, top bar, mobile sheet nav, workspace switcher, language switcher, user menu), empty dashboard, settings (display name + preferred language persisted to profile), localized 404/error/loading states, security headers + CSP.

**Main files changed:** `app/**`, `components/{ui,layout,auth,forms}/**`, `lib/{auth,env,http,i18n,profile,rate-limit,security,supabase,validation,workspaces}/**`, `i18n/**`, `messages/{am,en}.json`, `proxy.ts`, `next.config.ts`, `supabase/{config.jsonc,migrations,templates,seed.sql}`, `tests/{unit,integration,e2e}/**`, `.github/workflows/ci.yml`, `docs/**`.

**Tests run this session (final run, all fresh)**

- `pnpm format:check` → All matched files use Prettier code style
- `pnpm lint` → 0 errors, 0 warnings
- `pnpm typecheck` → route types generated, `tsc --noEmit` clean
- `pnpm test` → **6 files, 90/90 passed** (message-catalogue parity incl. ICU placeholders and "Amharic is Ethiopic script", validation schemas, open-redirect guard, auth error mapping, security headers, WCAG AA contrast for every token pair)
- `pnpm test:integration` → **1 file, 51/51 passed** (RLS for all five M0 tables: anon blocked, outsider blocked, member reads, role-restricted writes, cross-tenant failures, last-owner protection incl. server credentials, invite acceptance edge cases, platform-admin visibility, rate limiter privileges)
- `pnpm build` → compiled successfully
- `CI=1 pnpm test:e2e` (production build) → **4/4 passed**: Amharic default with an English browser; guest redirect with `next`; sign up → refused before verification → verify via Mailpit link → sign out → wrong password error → sign in → empty dashboard → switch to English → preference restored on fresh sign-in; forgot password → reset link → new password works. The same 4 also passed against `pnpm dev`.
- Manual visual check (Playwright screenshots, desktop 1366px + mobile 390px): landing, login with validation error, dashboard, workspace menu, settings, mobile nav.

**Known issues / follow-ups**

- Pushed to GitHub as `BereketNegash/mezmur` (public) on 2026-11-27. The push to `main` triggers the first CI run, but its result hasn't been checked from a session yet (no GitHub API access here). Next session: confirm it's green in the repo's Actions tab, or fix it.
- Church creation, invites UI and members screen are M3. Until then the workspace switcher only ever lists the personal workspace (it reads real memberships).
- Landing page is intentionally minimal; the full marketing site, pricing and legal pages are M5.
- CSP still allows `'unsafe-inline'` scripts (nonce/SRI hardening in M7).
- Hosted Supabase setup still to document (M7 `DEPLOYMENT.md`): copy `supabase/templates/*` into the project's email templates, set Site URL/redirect URLs, raise Auth per-IP rate limits (see concern #4).
- `/register` and `/forgot-password` render dynamically although they could be static; revisit in the M7 performance pass.

**Next task:** M1, first item: songs/sections/arrangements/catalogue migrations with RLS + integration tests, together with `lib/search/ethiopic.ts` and its SQL mirror.

### Session 2 — 2026-12-01 (setup support)

- Owner is setting up locally on **Windows**. Replaced `scripts/write-local-env.sh` with the cross-platform `pnpm env:local` (`scripts/write-local-env.mjs`) and added `.gitattributes` (LF everywhere). Updated README, CLAUDE.md and CI.
- Verified: `pnpm env:local` writes the same `.env.local` as the old script; `pnpm format:check`, `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 90/90; `pnpm test:integration` 51/51.
- Bug (reported by owner on Windows): with no `.env.local` (or `pnpm dev` started before it existed), choosing English crashed with "Supabase is not configured" because the language switch saved the preference through Supabase. Fixed: switching language only needs the cookie (saving to the profile is best effort); auth actions return a translated "not configured" error; `/auth/confirm` and signed-in pages redirect to sign-in; sign-in/register pages show a "not configured" banner with the fix (dev hint only outside production). Reproduced before the fix and verified after it against a dev server without settings.
- Added E2E: guests switch the landing page to English and back, and the choice sticks.
- Tests after the fix: `pnpm lint` clean, `pnpm typecheck` clean, `pnpm test` 90/90, `pnpm test:integration` 51/51, `pnpm test:e2e` 5/5.
- Owner saw a dev-mode error pointing at `<RegisterForm />` on Windows. Could not reproduce in clean Chromium; reproduced by simulating Edge autofill / password-manager attributes (`fdprocessedid`) on form controls, which caused hydration warnings on every page with a form. Fixed with `suppressHydrationWarning` on form controls and buttons only (new `HiddenField` for hidden inputs). Added `tests/e2e/browser-extensions.spec.ts`. Not yet confirmed by the owner that this was their exact error.
- Tests: `pnpm lint` clean, `pnpm typecheck` clean, `pnpm test` 90/90, `pnpm test:e2e` 9/9.
- Still to confirm: the first GitHub Actions run (no GitHub API access from the container).

## Deliverables checklist (Spec §13)

- [ ] Source code, typed and linted (ongoing; clean as of M0)
- [ ] SQL migrations + RLS policies + RLS tests (M0 tables done)
- [ ] Auth, organizations, roles, invites (auth done; roles/invites enforced in DB; UI in M3)
- [ ] Song editor, paste-import, arrangements, Ethiopic search
- [ ] Worship Studio + audience display + sync recovery
- [ ] Themes, typography, backgrounds, transitions
- [ ] Service planner
- [ ] Offline PWA with verified downloads
- [ ] Billing, plans, entitlements, data export
- [ ] Public library + moderation + takedowns + audit log
- [ ] Platform admin dashboard
- [ ] Marketing site + pricing + legal placeholders (am/en)
- [ ] Unit, integration, and E2E tests running in CI (workflow pushed; first run not yet confirmed)
- [ ] README, ARCHITECTURE, DEPLOYMENT, `.env.example` (README + .env.example done)
- [ ] Remaining tasks and required external credentials list
