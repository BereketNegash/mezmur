# Architectural decisions

One line per decision: **what** — _why_. Newest at the bottom of each section.

## Tooling and versions (session 1, 2026-11-27)

- **Next.js 16.4.6, React 19.3.1, Node 22, pnpm 10.28** — latest stable at setup time.
- **TypeScript 6.0.3, not 7.0** — TS 7 (native port) isn't supported by `typescript-eslint` yet (peer range `<6.1.0`); 6.0 is the latest JS-based release.
- **`noUncheckedIndexedAccess` on top of `strict`** — catches undefined array/record reads; this matters in the slide engine and the sync protocol.
- **ESLint 9 (flat config) + `eslint-config-next`** — ESLint 10 isn't in `eslint-config-next`'s tested range yet.
- **`cacheComponents` and `partialPrefetching` turned off** (the template enables them) — nearly every route reads the Supabase session cookie, and next-intl doesn't document Cache Components support; the classic static/dynamic model is lower risk. Revisit in the M7 performance pass for marketing/public pages.
- **`proxy.ts` instead of `middleware.ts`** — Next 16 renamed the convention; proxy always runs on Node.
- **Vitest 5 with `unit` and `integration` projects** — one runner; integration tests need the local Supabase stack and run separately.
- **Playwright pinned to 1.63.0** — matches the Chromium preinstalled in the build container, and CI installs the same version.
- **Prettier + `prettier-plugin-tailwindcss`** — consistent formatting and sorted Tailwind classes.
- **`pnpm env:local` (Node script) instead of a bash script; `.gitattributes` forces LF line endings** — the owner develops on Windows, where Git converts to CRLF by default and a bash script wouldn't run from PowerShell. Replaced `scripts/write-local-env.sh` (2026-12-01).
- **Supabase CLI 3.4 as a dev dependency** — reproducible local stack in dev and CI (`pnpm db:start`). Studio, analytics, edge runtime and vector buckets are disabled locally to keep startup light.

## Dependencies (one-line justifications)

- `next-intl` — the spec's i18n choice; App Router support with locale routing.
- `@supabase/ssr`, `@supabase/supabase-js` — the spec's data access layer, with cookie-based sessions for SSR.
- `zod` — shared client/server validation.
- `react-hook-form`, `@hookform/resolvers` — forms with the Zod resolver.
- `radix-ui` — the unified Radix primitives package that shadcn/ui now builds on.
- `class-variance-authority`, `clsx`, `tailwind-merge` — the standard shadcn/ui component variant utilities.
- `lucide-react` — the spec's icon set.
- `sonner` — the toast primitive used by shadcn/ui.
- `tw-animate-css` — enter/exit animations for Radix overlays (shadcn/ui default for Tailwind v4).
- `server-only` — makes importing server modules (secret key, admin client) into client bundles a build error.
- `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` — the spec's drag-and-drop choice; accessible keyboard sensor included.
- `cmdk` — the command/list primitive behind shadcn/ui's Combobox; we pass our own Ethiopic-aware filter.
- Dev: `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/*` — unit/component tests. `@playwright/test` — E2E. `supabase` — local stack and type generation. `prettier-plugin-tailwindcss` — class sorting.

## Design and UI

- **No design skill installed; following Spec §7.**
- **shadcn/ui-style components written by hand in `components/ui`** — same API and Radix base as shadcn, without a runtime dependency on the shadcn registry; tokens come from our CSS variables.
- **Security headers set in `next.config.ts`; `upgrade-insecure-requests` only when `NEXT_PUBLIC_SITE_URL` is https** — a local production build must still reach a plain-http local Supabase.
- **Fonts self-hosted with `next/font/local` from committed woff2 files** (`assets/fonts`, OFL licences included) — builds and offline caching don't depend on Google Fonts. Noto Sans/Serif Ethiopic variable (Ethiopic subset) + Inter variable (Latin subset); Latin glyphs come from Inter, and the browser falls back to Noto for Ethiopic glyphs.
- **Dark-first tokens on `:root`, light theme via `[data-theme="light"]`** — the app/studio are dark, and marketing/reading mode can opt into light.
- **A unit test checks WCAG AA contrast for every text/background token pair** — accessibility regressions in `globals.css` fail CI.
- **Combobox is deferred to M1** — its first real use is the artist/category pickers in the song editor; building it unused would be speculative.
- **Form pattern: react-hook-form (instant client validation) + `useActionState` Server Action (authoritative validation)** — forms work without JavaScript, and validation messages are translation keys shared by both sides.

