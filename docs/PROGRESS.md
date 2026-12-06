# Mezmur — Progress

> Updated at the end of every session. Read `SPEC.md` first, then this file, then `DECISIONS.md`.

## Current milestone: M4 — Offline + PWA ✅ complete → next: M5 — Billing and entitlements

**Status:** M0 done (session 1), M1 done (session 3), M2 done (session 4), M3 done (sessions 5 and 7), M4 done (session 8; acceptance test passes: a full service is presented with the network disabled after download). Owner requests along the way: church-name footer + cross logo (session 5), bulk song import (session 6), moving backgrounds (session 8). Next session starts M5 (needs the owner's billing decisions — see Concerns #5). **Session 13: owner request "Sermon verses"** — all 4 steps built, tested and **released 2026-12-06**. **Live since session 11:** https://mezmur23.com (Vercel + Supabase, Frankfurt; sign-up emails through the IONOS mailbox no-reply@mezmur23.com).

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

## M1 task checklist

- [x] Migrations: `categories`, `artists`, `albums`, `songs`, `song_artists`, `song_sections`, `song_arrangements`, `favorites`, `recent_songs` (org-scoped, soft delete, indexes, public-visibility check constraint)
- [x] `lib/search/ethiopic.ts` normalizer + mirrored `public.search_key()` (fold strings generated from the TS table), `pg_trgm` GIN indexes, unit tests
- [x] RLS for every M1 table + integration tests (anon, outsider, every member role, cross-tenant, publishing blocked, soft delete)
- [x] Paste-import parser (English/Amharic labels, Ethiopic numerals, repeat markers, inline labels, numbered stanzas, repeated blocks → chorus, `---` markers)
- [x] Song editor: dnd-kit reorder, duplicate/move/delete, singing-order editor, rights fields, debounced autosave (saved/saving/unsaved/offline/error), duplicate warning, soft delete
- [x] Combobox component (artists multi-select, category, album; create-new inline; Ethiopic-aware filtering)
- [x] Library view (My songs / Church songs / Public library tabs, debounced search, category/artist/album/language/favourites filters, sort, pagination, four states) + reading view (text size, light/dark reading mode, favourite, singing order), mobile-first
- [x] Demo seed: original placeholder songs only, labelled DEMO DATA
- [x] E2E: paste an Amharic song → save → find by partial lyric with homophone variants → read on a phone viewport

**Acceptance (Spec §12 M1):** "a user can paste an Amharic song, save it, find it by a partial lyric with a homophone variant, and read it on mobile" → verified by `tests/e2e/songs.spec.ts` (first test), against both `next dev` and a production build.

**Deferred (with reason):**

- "Most used" library sort needs usage data from services → M3.
- "Submit to public library" needs the submissions/moderation flow → M6 (no button until then).
- dnd-kit screen-reader announcements are dnd-kit's English defaults; translate them in the M7 accessibility pass. Move up/down menu items give a fully translated keyboard alternative now.

## M2 task checklist

- [x] `lib/slides`: lyrics → slides engine (split only at line breaks, optimal balancing with grapheme-weighted long lines, `---`/blank-line breaks, arrangement expansion with unique slide ids) + 23 unit tests
- [x] `lib/presentation`: Zod-validated, versioned protocol (all 10 message types); BroadcastChannel + localStorage adapters behind `PresentationChannel`; presenter reducer; display reducer with epoch/seq ordering; message diffing; heartbeat status; aspect/letterbox maths; auto-fit search; keyboard mapping + unit tests
- [x] Studio `app/studio/[serviceId]` (own root layout, locale from saved preference): set list + quick search + **quick add new song (paste lyrics)**, slide grid, Preview/Live, next-slide text, appearance panel, bottom bar, keyboard controls (ignored in fields), desktop-only message under 1280 px, presenter refresh recovery
- [x] Display `app/display/[sessionId]`: no chrome, restores from a mirrored snapshot then REQUEST_SNAPSHOT (refresh restores the slide), auto-fit text that never clips, letterboxing, black/clear/logo, fullscreen on click, cursor auto-hide, background layer never re-rendered by slide changes
- [x] Open display: Window Management API placement on a second screen where available; step-by-step instructions otherwise; never claims to control the projector
- [x] 7 built-in themes and 19 original CSS/canvas backgrounds across all 9 categories; transitions none/fade/crossfade/slide/minimal (≤ 350 ms)
- [x] Until services exist (M3), the studio presents an ad-hoc "quick" set per workspace (DECISIONS)
- [x] E2E: two-window sync, display refresh recovery, black/clear/logo, keyboard navigation and jumps, shortcuts ignored while typing, presenter refresh, localStorage fallback, quick-add + no clipping at all 8 screen shapes, "Present" from a song page

**Acceptance (Spec §12 M2):** "the Playwright two-window test passes, refreshing the display restores the current slide, and Amharic text never clips at any aspect ratio" → `tests/e2e/studio.spec.ts` (first and quick-add tests), run 4× in a row with retries off: 24/24.

**Deferred (with reason):**

- Video/image backgrounds and the "video fails → static fallback" rule arrive with custom background uploads (M3); built-ins are CSS/canvas only.
- Saving themes per organization (M3: `themes` table); today appearance is remembered per browser per workspace.
- Slide edits in the studio becoming an org-level arrangement override (Spec §9.5): today the operator opens the song editor from the set (↗ button) and the studio reloads the song on focus. In-studio slide editing → M3 with services.
- Window Management placement can't be exercised in headless CI (one virtual screen); the manual-instructions path is covered.

## M4 task checklist

- [x] PWA: web app manifest + icons (`app/manifest.ts`, `public/icons/*`, `app/apple-icon.png`), service worker registered in production
- [x] Service worker (Serwist, `sw/sw.ts` built by `app/serwist/[path]/route.ts`): precaches every build file incl. fonts; offline copies of backgrounds/logo with Range support; offline studio/display pages from the cache first; pages that can't reach the server go to their offline versions
- [x] "Download for offline" (planner + services list): service, all songs, church themes, the uploaded backgrounds they use, logo, studio + display pages and every file they load → IndexedDB + Cache Storage
- [x] Verification: everything read back (sizes checked for media), per-file status on failure; "Ready offline ✓" only after verification; "changed since download" warning
- [x] Offline studio (`/studio/offline?service=`) and display (`/display/offline?session=`) run entirely from local data; list of downloaded services at `/studio/offline`
- [x] Reconnect sync: offline planner edits save when back online (user told); if the server changed meanwhile, the server wins and the offline edits are kept as a recoverable draft
- [x] E2E: download → `context.setOffline(true)` → present a full service (lyrics, uploaded background, logo, display refresh); reconnect sync both ways
- [x] Owner request: six moving built-in backgrounds (seamless loops)

## M3 task checklist

- [x] Church creation (`create_church()`), workspace switcher lists churches + "Create a church", church settings (name, city, country, default language, about)
- [x] Church settings: logo (projector logo screen) + default theme
- [x] Invites by email (Mailer interface: Resend, Mailpit in development, otherwise a copyable link), accept page (`invite_preview()` + `accept_invite()`), members screen (change role, remove, leave, revoke invites; DB enforces the Section 6 rules)
- [x] `services` + `service_items` (all item kinds), RLS + integration tests, planner UI (drag reorder + move buttons, duplicate, notes, copy last Sunday, draft → ready, autosave with last-write-wins conflict warning)
- [x] Studio presents real services (`/studio/<serviceId>`): songs (usual order, a saved singing order, or one section only), custom slides, scripture (reference under the text), announcements, blank; "quick" set kept
- [x] Studio slide edits → org arrangement override (Spec §9.5): "Singing order" in the studio saves the church's own order; the song is untouched
- [x] `themes` + `backgrounds` tables (org themes, uploads to private storage with MIME/magic-byte checks, size caps, video fallback), background favourites, theme per service item, entitlement placeholders
- [x] E2E: a worship leader builds a service, an operator on another account presents it; outsiders see nothing; copy + conflict warning; logo, uploads, video fallback, church theme per item, studio singing order. Cross-tenant RLS tests for services, themes, backgrounds, favourites and the storage bucket
- [x] Owner requests: church-name footer on slides (toggle + left/centre/right), cross logo (app, favicon, projector logo screen)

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

### Session 3 — 2026-12-01 (M1: songs and search)

**Finished:** all M1 tasks above.

- DB: `supabase/migrations/20261201000100_songs.sql` (tables, triggers, search keys), `20261201000200_songs_rls_and_rpc.sql` (grants, RLS, `save_song`, `search_songs`, `find_similar_songs`, `touch_recent_song`, `delete_song`); `supabase/seed.sql` (demo categories/artist/songs).
- Lib: `lib/search/ethiopic.ts`, `lib/songs/{sections,arrangement,paste-import,queries,actions}.ts`, `lib/validation/song.ts`.
- UI: `components/ui/{popover,command,combobox}.tsx`, `components/songs/**` (library controls, song list, reader, editor with paste dialog, sections, singing order, autosave hook), pages `library`, `songs/new`, `songs/[id]`, `songs/[id]/edit`; dashboard shows recent songs and favourites; nav has Library.
- Found and fixed while testing: soft delete via UPDATE is rejected by RLS when the row stops being readable → `delete_song()` RPC; per-IP sign-in limit too low for shared IPs (carrier-grade NAT, church Wi-Fi) → raised; search results now show the matching lyric line.

**Tests (final run, all fresh):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean · `pnpm build` compiled successfully
- `pnpm test` → **10 files, 182/182 passed** (new: Ethiopic search keys, paste-import parser, arrangements, song schema)
- `pnpm test:integration` → **3 files, 94/94 passed** (new: SQL↔TS search-key parity over every Ethiopic code point; songs/catalogue RLS for every role, cross-tenant, publishing blocked, soft delete, search ranking/filters/homophones, duplicates, favourites, recent)
- `CI=1 pnpm test:e2e` (production build) → **13/13 passed**; also 13/13 twice against `next dev`.

**Known issues / follow-ups:** first GitHub Actions run still unconfirmed (no API access from the container). Owner must run `pnpm install` (new deps) and `pnpm db:reset` (new migrations + seed) after pulling.

**Next task:** M2, first item: the slide engine in `lib/slides` with unit tests, then the presentation sync protocol.

### Session 4 — 2026-12-01 (M2: Worship Studio + display)

**Finished:** all M2 tasks above, plus the owner's request to keep adding new song lyrics easy: the studio has a **New song** quick add (paste lyrics → preview → saved to the workspace → added to the set), and every song page has **Present** (opens the studio with that song).

- Lib: `lib/slides/engine.ts`; `lib/presentation/{schema,aspect,autofit,keyboard,backgrounds,themes,presenter,display-model,sync,channel}.ts`; `lib/studio/actions.ts`.
- UI: `components/presentation/{stage,background-layer,particles-canvas,fitted-text}.tsx`, `components/display/display-client.tsx`, `components/studio/{studio,set-panel,slide-grid,appearance-panel,display-button,use-presentation-sync}.tsx`; routes `app/studio/*`, `app/display/*`; sidebar "Worship Studio"; "Present" on song pages.
- Infra: `proxy.ts` handles un-prefixed `/studio` (signed-in only) and `/display` (public, same-browser data only); login keeps the full `next` URL (query included); `i18n/request.ts` falls back to the saved language cookie.
- Found and fixed while testing: a key pressed the instant slides appeared could be lost (presenter state lagged the grid by one effect) → layout-effect sync; two presenter instances in one millisecond shared an epoch → unique epochs; auto-fit preferred giant text that broke lyric lines → keeps each line whole unless impossible.

**Tests (final run, all fresh):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean · `pnpm build` compiled successfully
- `pnpm test` → **12 files, 247/247 passed** (new: slide engine 23, presentation core 42)
- `pnpm test:integration` → **3 files, 94/94 passed** (unchanged)
- `CI=1 pnpm test:e2e` (production build) → **20/20 passed** (new: 7 studio tests); studio suite also 24/24 with `--repeat-each 4 --retries 0`.

**Known issues / follow-ups:** first GitHub Actions run still unconfirmed from the container. Owner needs `git pull` + `pnpm install` (no new DB migrations in M2).

**Next task:** M3, first item: church creation + church settings, then invites and the members screen.

### Session 5 — 2026-12-01 (M3: churches, invites, services; footer + cross)

**Finished:**

- Owner requests: **church-name footer** on slides (Appearance → Footer: on/off + left/centre/right; only for church workspaces; text area shrinks so lyrics never overlap it) and a **small cross logo** (sidebar brand, browser icon `app/icon.svg`, gold cross on the projector logo screen). Screenshot-checked on the projector window.
- DB: migration `20261202000100_churches_and_services.sql` — `create_church()`, `invite_preview()`, `services`, `service_items` (+ integrity trigger), `save_service()` (conflict check), `copy_service()`, `delete_service()`, RLS.
- Lib: `lib/churches/{queries,actions}.ts`, `lib/email/mailer.ts`, `lib/services/{schema,queries,actions}.ts`, `lib/studio/{set-entries,service}.ts`, `buildTextSlides()` in the slide engine; autosave hook made generic (conflict state) and `SaveIndicator` shared.
- UI: `/church/new`, `/church/[slug]/{members,settings}`, `/invite/[token]`, `/services`, `/services/new`, `/services/[id]` (planner), `/studio/<serviceId>`; sidebar Services + Church; switcher "Create a church".
- Found and fixed while testing: a `"use server"` file exported a schema object (production build failed) → kept private; the display's full-screen hint sat over the new footer → moved to the top.

**Tests (final run, all fresh, this session):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean · `pnpm build` compiled successfully
- `pnpm test` → **13 files, 260/260 passed** (new: services 13; footer tests in presentation)
- `pnpm test:integration` → **4 files, 105/105 passed** (new: services/churches RLS 11)
- `CI=1 pnpm test:e2e` (production build) → **22/22 passed** (new: 2 services tests)

**Known issues / follow-ups:**

- Signed-in pages stream behind `loading.tsx`, so a not-found service returns HTTP 200 with the not-found page (no data shown). Fine for security; revisit if SEO/status codes matter for app pages.
- "Today" for upcoming/past services uses the server's date (no per-church time zone yet).
- First GitHub Actions run still unconfirmed from the container.
- Owner needs `git pull`, `pnpm install`, then **`pnpm db:reset`** (new migration; this erases local data) and restart `pnpm dev`.

**Next task:** M3 remaining — `themes` + `backgrounds` tables with uploads (and video fallback), church logo + default theme, theme per service item, then studio slide edits → arrangement override.

### Session 6 — 2026-12-01 (owner request: bulk song import)

**Context:** the owner asked to fill the app with real Ethiopian gospel singers, albums and lyrics from the internet. Declined (Spec §2: lyrics are copyrighted; "never seed, scrape, or reproduce real Gospel lyrics"), and the owner chose a **bulk import** so each church can bring in the songs it already has.

**Finished:**

- Library → **Import songs** (`/songs/import`): Word (.docx), PowerPoint (.pptx) and text (.txt) files (several at once, drag and drop) plus pasting a whole collection. Files are read in the browser; nothing is uploaded except the chosen songs.
- Songs are found by headings, numbered titles (1. 2. 3. / ፩. ፪.), two empty lines or page breaks, a `===` line, or one song per file — "Automatic" picks per file and the user can override. Each song goes through the same lyrics parser as the editor (verses, chorus, repeats → singing order).
- Preview: edit titles, untick songs, see the lyrics; flags songs with no lyrics, songs that appear twice, and songs that look like ones already in the workspace (left out by default, with a link to the existing song). Singer(s), album and rights can be set once for all.
- Clear messages for old .doc/.ppt files, PDFs, damaged files, files over 15 MB, and documents typed with old non-Unicode Amharic fonts (Visual Geez / Power Geez legacy).
- Import runs in batches of 25 with progress, then shows how many were saved and lists any that failed.
- Lib: `lib/import/{extract,split,candidates,actions}.ts`; UI: `components/songs/import/song-importer.tsx`, `app/[locale]/(app)/songs/import/page.tsx`; rate limit `importBatchesPerUser`.
- Found and fixed while testing: the duplicate check silently refused keys longer than 20 characters (keys include the file name) → limit raised.

**Tests (final run, all fresh, this session):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean · `pnpm build` compiled successfully
- `pnpm test` → **14 files, 278/278 passed** (new: import 18)
- `pnpm test:integration` → **4 files, 105/105 passed** (unchanged; songs are written through the already-tested `save_song`)
- `CI=1 pnpm test:e2e` (production build) → **23/23 passed** (new: Word + PowerPoint + pasted import, singer and rights for all, re-import recognises existing songs)

**Next task:** unchanged — M3 remaining (org themes + background uploads, church logo/default theme, studio slide edits → arrangement override).

### Session 7 — 2026-12-01 (M3 finished: themes, uploads, logo, singing order)

**Finished:**

- DB: migration `20261203000100_themes_backgrounds_media.sql` — `themes`, `backgrounds` (uploads), `background_favorites`, `organizations.default_theme_id`, `service_items.theme_override_id` (FK + same-church check), `save_service` writes item themes, private `org-media` bucket (50 MB, image/video allow-list) with per-church folder policies (backgrounds: editors; logo: owners/admins).
- Uploads: server checks role, type, size and storage quota → browser uploads straight to storage with a one-time signed URL → server reads the first bytes and the real size (magic bytes) before recording it; anything wrong is deleted. Signed URLs (12 h) for presenting.
- `lib/entitlements` (placeholder limits until M5: images 5 MB, videos 50 MB, 1 GB per church), `lib/media/{validate,queries,actions,upload-client}.ts`, `lib/themes/actions.ts`, `lib/presentation/resolve.ts`, `saveChurchOrderAction`.
- Studio appearance panel: **Church themes** (apply, save current look, update, delete, make church default) and **Church backgrounds** (upload image/video, favourites, delete, storage used). Uploaded images/videos play on the projector; a video or image that can't load falls back to the built-in background chosen before it. The church logo replaces the cross on the logo screen.
- Planner: a theme per item (used while that item is live). Church settings: logo upload/remove and default theme. Studio: "Singing order" dialog saves the church's own order.

**Tests (final run, all fresh, this session):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean · `pnpm build` compiled successfully
- `pnpm test` → **15 files, 287/287 passed** (new: media/themes 9)
- `pnpm test:integration` → **5 files, 121/121 passed** (new: themes, backgrounds, favourites, default theme, item theme, storage bucket 16)
- `CI=1 pnpm test:e2e` (production build) → **25/25 passed** (new: logo + uploads + video fallback + church theme per service item; studio singing order saved for the church only)

**Known issues / follow-ups:**

- An upload that is sent to storage but never confirmed (browser closed mid-way) leaves an orphan file; a cleanup job comes with M7.
- Entitlements are placeholders; M5 reads them from `plans`/`subscriptions`.
- Owner needs `git pull`, `pnpm install`, then **`pnpm db:reset`** (new migration; erases local data) and restart `pnpm dev`.

**Next task:** M4 — Offline + PWA (service worker, offline service packages incl. songs, themes and uploaded backgrounds, verification, offline presenting, reconnect sync).

### Session 8 — 2026-12-01 (M4: offline + PWA; moving backgrounds)

**Finished:**

- Owner request: **moving backgrounds** — six seamless loops drawn in code (flowing aurora, moving light rays, gentle waves, drifting clouds, rising light, flowing silk), shown first in the studio with a ▶ mark. `lib/presentation/motion.ts`, `components/presentation/motion-canvas.tsx`. Screenshot-checked; a test proves each loop ends exactly where it starts.
- M4 as listed above. New: `sw/sw.ts`, `app/serwist/[path]/route.ts`, `app/manifest.ts`, `lib/offline/{constants,package,actions,store,download}.ts`, `components/offline/{offline-download,offline-studio,offline-display}.tsx`, `app/studio/offline`, `app/display/offline`, `components/pwa/register-service-worker.tsx`.
- Found and fixed while testing: the display rejected offline background/logo paths (its schema only accepted full URLs) → now accepts exactly `/offline-media/<file>`.
- Owner report after M4: "This page couldn't load" when presenting. Reproduced: the local database was missing the M3 migration (`relation "public.themes" does not exist`). Fixed by making the studio open without church themes/backgrounds when they can't be loaded, with a clear server log line telling developers to run `pnpm db:reset`. Re-ran: unit 309/309, e2e 27/27.

**Tests (final run, all fresh, this session):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean (app + service worker) · `pnpm build` compiled successfully (service worker: 64 precache entries)
- `pnpm test` → **17 files, 309/309 passed** (new: moving backgrounds 14, offline helpers 7, offline media paths 1)
- `pnpm test:integration` → **5 files, 121/121 passed** (unchanged)
- `CI=1 pnpm test:e2e` (production build) → **27/27 passed** (new: present a downloaded service with the network off; reconnect sync)

**Known issues / follow-ups:**

- Offline needs a production build and a browser with service workers (all current Chrome/Edge/Firefox/Safari); the app must have been opened once online.
- Song search and adding new songs need the internet; offline the studio presents the downloaded service (its songs can still be reordered/removed for that session).
- A download is a snapshot: edits to songs after downloading are noticed only through the service's own "changed since download" check — download again before Sunday after editing songs.
- Owner needs `git pull`, `pnpm install` (new dependencies), restart. No new migration.

**Next task:** M5 — Billing and entitlements (owner decisions on payment providers first; see Concerns #5).

### Session 9 — 2026-12-01 (owner request: no account needed to find and present public songs)

**Finished:**

- Anyone, signed in or not, can search the public library, read public songs and present them in the Worship Studio (`/studio/quick`) with the built-in themes and moving backgrounds, on a second screen too. Only adding/importing/editing songs, favourites, churches, services, uploads and offline downloads need an account (`lib/auth/routes.ts` decides; pages check again).
- Guest top bar (`components/layout/guest-shell.tsx`): Songs, Worship Studio, language, Sign in, Register. Home page: "Find songs and present — no account needed" + "Open the Worship Studio". Library: public songs only + "register free to add your own songs" banner. Studio: "Register to add your own songs" instead of New song; no church themes/backgrounds.
- Server: guest studio search and song loading return public, approved songs only (RLS + explicit filter), rate-limited per IP (`guestStudioPerIp`, 600 per 10 min).
- Earlier the same day: the studio now opens even if church themes/backgrounds can't load (owner's "This page couldn't load" — a local database missing the M3 migration).

**Tests (final run, all fresh, this session):**

- `pnpm format:check` clean · `pnpm lint` 0 errors / 0 warnings · `pnpm typecheck` clean · `pnpm build` compiled successfully
- `pnpm test` → **18 files, 313/313 passed** (new: who-needs-an-account rules 4)
- `pnpm test:integration` → **5 files, 121/121 passed** (anon access to public songs and nothing else was already covered)
- `CI=1 pnpm test:e2e` (production build) → **31/31 passed** (new: guest finds and presents a public song; adding songs/personal pages ask to sign in; private songs stay invisible to guests even by direct link or `?add=`; signed-in users keep their full library)

**Note for the owner:** the public library only contains songs whose rights are confirmed (today the three demo songs). It grows as songs with written permission or in the public domain are added (moderation is M6).

**Next task:** M5 — Billing and entitlements (waiting for the owner's payment-provider decision).

### Session 10 — 2026-12-03 (going live paused; run on the owner's computer)

- Going live on free plans was started: the owner bought mezmur23.com (with IONOS Web Hosting Plus, which can't run the app but provides the domain and mailboxes); a personal cloud environment "mezmur" was created with a Supabase access token. Creating the Supabase project was refused by Supabase's free limit (2 active projects); the owner then chose to run Mezmur on their own computer first. Nothing was created or changed on their Supabase or Vercel accounts.
- New `pnpm local` (`scripts/local.mjs`): checks Docker, starts the local database (retries while it wakes up), writes `.env.local`, applies new database changes **without erasing data** (`supabase migration up`), builds and starts. Verified end to end in a fresh container, including a simulated pending migration on a database with 124 existing accounts (all kept).

### Session 10 (continued) — singer and album list

- Owner asked to copy all songs from wikimezmur.org: declined without written permission (see DECISIONS); the owner reports WikiMezmur gave permission — waiting for the written permission text and its scope, and ideally an export file.
- Added a sourced catalogue of **16 Ethiopian gospel singers and 31 albums** (`data/catalog/ethiopian-gospel.json`, names and titles only, `unverified`, doubtful titles flagged for review) and `pnpm catalog:import` (idempotent; part of `pnpm local`). Visible to everyone in the library's singer/album filters and the song editor.
- Tests: `pnpm test` → 19 files, 318/318 (new: catalogue data 5) · `pnpm test:integration` → 121/121 · `CI=1 pnpm test:e2e` → 31/31 · lint/typecheck/format clean · import run twice: 16 + 31 added, then 0 added (no duplicates); guests can read them.

### Session 11 — 2026-12-05 (going live)

- Owner approved going live on mezmur23.com and chose: delete the empty "BereketNegash's Project" (Singapore; checked first: 0 tables, 0 users, 0 files) to free Supabase's second free slot; the owner changes DNS at IONOS themselves. grace-saves was not touched.
- **Supabase** project `mezmur` created (`eu-central-1`, ref `nohmnkhsqsdeivocgtte`). New `pnpm db:deploy` applied all 8 migrations through the Management API (one transaction each, recorded in `supabase_migrations.schema_migrations`) plus the demo songs (`--seed`); a second run applied nothing. Singer list loaded with `pnpm catalog:import` (16 + 31 added; second run 0 added). Security advisor: all 19 public tables have RLS; remaining warnings are the intended permission-checking RPCs (`invite_preview`, `accept_invite`, `create_church`, `delete_service`, `delete_song`) and `private.rate_limits` (server-only, no policies by design).
- Auth: site URL `https://mezmur23.com`, redirect allow-list for mezmur23.com and www, password ≥ 8 with letters and digits, email confirmation on, 6-digit codes, sign-in limits raised (Concern #4). Bilingual templates refused by Supabase until custom SMTP is set (free plan) — to push once the owner connects the IONOS mailbox.
- **Vercel** project `mezmur` (Hobby, Node 22, functions in `fra1`); settings set through the API (secret key copied Supabase → Vercel as a sensitive variable, never printed). Released with new `pnpm deploy:prod --confirm` (Vercel CLI upload; pushes don't deploy). Domains mezmur23.com + www (308 → apex) added. `vercel.json`: region + daily cron → new `GET /api/health`, which keeps the free database from pausing.
- New `pnpm test:live` (`playwright.live.config.ts`: the two read-only guest tests against the live site).
- Tests: `pnpm test` → 19 files, 318/318 · lint/typecheck/format clean · `pnpm test:live` against https://mezmur-mauve.vercel.app → 2/2 (find a song and present it; account pages ask for sign-in), on both releases · `GET /api/health` → `{"ok":true,"database":"ok"}` served from `fra1`. Integration and E2E suites not re-run: no migration or existing app code changed this session.
- **Owner to do:** (1) IONOS DNS: `A @ → 76.76.21.21`, delete any `AAAA @`, `CNAME www → cname.vercel-dns.com`; (2) create a mailbox (e.g. no-reply@mezmur23.com) and enter it under Supabase → Authentication → Emails → SMTP; then the templates get pushed and sign-up emails reach everyone. Optional: Resend for invitation emails (until then the app shows the invite link to copy).
- Free-plan limits recorded in README: Vercel Hobby is non-commercial; Supabase Free has 1 GB of file storage for everyone, so the media entitlement placeholder (1 GB per church) can't hold for many churches on this plan.

### Session 11 (continued) — mezmur23.com connected

- Owner changed the IONOS DNS (`A @ → 76.76.21.21`, `CNAME www`; no `AAAA`) and connected the mailbox no-reply@mezmur23.com as Supabase's SMTP (smtp.ionos.com:587). Vercel reports both domains configured; Let's Encrypt certificate issued; `www` and `http` redirect (308) to `https://mezmur23.com`.
- Bilingual confirmation and password-reset email templates pushed (accepted now that custom SMTP is set).
- Checks on the real domain: `pnpm test:live` → 2/2 · `/api/health` → 200 · a real sign-up on https://mezmur23.com/am/register (with no-reply@mezmur23.com) created the account, sent the confirmation email through IONOS (`confirmation_sent_at` set) and showed “ኢሜይልዎን ይመልከቱ”. The test account and its empty workspace were then deleted (database back to 0 accounts, 3 demo songs, 17 artists).

### Session 12 — 2026-12-05 (homepage redesign + search engines)

- Owner asked for the most beautiful homepage possible and for keywords so people find the site faster. **Not released yet**: waiting for the owner's go-ahead.
- **New homepage** (`app/[locale]/(marketing)/page.tsx`, `components/marketing/*`), am + en, static and rebuilt hourly:
  - sticky translucent header and a dark hero with the gold cross and a gradient headline;
  - a song search box that opens the library (`/library?q=`), "Start presenting now" (quick studio, no account) and "Browse songs";
  - an animated product picture: a projector cycling three original lyric slides, with the church name, under an overlapping Worship Studio card whose matching thumbnail lights up. Pure CSS; stands still for visitors who prefer less motion; on phones the card sits under the projector;
  - 8 feature cards, an "Amharic search" showcase (ሐ/ሃ/ሀ spellings and Latin "yesus" → ኢየሱስ), three steps with gold numerals (Ethiopic numerals in Amharic), an offline section, singer chips from the catalogue (each opens the library filtered to that singer), a 7-question FAQ, a closing call to action and a full footer.
  - Every link goes to a real page or section (checked by E2E). Checked on desktop and phone (390 px and 360 px, no sideways scrolling).
- **Search engines**:
  - Titles, descriptions and keywords in both languages; canonical + `hreflang` (with `x-default`) on the homepage, library and song pages.
  - Song pages get their own title ("… — lyrics" / "… — የመዝሙር ግጥም") and a description from the first lines. Private and demo songs and filtered library views are `noindex`.
  - Open Graph/Twitter share pictures (`public/og/mezmur-{am,en}.png`, `pnpm og:images`).
  - JSON-LD (Organization, WebSite with site search, WebApplication, FAQPage).
  - `/robots.txt` keeps account areas, studio, projector and API out; `/sitemap.xml` lists the homepages, the library and public approved non-demo songs, refreshed hourly.
  - Optional verification meta tags via `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `NEXT_PUBLIC_BING_SITE_VERIFICATION` (documented in `.env.example`); README explains Search Console + Bing steps.
- `lib/supabase/public.ts`: cookie-less read client for public pages (homepage singers, sitemap, `/api/health`), so these stay static/cacheable.
- Tests:
  - `pnpm lint` clean · `pnpm typecheck` clean · `pnpm format:check` → "All matched files use Prettier code style!"
  - `pnpm test` → 20 files, 330/330. New: `seo.test.ts` 12, covering the site address, canonical/hreflang, share image, keywords, lyric descriptions, JSON-LD escaping and graph, and robots rules. The i18n guard now allows the three English subtitle lines of the bilingual demo slide.
  - `pnpm test:integration` → 121/121.
  - `CI=1 pnpm test:e2e` → 38/38. New: `home.spec.ts` 7, covering homepage search → library, buttons and anchors, FAQ, no sideways scroll on phones, metadata/canonical/hreflang/share image/JSON-LD, robots.txt + sitemap.xml, and noindex on filtered library and demo songs.
  - No console errors on /am, /en or the phone view.
- No new dependencies. Lighthouse not run (not installed; would be a new tool download).
- **Released 2026-12-05 with the owner's approval** (`pnpm deploy:prod --confirm`; no database changes). Checked on https://mezmur23.com:
  - `pnpm test:live` → 2/2;
  - `/am`, `/en`, `/robots.txt`, `/sitemap.xml`, `/og/mezmur-{am,en}.png` → 200;
  - `/api/health` → `{"ok":true,"database":"ok"}`;
  - canonical and share image use `https://mezmur23.com`; the sitemap lists 4 pages (the live database only has demo songs, which are left out);
  - the new homepage renders with the singer list and no console errors.
- **Owner to do after release:** verify mezmur23.com in Google Search Console (DNS TXT at IONOS) and submit the sitemap; import into Bing Webmaster Tools.
- Owner reports the Search Console steps finished (2026-12-05). The TXT record couldn't be checked from the cloud session, whose network only resolves addresses. Fetched as Googlebot: `/sitemap.xml`, `/robots.txt`, `/am`, `/en` and `/am/library` → 200; `/am` carries no `noindex`.

### Session 13 — 2026-12-05 (owner request: Sermon verses, step 1 of 4)

- Owner asked for **Sermon verses**: a presenter enters their own Bible verses before a sermon and shows them like song lyrics. There is no built-in Bible; every verse is typed or pasted by the church. Four steps, each shown to the owner before the next: (1) data model + entry form + paste splitting, (2) automatic slide splitting + preview, (3) slide design, (4) service order + presenting controls.
- Paused for this: "add more real songs". Real Amharic lyrics need public-domain status or written permission (SPEC); the owner hasn't chosen a source yet. Nothing was imported.
- **Step 1 done (not released, migration only on the local database):**
  - Migration `20261206000100_sermon_verses.sql`:
    - `verse_lists` holds the title and slide settings (`slide_mode` auto/fixed, `verses_per_slide` 1–6) and is soft-deleted.
    - `verse_list_items` has one row per verse: reference, verse number, text and `break_before` (auto/before/join, for step 2's "move to previous/next slide").
    - RLS: every church member reads; owners, admins and worship leaders write (same as services). Column grants; anon gets nothing.
    - RPCs: `save_verse_list` (atomic, conflict check, max 500 verses), `copy_verse_list`, `delete_verse_list`.
  - `lib/verses/reference.ts`: reads "ሮሜ 5፥1-5", "ዮሐ. 3:16", "1ኛ ቆሮንቶስ 13፡4–7", "መዝሙረ ዳዊት 23". Unreadable references are kept as typed.
  - `lib/verses/split.ts`: splits pasted text into verses.
    - Formats: "1 …", "1. …", "[1] …", "1) …", one paragraph, numbers stuck to words, superscripts and Ethiopic numerals ፩–፻.
    - Only consecutive numbers count as verse numbers, so "40 ቀን", "3ኛው" and "1ኛ ቆሮንቶስ 13፥4" stay text.
    - Text without numbers splits by line when the line count matches the reference.
    - Shows a warning when the text's numbers don't match the reference.
  - Pages `/verses`, `/verses/new` and `/verses/[id]` (sign-in required, `noindex`, "Sermon verses" in the sidebar):
    - list with copy;
    - editor with title, "Add verses" form (live preview of the split, count, mismatch warning), autosave, conflict handling, copy and delete;
    - verse rows: drag and drop (mouse, touch, keyboard), move up/down, edit reference/number/text, delete.
    - On phones the row buttons sit under the verse so the text keeps the full width.
  - Test verse text is placeholder wording written for the tests (no Bible text).
- Tests:
  - `pnpm lint` clean · `pnpm typecheck` clean · `pnpm format:check` → "All matched files use Prettier code style!"
  - `pnpm test` → 21 files, 357/357. New: `verses.test.ts` 27, covering references, Ethiopic numerals and every paste format.
  - `pnpm test:integration` → 6 files, 130/130. New: `rls/verses.test.ts` 9, covering who reads and writes, atomic reorder/edit/delete, 40 verses OK and 501 refused, invalid values, cross-church hijack, conflicts, copy and soft delete. `routes.test.ts` also covers `/verses`.
  - `CI=1 pnpm test:e2e` → 40/40. New: `verses.spec.ts` 2. It pastes, checks the preview and mismatch, drags, moves, edits, deletes, reloads, copies and deletes a list; signed-out visitors are sent to log in.
  - Screenshots checked on desktop and phone (390 px, no sideways scrolling).
- No new dependencies (dnd-kit was already used by the service planner).
- **Release needs the owner's approval** and includes the new migration (`pnpm db:deploy`), after the remaining steps.

### Session 13 (continued) — Sermon verses, step 2 of 4

- Owner approved step 1 and asked for step 2 (automatic slide splitting + preview). **Not released.** No database change in this step: it uses the `slide_mode`, `verses_per_slide` and `break_before` columns from step 1.
- `lib/verses/layout.ts`: verse slide geometry, shared by the splitter and the renderer.
  - Settings: comfortable text size (6.2% of the screen's shorter side ≈ 67 px at 1080p), equal 6% margins left and right, line height, reference line, verse gap.
  - Text width is estimated from character widths measured in Noto Sans Ethiopic. A 16:9 slide holds 7 lines of ≈ 36 Amharic characters comfortably; 4:3 holds narrower lines.
- `lib/verses/slides.ts`:
  - **Automatic:** as many whole verses per slide as fit comfortably, over the fewest slides, evenly filled (like lyrics: 3 + 2, not 4 + 1).
  - **Fixed:** 1–6 verses per slide.
  - A new passage (book/chapter) starts a new slide.
  - A verse too long for one slide is split at a sentence end (else a clause mark, else between words) into even parts, each on its own slide. The verse number shows only on the first part.
  - Each slide gets its reference: "ሮሜ 5፥1-3", "ሮሜ 5፥1-2, 5", "ሮሜ 5፥5; ዮሐ. 3:16". References that can't be read are shown as typed.
  - **Move to previous/next slide** fixes only the slides involved: the first verse "before", the rest "join", and the next slide keeps its start. Everything else stays automatic. "Back to automatic" clears it.
  - Deleting or reordering a verse never merges two hand-arranged slides.
  - `balanceWeights` was moved out of the lyrics engine so both use the same balancing.
- Editor: **Verses | Slides** tabs (with counts). The Slides tab has:
  - layout (Automatic / Fixed number + 1–6), saved with the list;
  - preview screen shape (16:9 / 16:10 / 4:3, preview only);
  - every slide drawn to scale with its reference and small verse numbers, left-aligned with equal side margins, in Noto Sans Ethiopic;
  - "Part 1 of 2" on split verses, and a warning on slides holding more than fits comfortably;
  - arrow buttons under each slide to move its first verse back or its last verse forward.
  - `VerseSlideView` sizes everything in container units, so step 3 can reuse it on the projector.
- Measured in the real font, across all preview slides: the fullest slide used 82% of the available height, and no text ran past the sides.
- Tests:
  - `pnpm lint` clean · `pnpm typecheck` clean · `pnpm format:check` → "All matched files use Prettier code style!"
  - `pnpm test` → 22 files, 383/383. New: `verse-slides.test.ts` 26, covering capacity by screen shape, the width estimate vs. the measured font, wrapping, auto packing (5 → 1, 12 → 4+4+4, 3+2), never past comfortable, new passage → new slide, fixed counts, overfull flag, long-verse splitting (sentence/clause/word, even parts), references, moves (previous/next/new last slide/across books/edge-only/not into split verses), automatic after a move, reset, delete/reorder keeps arranged slides apart.
  - `pnpm test:integration` → 6 files, 130/130.
  - `CI=1 pnpm test:e2e` → 41/41. New in `verses.spec.ts`: automatic slides and references; the text really fits each preview in Chromium; moving verses (incl. across books); saved after reload; back to automatic; fixed 3 per slide saved; a long verse split into "Part 1 of 2" / "Part 2 of 2" without overfull slides.
  - Screenshots checked on desktop and phone (390 px, no sideways scrolling).
- No new dependencies.

### Session 13 (continued) — Sermon verses, step 3 of 4

- Owner asked for step 3 (slide design). **Not released.** No database change.
- **Verse slides are drawn by the projector's own stage** (`components/presentation/fitted-verses.tsx`, used by `Stage`), so the preview, the studio and the projector window look the same:
  - the reference on top (theme colour, with a thin rule after it), then each verse on its own line with a small raised number;
  - always left-aligned, with equal space left and right (6% of the width, or the theme's margins when they are larger) and room for the church-name footer;
  - the theme's background, font (sans/serif), weight, colour, shadow, text box and top/middle/bottom position;
  - one comfortable size on every slide (≈ 67 px at 1080p); only a crowded slide gets smaller text, just enough to fit.
- Protocol: a slide can carry `verses` (reference + numbered verses). It also keeps plain `lines`, so a projector window that is still open from before this release shows the verses as plain text instead of breaking. `lib/verses/present.ts` turns a verse slide into stage content.
- Slides tab:
  - each slide card is the real stage, drawn when it comes near the screen (a long list has many backgrounds);
  - a **theme picker**: the look the studio on this computer is showing now, the church's saved themes (default marked) and the built-in themes. It starts with the studio's look and screen shape and remembers the choice on this computer. Preview only; on the projector the studio's look applies, like songs;
  - the "more text than fits" notice is now a warning (amber), not an error.
- **Bug fix (also affects songs on the live site):** with "reduce motion" switched on in the computer's settings, auto-fit measured the old text size, so long lyric lines could run off the screen (measured: 151 px instead of 37 px). Slide text no longer has CSS transitions (`app/globals.css`). The E2E tests now cover lyrics and verses with reduce motion on.
- Test fix: the duplicate-song integration test depended on luck (more than five songs with the same title in one church, only five returned in no fixed order); it now uses a song of its own.
- Measured in Chromium, every preview slide for 7 themes × 3 screen shapes: equal margins (6.0% / 6.0%), full comfortable size, nothing past the edges, fullest slide 88%; crowded slides (6 per slide) shrank to 63 px and 55 px and fit. Phone (390 px): no sideways scrolling.
- Tests:
  - `pnpm lint` clean · `pnpm typecheck` clean · `pnpm format:check` → "All matched files use Prettier code style!"
  - `pnpm test` → 23 files, 399/399. New: `verse-design.test.ts` 16 (payload and plain lines, key changes with the text, English detection, protocol limits, malformed verses rejected, display update when only verses change, text area with theme margins and footer, theme list order, starting theme, studio margins, extra screen shape).
  - `pnpm test:integration` → 6 files, 130/130 (three runs in a row).
  - `CI=1 pnpm test:e2e` → 43/43. New: verse slides use the studio's look and shape (Daylight, 4:3), switching to Golden changes colour, background and font and is remembered, a crowded slide gets smaller text and still fits — all with reduce motion on; long lyric lines fit with reduce motion on. The step 2 slides test now checks the real stage (fits, full size, equal margins, left-aligned, verse numbers).
- No new dependencies.

### Session 13 (continued) — Sermon verses, step 4 of 4

- Owner asked for step 4 (service order + presenting). Two new migrations: `20261206000200_service_item_verses_kind.sql` (new item kind `verses`) and `20261206000300_service_verse_items.sql` (`service_items.verse_list_id`, checks, `save_service` and `copy_service`).
- Planner:
  - new **"Sermon verses"** button: pick one of the church's verse lists (title, verse count, last change), or open "Prepare a new verse list" in a new tab — the picker picks it up when you come back;
  - the item card shows the list (changeable), its verse count and "Open the verses"; it can be moved, duplicated, themed and given notes like any item;
  - a list deleted after planning is flagged on the card and left out of the next save.
- Database: a `verses` item needs a list of the same church; operators can't plan; "copy last Sunday" keeps the lists and leaves out deleted ones; removing a list for good clears the reference.
- Studio:
  - verse lists sit in the set between songs and announcements; the slides fit the studio's screen shape, margins, the item's theme and the footer (same count as the editor's preview);
  - slide cards show the reference and the verses with small numbers;
  - same controls as lyrics: → / ↓ / PageDown / Space / clicker forward, ← / ↑ / PageUp back, **B** black screen, **C** hides the words and keeps the background, L logo, number + Enter to jump;
  - a verse corrected in another tab reaches the studio when its window regains focus; the set's edit link opens the list in a new tab.
- **"Present"** on a verse list opens the quick studio of the list's church with the list added and selected (`/studio/quick?verses=<id>`).
- **Offline:** the verses travel inside the service's set entries, so a downloaded service shows them with no network.
- Test fix: two E2E checks of the studio's "Slide 1 of N" now accept Amharic or English. The studio follows the saved language cookie, and a request still in flight from the Amharic dashboard the test had just left could switch it back (it happened several times in this session before the fix; a person doesn't leave a page that fast).
- Tests:
  - `pnpm lint` clean · `pnpm typecheck` clean · `pnpm format:check` → "All matched files use Prettier code style!"
  - `pnpm test` → 24 files, 411/411. New: `verse-service.test.ts` 12 (verses item needs a list; save payload; older items still parse; set entries keep the verses, drop malformed ones, fall back on bad slide settings; fresh verses merged without needless changes; projector payload with reference and numbers; an edit makes a new slide; per-slide language; next/previous across items; black and clear).
  - `pnpm test:integration` → 6 files, 134/134. New in `verses.test.ts`: 4 (list between items, visible to owner/operator/member, not to outsiders; missing, other church's, wrong item kind and operator saves refused; a deleted list: re-save works, can't be picked again, copy leaves it out; copy keeps lists, removal for good clears the reference).
  - `CI=1 pnpm test:e2e` → 44/44. New: plan a service with a verse list between an announcement and a blank slide, present it on the projector window with →, PageDown, ↓, ←, B, C; a corrected verse reaches the studio; a deleted list is flagged in the planner and skipped in the studio; "Present" from the list. The offline test now also downloads and shows a verse list with the network off.
- No new dependencies.

- **Released 2026-12-06 with the owner's approval:**
  - `pnpm db:deploy` applied the three Sermon Verses migrations (`20261206000100`, `…0200`, `…0300`) to the live project; a second run found 0 new. Checked on the live database: row-level security on `verse_lists` and `verse_list_items`, `service_items.verse_list_id` present, item kind `verses` present.
  - `pnpm deploy:prod --confirm` → deployment ready at https://mezmur23.com. This also released step 3's fix for lyrics running off the screen with "reduce motion" on (the rule is in the live stylesheet).
  - Checked live: `pnpm test:live` → 2/2; `/am`, `/en`, `/api/health` (`{"ok":true,"database":"ok"}`), `/studio/quick`, `/robots.txt`, `/sitemap.xml` → 200; `/am/verses` signed out → 307 to sign-in. No test account was created on the live site, so the verse screens themselves were not clicked through there.
  - From a cloud session the release scripts need `NODE_USE_ENV_PROXY=1` (Node's built-in `fetch` otherwise skips the proxy that adds the saved Supabase and Vercel tokens) and placeholder token values in the usual format.

## Deliverables checklist (Spec §13)

- [ ] Source code, typed and linted (ongoing; clean as of M0)
- [ ] SQL migrations + RLS policies + RLS tests (M0 + M1 tables done)
- [x] Auth, organizations, roles, invites
- [x] Song editor, paste-import, arrangements, Ethiopic search
- [x] Worship Studio + audience display + sync recovery
- [x] Themes, typography, backgrounds, transitions
- [x] Service planner
- [x] Offline PWA with verified downloads
- [ ] Billing, plans, entitlements, data export
- [ ] Public library + moderation + takedowns + audit log
- [ ] Platform admin dashboard
- [ ] Marketing site + pricing + legal placeholders (am/en)
- [ ] Unit, integration, and E2E tests running in CI (workflow pushed; first run not yet confirmed)
- [ ] README, ARCHITECTURE, DEPLOYMENT, `.env.example` (README incl. going-live steps + .env.example done)
- [ ] Remaining tasks and required external credentials list
