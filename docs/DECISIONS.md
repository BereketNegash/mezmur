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