## i18n

- **`localePrefix: 'always'` (`/am/...`, `/en/...`)** — explicit and cache-friendly, simpler proxy matching.
- **The browser's `Accept-Language` is ignored; `/` goes to the `NEXT_LOCALE` cookie's locale, else `am`** — many users in Ethiopia run English-language browsers, so header detection would undercut "Amharic first". `proxy.ts` strips the header before next-intl sees it.
- **Locale-less paths in auth email links (`next=/dashboard`) are prefixed with the user's saved `preferred_locale`** — the link is often opened on another device that has no cookie.
- **Language preference stored in the `NEXT_LOCALE` cookie and `profiles.preferred_locale`** — the cookie drives routing; the profile restores it after login on a new device.

## Database and security

- **Every table in `public` has RLS on; privileges are granted explicitly per role** — defence in depth on top of RLS. `anon` gets no privileges on M0 tables.
- **Profiles are readable by self and by people who share an organization** — member lists need names; nobody else can enumerate users.
- **Personal organization slugs are `u-<12 hex chars>`** — unique, non-identifying, and stable.
- **Role-change rules are enforced by a trigger** (no self-promotion, only owner/admin change roles, admins can't grant/revoke `owner`, last owner can't be demoted or removed) — the database is the final authority, so the UI can't bypass them.
- **Invites are accepted through a `security definer` RPC `accept_invite(token)`** — the invitee isn't a member yet and must not be able to read invites directly; the RPC checks the token hash, expiry and that the email matches the signed-in user.
- **Invite tokens are stored as SHA-256 hashes** — a database leak doesn't reveal usable invite links.
- **Postgres-backed rate limiter (`rate_limits` table + `rate_limit_hit()` function)** behind a `RateLimiter` interface — no extra service needed; can be swapped for Upstash later.
- **Auth runs through Server Actions** — validation and rate limiting stay on the server. The hosted Supabase Auth per-IP limits must be raised because GoTrue sees the server's IP (see PROGRESS concerns #4).
- **`platform_admins.is_super_admin boolean` + a `permissions text[]` checked against a fixed list** — the spec asks for granular permissions "with a super-admin flag"; a check constraint rejects unknown permission names.
- **The membership guard only applies role rules when `current_user = 'authenticated'`** — trusted `security definer` functions (invite acceptance, sign-up bootstrap) and server credentials run as other roles. Last-owner protection applies to everyone except cascading deletes.
- **Account deletion removes the user's personal organization; church organizations are kept** — church data must never vanish because one member left.
- **The rate limiter fails open if the database call errors** — a limiter outage must not lock everyone out of signing in; Supabase Auth's own limits still apply, and the failure is logged.
- **`suppressHydrationWarning` on form controls and buttons only (Input, Textarea, HiddenField, Button, Select/menu triggers)** — Edge autofill and password managers add attributes like `fdprocessedid` before hydration; React would flag every form. Scoped to those elements so real mismatches elsewhere still surface.
- **Missing Supabase settings degrade gracefully instead of throwing** — `getCurrentUser()` returns null, auth actions return `common.errors.notConfigured`, auth pages show a banner, and language switching never touches the database (cookie first, profile save is best effort). Found when the owner ran the app without `.env.local`.
- **Email confirmation uses the token-hash flow (`/auth/confirm?token_hash=…&type=…`)** — works across devices/browsers, unlike PKCE code exchange which needs the original browser's verifier cookie.

## Songs and search (M1, session 3)

- **Search keys are computed in Postgres (`public.search_key`) and mirrored in TypeScript; the SQL fold strings are generated from the TS table** — one source of truth; a parity test runs every Ethiopic code point through both.
- **Homophone folds: ሐ/ኀ→ሀ, ሠ→ሰ (incl. ሧ→ሷ), ዐ→አ, ፀ→ጸ (orders 1–7), plus ሃ→ሀ and ኣ→አ** — the spec's four families plus the 1st/4th-order spellings Amharic writers use interchangeably. 8th (labialized) forms are only folded where both families share the same sound.
- **Accents are stripped with `normalize(NFKD)` + a combining-mark range instead of `unaccent`** — identical behaviour in SQL and JS (unaccent's dictionary has no JS twin); only ASCII and Ethiopic letters/digits survive into the key.
- **Matching = every query word appears in titles+lyrics+artists (trigram-indexed `LIKE`), ranked title > first line/chorus > lyrics > artist; fuzzy `<%` word-similarity fallback only when nothing matches** — partial words and partial lines work, typos still find something. Whole-word bonus uses space-padded keys rather than a `simple` tsvector (equivalent, one less index).
- **`search_songs`, `save_song`, `find_similar_songs`, `touch_recent_song` are `security invoker`** — RLS decides what each caller can see or write; no permission logic duplicated in app code.
- **`save_song(jsonb)` writes song + sections + default arrangement + artists in one transaction, with client-generated UUIDs** — autosave is idempotent and sections keep stable ids for arrangements.
- **Search-key maintenance via statement-level triggers with transition tables** — one refresh per song per statement instead of per section row.
- **Clients never write `visibility`, `status`, approval columns, search keys or `deleted_at` (column-level grants)**; soft delete goes through `delete_song()` — an UPDATE that hides a row from its own SELECT policy is rejected by RLS.
- **Catalogue rows (categories/artists/albums) have nullable `organization_id`: null = platform (readable by all, written only with server credentials), otherwise org-scoped** — the spec makes them org-scoped in M1 and platform-curated later (M6).
- **Arrangements are per organization with one default per (song, organization); operators may edit them** — studio slide edits become org-level overrides (Spec §9.5) without touching the song.
- **Library scopes: "My songs" = personal workspace, "Church songs" = the active church (or first church), "Public library" = approved public songs; the Church tab is hidden for users without a church** — matches the spec's tabs without dead UI.
- **Demo seed songs are platform-owned, public, approved, `permission_granted`, with `source_note` starting "DEMO DATA"** — they satisfy the public-visibility constraint honestly (we wrote them) and are badged "Demo content" in the reader.
- **Per-IP auth rate limits raised (sign-in 120/5 min, sign-up 30/h, emails 60/h); per-account limits unchanged (10 sign-ins/5 min per email)** — Ethio Telecom's carrier-grade NAT and church Wi-Fi put many people behind one IP; per-account limits are what stop password guessing.
- **Reading preferences (text size, light/dark) are per device in localStorage** — no account round trip, works offline; synced settings can come later.

## Worship Studio and display (M2, session 4)

- **Studio and display live outside `/[locale]` with their own root layouts; their language comes from the saved `NEXT_LOCALE` cookie** — Spec §4 ("no locale chrome"); `i18n/request.ts` falls back to the cookie when the URL has no locale.
- **`/studio/quick` is an ad-hoc set kept in localStorage per workspace until services exist (M3)** — the studio can be used now without inventing the M3 schema early; M3 adds `/studio/<serviceId>`.
- **The display route needs no sign-in** — it shows only what the presenter window in the same browser sends over BroadcastChannel/localStorage; it never fetches data.
- **One reference stage (1920 px on the long side) scaled with CSS for every surface** — the studio previews and the projector render identically, and auto-fit is deterministic regardless of window size.
- **Auto-fit keeps each lyric line on one row whenever possible; wrapping only when even the smallest size can't fit; a manual font size acts as a maximum** — matches how lyrics are sung and still guarantees "never clip" (Spec §9.6).
- **Slide balancing weighs lines by graphemes (`Intl.Segmenter`, 42 per line) and minimises the fullest slide, filling earlier slides first on ties** — 10 lines → 4+3+3, never a lonely last line; nothing is ever split mid-line or mid-grapheme.
- **A blank line inside a section is a slide break, like `---`** — pasted lyrics often use blank lines for stanza breaks within a section.
- **Messages carry `epoch` (presenter instance) + `seq`; the display applies only newer ones; epochs are `ms × 1000 + counter`** — a reloaded presenter always wins, stale or duplicate messages are ignored, and two instances in one millisecond can't collide.
- **The presenter mirrors its latest snapshot to localStorage; the display restores from it (and its own sessionStorage) before asking for a snapshot** — refreshing the display shows the current slide immediately, even if the presenter is slow or gone.
- **Showing a slide lifts "clear" and "logo"; "black" stays on until lifted** — black is the safety state (prayer, technical trouble) and lets the operator move ahead unseen.
- **"." also blacks the screen** — common presentation clickers send "." for their black-screen button.
- **Built-in themes and backgrounds are code, not database rows** — versioned with the renderer, available offline, nothing to license; M3 org themes reference them by id.
- **Presenter items are synced into the reducer with `useLayoutEffect`** — the state must match the slide grid before paint so no key press is lost.

## Churches, invites and services (M3, session 5)

- **Churches are created through `create_church()` (security definer): it inserts the church and the owner membership together, caps owned churches at 10, and makes an unguessable slug (`c-` + 10 hex)** — clients can't insert memberships directly, and slugs don't leak church names in URLs.
- **The newly created or joined church becomes the active workspace (cookie)** — that's what the user wants to work in next.
- **Mailer interface with three modes: Resend (`RESEND_API_KEY` + `EMAIL_FROM`), Mailpit in development, otherwise "not configured"; the members screen always shows the invite link to copy** — invites work today without email credentials (Spec §0: missing credentials → interface + clear state). No new dependency: Resend is called over HTTPS.
- **Invite tokens are 32 random bytes (base64url); only their SHA-256 is stored; `invite_preview()` shows church, role and status to anyone holding the link** — the accept page can explain itself before sign-in without exposing other invites.
- **Invite links use the church's default language** — the person invited most likely shares it.
- **`service_items` carry `section_id` ("only the chorus") next to `arrangement_id`; a trigger checks the song belongs to the church or is approved-public, and that the arrangement/section belong to that song** — Spec §9.4's "specific section only" without trusting the client.
- **Service saves are one `save_service()` call with client UUIDs; a save based on an older `updated_at` is refused (`service_conflict`) unless the user chooses "Keep my version"** — last-write-wins with a conflict warning (Spec §9.4), and autosave stays idempotent.
- **The planner reuses the song editor's autosave hook (made generic) and doesn't `revalidatePath` on save** — revalidating would re-render the planner on every keystroke pause; list pages are dynamic anyway.
- **Song items whose song was deleted or hidden are shown as "no longer available" and left out of saves and of the studio** — the database would refuse them, and presenting a removed song would be wrong.
- **Custom slides and announcements show their text (or the title when the text is empty); scripture shows the reference as the secondary line; blank is one background-only slide** — the simplest predictable mapping; the title is for the team's order of service.
- **In the studio, songs added to a planned service are for that presentation only (badged "Added in studio") and kept in this browser while the saved service is unchanged** — the planner stays the source of truth; a refresh doesn't lose the operator's additions.
- **Studio live-position recovery is keyed by tab session + set (quick or service id)** — moving between sets in one tab can't restore a position from another set.
- **Church-name footer: part of the theme (`footer.enabled`, `footer.align`), drawn only for church workspaces and hidden on the logo screen; the text area shrinks by the footer's height** — lyrics auto-fit around it and can never overlap it.
- **Logo: a simple Latin cross drawn as SVG (`components/layout/cross-mark.tsx`), gold on the projector logo screen, white on the brand tile and favicon** — owner's request; original artwork, no asset licensing.
- **Services "upcoming/past" use the server's calendar date** — simplest; per-church time zones can come with church settings.

## Bulk song import (session 6)

- **No scraped or pre-loaded real lyrics, singers or albums** — the owner asked for it; declined per Spec §2 (lyrics are copyrighted by their writers and singers). Churches import the songs they are entitled to use, into their private workspace.
- **New dependency: `fflate` 0.8.2** — .docx/.pptx are zip archives; fflate is tiny, dependency-free, well maintained and works in the browser. Text is pulled from the XML with a small tokenizer instead of a full Word/PowerPoint library (mammoth etc. are far larger and we only need paragraphs, headings and slide titles).
- **Files are read in the browser; only the chosen songs are sent** — privacy (whole hymnals stay on the computer), no upload limits or storage, works on slow connections. Only the needed XML parts are inflated, with size caps (15 MB file, 60 MB XML), and the file type is decided from the bytes (zip / OLE / PDF signatures), not just the name.
- **Splitting rules: headings → numbered titles (≥ 5, strictly increasing) → two empty lines / page break → one song per file; `===` always separates; PowerPoint decks are one song unless slide titles change** — covers the common shapes of church lyric files; "Automatic" is a heuristic, so the rule is shown per file and can be overridden. Section-label headings ("Chorus", "ቁጥር 2") stay in the lyrics; a title repeated on every slide is not a new song.
- **A song's first line is its title when a blank line or a label follows it; otherwise the first lyric line doubles as the title** — matches how worship songs are named when files have no separate title.
- **Each song is parsed with the editor's paste parser and saved with `save_song` in batches of 25 (rate-limited per user)** — identical results to pasting by hand, one tested write path, and RLS decides where the user may write.
- **Possible duplicates (`find_similar_songs` on title or first line) and repeats within the same import are unticked by default, not blocked** — the user decides; nothing is silently skipped.
- **Old non-Unicode Amharic fonts are detected (legacy font names + almost no Ethiopic letters) and the file is held back with instructions to convert it** — importing would store unreadable Latin "garbage"; converting legacy encodings ourselves is a separate project.
- **Rights default to "Not sure yet" (like the editor) and can be set for the whole import** — the church declares its own rights; songs stay private either way.

## Themes, backgrounds and media (M3, session 7)

- **Uploads go browser → storage with a one-time signed upload URL; the server checks before (role, allow-listed type, size cap, quota) and after (magic bytes and real size via a ranged read) and deletes anything that fails** — 50 MB videos never pass through the Next.js server (proxy body limits, slow Ethiopian uplinks), yet nothing unchecked is ever recorded (Spec §6).
- **Background rows are inserted only with server credentials (no client insert grant)** — a row exists only for a file that passed the checks.
- **One private bucket `org-media`, folders `<org id>/backgrounds/…` and `<org id>/logo/…`; storage policies: members read, editors upload/delete backgrounds, owners/admins the logo** — tenant isolation in the database, matching who may change church settings.
- **Signed URLs (12 h) travel inside the background settings to the display; saved themes store only `upload:<id>` (+ a built-in fallback)** — the display still never fetches data or needs a session, and saved themes never hold expiring URLs.
- **Video/image failure → the built-in background that was selected before the upload (stored as `fallback`)** — Spec §9.7's automatic fallback with a sensible, user-chosen look.
- **Themes and background favourites: editors and operators may save them (like singing orders); uploads: editors; the church default theme and logo: owners/admins** — operators run the studio on Sunday; storage and branding stay with leaders.
- **Uploaded backgrounds and themes are hard-deleted (file + row)** — they are media/configuration, not authored content; deleting must free storage quota. Items or defaults that pointed at them fall back (FK `on delete set null`, built-in fallback).
- **A church theme applies the look but keeps this projector's screen shape and margins** — the shape belongs to the room, not the theme.
- **Theme per service item is used only while that item is live; the studio's current look applies to everything else** — operators can still adjust the look live; planned items keep their chosen theme.
- **The studio starts from this browser's last look for the workspace, else the church default theme** — a new laptop gets the church look; an operator's adjustments persist on their machine.
- **Studio "Singing order" edits the church's default arrangement for that song (the same one the editor and planner use); hidden for items that use a planner-chosen order or a single section** — Spec §9.5 without ambiguity about which order changes.
- **Entitlements module with placeholder limits (images 5 MB, videos 50 MB, 1 GB per church, all features on) until M5** — limits are enforced on the server today through one module; M5 swaps the source to `plans`/`subscriptions` without touching callers.

## Offline + PWA (M4) and moving backgrounds (session 8)

- **New dependencies: `serwist` + `@serwist/turbopack` 9.5.13, `idb` 8.0.4, `esbuild` 0.25.12 (dev)** — the spec's choice (Serwist + idb). `@serwist/turbopack` is Serwist's supported path for Next.js 16 builds with Turbopack (no webpack plugin): a route handler builds `sw.js` with esbuild at build time. 9.5.13 rather than the newest 9.6.0 (one week old) for a settled release. `idb` is a tiny typed wrapper over IndexedDB.
- **The service worker is built as a classic script (IIFE), not an ES module** — module service workers aren't supported everywhere yet.
- **Service worker only in production builds** — in development, caches would hide code changes.
- **Precache patterns set explicitly to include `.woff2`** — Serwist's defaults leave fonts out, and Ethiopic fonts are essential offline.
- **Offline shells are two dedicated pages (`/studio/offline`, `/display/offline`) that read everything from IndexedDB, not cached copies of the normal pages** — the normal studio is server-rendered with signed URLs and needs a session; a shell that only reads local data can't go stale or leak another service's data. A page that can't reach the server is redirected to its offline version.
- **"Download" saves the shells _and_ every file they reference (scripts, styles, fonts found in the HTML, its inline payload and the CSS) into the app's own cache** — the precache is replaced when the app updates; a downloaded service must keep working until it is downloaded again.
- **Verification reads every cached file back (and checks media sizes) and requires the service worker to control the page; only then `verifiedAt` is set** — Spec: never "ready" before verification passes.
- **Offline media live at `/offline-media/<file>` (served by the service worker from the media cache, with Range support for video); the display accepts exactly that pattern besides https URLs** — stable URLs across studio/display windows and refreshes, no blob URLs tied to one window.
- **Only backgrounds a service can show are downloaded (church themes, favourites, the browser's current look) plus the logo** — a church may store a gigabyte of videos; Sunday needs a few.
- **Offline, the studio presents the package only: no song search, no saving themes/orders/uploads** — those need the server; nothing is silently queued. Planner edits made while offline are the "pending edits" synced on reconnect.
- **Reconnect rule: server wins; the offline version is kept as a draft in IndexedDB with "Use my offline changes" / "Discard"** — Spec §9.8 exactly; the draft survives reloads until the user decides.
- **Moving backgrounds are seamless loops drawn on a small canvas (≤ 640 px long side, 30 fps, scaled up), not video files** — original artwork, a few KB of code, sharp at any screen shape, work offline with nothing to download, and light enough for old laptops; churches that want real footage can upload their own looping videos. The built-in count now exceeds the spec's "15–20" by the six moving loops (owner request).
- **The studio opens even if church themes/backgrounds can't be loaded (built-in looks only), logging why** — presenting must not fail because of optional extras; the log names the usual cause (a local database missing a migration: run `pnpm db:reset`).

## Guest access (session 9)

- **No account needed to search, read and present public songs; an account is needed to add songs and for everything personal or church-wide** — owner request; the spec's free tier already includes reading the public library, and presenting public songs costs nothing to serve. One list of sign-in rules (`lib/auth/routes.ts`) drives the proxy; each page still checks on the server.
- **Guests use the same `/studio/quick` with a guest workspace id; their set and look stay in this browser only** — no account, nothing stored on the server; the same studio code path.
- **Guest server actions return only public, approved songs (database rules plus an explicit filter) in plain section order, rate-limited per IP** — they are open endpoints now; per-IP limits are generous because whole congregations share one address.
- **The signed-in `(app)` layout shows a simple guest top bar when nobody is signed in instead of redirecting** — the library and song pages serve both; account-only pages redirect via the proxy and `requireUser`.

## Singer and album catalogue (session 10)

- **Real Ethiopian gospel singers and their albums are added as facts only — names in Ge'ez script and English, album titles and years — with sources, no lyrics, no biographies, no photos, all marked `unverified`** — owner request. Names and titles are public facts; inventing profiles of real people is what the spec forbids, so nothing is added that a source doesn't state, and uncertain entries are left out (e.g. no albums where none could be confirmed).
- **The catalogue lives in `data/catalog/ethiopian-gospel.json` and is loaded by `pnpm catalog:import` (also part of `pnpm local`), not in `seed.sql`** — `seed.sql` is for demo data only; the same file can load a production database later; it is reviewable and versioned. Entries are matched by singer slug and album title, updated in place, never deleted.
- **Album titles come from sources' Latin transliterations and were written in Ge'ez script by us; doubtful ones carry `"review": true`** — someone who knows the albums should confirm them; artists become `verified` only when confirmed.
- **Sources stored on each singer (`links.sources`)** — anyone can check where a detail came from and correct it.
- **WikiMezmur lyrics are not copied** — the owner reports permission from WikiMezmur; before any import we need that permission in writing, its scope, and confirmation that the singers' rights are covered (the lyrics belong to their writers and singers). An export from WikiMezmur is preferred to scraping their site.

## Hosting and releases (session 11)

- **Vercel Hobby (free) + Supabase Free, both in Frankfurt (`fra1` / `eu-central-1`); IONOS keeps the domain and mailboxes** — owner wants no monthly fees; IONOS Web Hosting Plus is PHP/static hosting and can't run a Next.js server; Frankfurt is the closest supported region to Ethiopia and also serves Europe; app and database in the same region keeps each page's database calls fast. Vercel Hobby is non-commercial: billing (M5) needs Vercel Pro or another host.
- **Releases are deliberate (`pnpm deploy:prod --confirm`, Vercel CLI upload), not automatic on every push** — the spec requires the owner's approval for production deploys, so pushing code must not change the live site; it also avoids needing Vercel's GitHub app on the repository. Vercel CLI is run with `pnpm dlx vercel@66.5.0` (pinned, not a project dependency).
- **Live database changes go through Supabase's Management API (`pnpm db:deploy`), one transaction per migration, recorded in `supabase_migrations.schema_migrations`** — works over HTTPS with an access token (no database password or direct Postgres connection, which cloud sessions can't reach); a failing migration changes nothing; `supabase db push` sees the same history.
- **Daily Vercel cron → `GET /api/health` (one public read)** — Supabase Free pauses a project after 7 days without activity, which would take the site down for churches during a quiet week; the route doubles as a status check and exposes no data.
- **Hosted sign-in limits raised (`rate_limit_otp` 300, `rate_limit_verify` 300, `rate_limit_token_refresh` 1800 per 5 min per IP)** — sign-in and token refresh run on our server (Server Actions, proxy), so Supabase sees a handful of Vercel addresses and its per-IP defaults (30/30/150) would apply to everyone at once (Concern #4). Our own per-IP and per-email limiter stays in front.
- **Secrets never pass through chat or the repository** — the Supabase secret key was copied from Supabase's API straight into Vercel's settings as a "sensitive" variable without being printed; the database password was generated, used once and discarded (it can be reset in Supabase if a direct connection is ever needed).
- **Bilingual email templates need custom SMTP on the free plan** — Supabase refuses template changes while its built-in mailer is used (which also only delivers to the project's team). Until the IONOS mailbox is connected, the default English emails are used; `/auth/confirm` handles both link styles.

## Homepage and search engines (session 12)

- **The homepage is a static page rebuilt hourly (`revalidate = 3600`), not rendered per visit** — it is the page most visitors and every search engine see first; static HTML is fastest on slow connections in Ethiopia and costs nothing on the free plan. The only database read (the singer list) can wait an hour.
- **The product picture in the hero is real markup and CSS, not a screenshot or video** — it stays sharp on every screen, translates with the page, weighs a few kilobytes, and needs no JavaScript; it stands still for visitors who prefer less motion. Its lyric lines are original lines written for the illustration (no real song is reproduced).
- **Section reveal uses CSS scroll-driven animation behind `@supports (animation-timeline: view())`, no JavaScript** — browsers without it simply show everything; nothing is hidden waiting for a script.
- **Search-engine work lives in `lib/seo.ts` (canonical + `hreflang`, share images, JSON-LD, descriptions) with `app/robots.ts` and `app/sitemap.ts`** — one tested place; every public page states its canonical address in its own language with `x-default` = Amharic (the default language).
- **Filtered library pages (`?q=`, `?artist=`…) and demo songs are `noindex`, and demo songs are left out of the sitemap** — endless filter combinations would count as duplicate pages, and placeholder text shouldn't appear in search results. Private pages (dashboard, editor, studio, projector) are disallowed in `robots.txt` and `noindex`.
- **Keywords target how people actually search: “mezmur”, “መዝሙር”, “የመዝሙር ግጥም”, “Amharic gospel lyrics”, “Ethiopian worship songs”, “church projection software”…** — in both languages' messages. Google ignores the keywords tag, but Bing reads it a little; what matters more is that these words appear in the visible titles, headings and FAQ, which they do.
- **Link-preview images are static PNGs in `public/og/`, drawn by `pnpm og:images` with the app's own fonts in headless Chromium** — dynamic `next/og` image generation would need the Ethiopic font loaded into the image renderer on every request; static files are cached by every social network and cost nothing. No new dependency: Playwright is already a dev tool.
- **Public pages read Supabase with a cookie-less client (`lib/supabase/public.ts`)** — reading cookies would make the sitemap, homepage and health check render per request; the publishable key and RLS only ever return public rows.
- **Search Console ownership is proven with a DNS TXT record at IONOS (recommended), with optional `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `NEXT_PUBLIC_BING_SITE_VERIFICATION` meta tags** — the DNS method covers the whole domain and needs no release; the env vars exist for owners who prefer the tag.
- **No new dependencies this session.**

## Sermon verses (session 13)

- **No built-in Bible; every verse comes from the presenter** — owner's requirement; it also avoids Bible translation copyrights (most Amharic translations are not public domain). Book names are free text, not a list.
- **One database row per verse (reference + verse number + text), not one row per passage** — verses must be reordered, edited, deleted and moved between slides one by one; slide ranges like "ሮሜ 5፥1-3" are rebuilt in step 2 from neighbouring verses with the same book and chapter.
- **`break_before` (auto / before / join) on each verse, and `slide_mode` + `verses_per_slide` on the list** — "move this verse to the previous/next slide" (step 2) is stored as a forced break or a join on the verse, so the automatic layout can still adapt to the projector's size.
- **Same permissions and save pattern as services** — owners, admins and worship leaders edit; every church member (including operators) reads and presents; atomic `save_verse_list` with a conflict check, copy and soft delete. Max 500 verses per list (no realistic sermon gets close).
- **Paste splitting only trusts chains of consecutive numbers** — Amharic text often contains numbers ("40 ቀን", "3ኛው", "1ኛ ቆሮንቶስ 13፥4"); requiring 1-2-3… (or clearly marked "[n]"/"n." numbers) avoids cutting a verse at an ordinary number. A warning, not a refusal, when the text's numbers don't match the reference.
- **Tests use placeholder sentences, not Bible text** — same rule as demo songs; nothing in the repository reproduces a translation.
- **No new dependencies** — dnd-kit (already used by the service planner) handles drag and drop.
- **Verse slides are filled by an estimate of the text's size, not by measuring it in the browser** — the same pure function gives the same slides in the editor, the studio, the projector and the tests; widths per character class were measured once in Noto Sans Ethiopic and lean slightly wide, and "comfortable" is 85% of the lines that physically fit. The browser test checks that every preview really fits.
- **Automatic layout balances slides (3 + 2, not 4 + 1), using the lyrics engine's balancing** — same number of slides as filling each one to the top, but no lonely last verse; one implementation for lyrics and verses.
- **A new passage (book or chapter) always starts a new slide** — so a slide never mixes two readings unless the presenter moves a verse across on purpose (its reference then lists both: "ሮሜ 5፥5; ዮሐ. 3:16").
- **Moving a verse fixes only the slides involved** — the first verse of each involved slide is stored as "before" and the others as "join", plus "before" on the next slide's first verse; the rest of the list stays automatic, so later edits keep fitting. A joined slide may hold more than is comfortable; it is flagged, not changed behind the presenter's back.
- **Verses each start on their own line, with a small raised number** — easier to follow on a projector than one running paragraph, and the preacher can point to "verse 3". The verse number is shown only on the first part of a split verse.
- **The preview's screen shape (16:9 / 16:10 / 4:3) is not saved** — during the service the projector's own shape decides (step 4), and hand-made moves still hold because they are stored as breaks, not as slide numbers.
- **Verse slides are drawn by the shared `Stage`, with a `verses` field on the slide message, not as plain lyric lines** — the projector, the studio and the preview then share one renderer and every theme, and verse numbers and the reference get their own styling. The message keeps plain `lines` too, so an older projector window still shows the text.
- **Verse text keeps one comfortable size and only shrinks when a slide is crowded; it ignores the theme's lyric size, alignment and line spacing** — the owner asked for left-aligned verses with equal margins; the split into slides is computed for that size, and slides that change size from one to the next are harder to follow. Font, weight, colour, shadow, box, background and vertical position follow the theme.
- **Verse margins are the larger of 6% and the theme's safe area, plus the footer's space** — the same frame is used to count lines and to draw them, so the estimate and the projector agree.
- **The preview's theme is a per-computer choice (browser storage), starting from the studio's current look** — what the projector will show is the studio's look; the preview only helps check it. Nothing about it needs saving for the church.
- **Preview slides draw their stage only once near the screen** — each stage has its own background, and a church's video background would otherwise load once per slide.
- **Slide text never has CSS transitions** — the site-wide "reduce motion" rule gives every element a 0.01 ms transition, which made auto-fit measure the old size; this was a live bug for lyrics too.
- **A verse list goes into a service as a `verses` item pointing at the list (`service_items.verse_list_id`), not as a copy** — a correction made to the list before the service shows up everywhere it is used; "copy last Sunday" reuses the same list. Lists are soft-deleted, so the reference stays valid; the planner flags a deleted list and the studio skips it. `on delete set null` covers a list removed for good.
- **The service check allows re-saving an item that already points at a since-deleted list** — `save_service` upserts, and Postgres runs BEFORE INSERT triggers even when ON CONFLICT turns the insert into an update, so a list deleted while the planner is open would otherwise block every later save of that service.
- **The studio keeps each verse list's verses inside its set entry** — offline downloads already store the set entries, so verse lists work offline with no change to the package format; the studio refreshes them from the server when it opens and whenever its window regains focus (as it does for songs).
- **Verse slides in the studio are fitted to the item's screen (the studio's shape and margins, the item's theme, the footer)** — the same `verseCapacity` the editor's preview uses, so the preview and the projector split the list the same way.
- **"Present" on a verse list opens the quick studio of the list's church** — a list belongs to one church; presenting it in another workspace's studio would mix churches.
