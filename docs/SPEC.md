# Mezmur — Build Specification for an AI Coding Agent

> **How to use this file:** Save it in the repository as `docs/SPEC.md`. Tell the agent: *"Read docs/SPEC.md and docs/PROGRESS.md, then continue from the next unfinished task."* This file is the source of truth. `PROGRESS.md` holds the current state.

---

## 0. Read this first: how you must work

You are building a commercial SaaS product over many sessions. Your context will reset between sessions, so the repository itself has to carry your memory.

**Session protocol (every session, no exceptions):**
1. Read `docs/SPEC.md` (this file), then `docs/PROGRESS.md`, then `docs/DECISIONS.md`.
2. Pick the next unchecked task in the current milestone. Work on **one milestone at a time**.
3. Before you mark a task done, run `pnpm lint`, `pnpm typecheck`, and the relevant tests. Paste the real command output summary into `PROGRESS.md`.
4. Update `PROGRESS.md`: what you finished, which files changed, which tests ran (with pass/fail counts), known issues, and the next task.
5. Record any architectural decision, with a one-line reason, in `docs/DECISIONS.md`.
6. Commit in small, logical commits with clear messages.

**Hard rules:**
- Never report a test as passing unless you ran it in this session and saw it pass.
- Never put in a button, link, or menu item that does nothing. If a feature isn't built yet, leave it out of the UI.
- Never hardcode data where it belongs in the database. Seed data goes in `supabase/seed.sql` and must be clearly labelled as demo data.
- Never expose the Supabase service-role key, payment secret keys, or any other secret to client code.
- Never deploy to production, change DNS, run destructive migrations on a shared database, or turn on live payments without explicit approval from the owner.
- If a credential is missing, build the integration behind an interface, document the env var in `.env.example`, show a clear "not configured" state in the UI, and carry on with the other work.
- If the spec is ambiguous, choose the simplest reasonable option, write it down in `DECISIONS.md`, and keep going. Stop and ask only for decisions that are irreversible or that involve money or legal exposure.
- Prefer boring, well-maintained libraries. Every new dependency needs a one-line justification in `DECISIONS.md`.
- If a design skill or design-system guide is installed in your environment (for example a "UI/UX Pro Max" skill), read it before you build UI and follow it. If none is installed, follow Section 6.

---

## 1. The product

**Name:** Mezmur (working name, keep it configurable in one place)
**Tagline:** Discover. Prepare. Worship. / ያግኙ። ያዘጋጁ። ያምልኩ።

**What it is:** A browser-based worship lyrics presentation platform for Ethiopian and Eritrean churches, at home and in the diaspora. Amharic comes first and English is fully supported. It lets a church store its songs, plan Sunday services, and project lyrics on a projector, TV, or LED wall from any laptop without installing software. It keeps working when the internet goes down.

**Who pays (in priority order):**
1. **Churches and fellowships.** They pay a monthly or yearly subscription for the presentation studio, team collaboration, and offline reliability. This is the core revenue.
2. **Worship leaders and musicians.** They pay a small individual plan for personal libraries, set lists, and presenting at small gatherings, home cells, and conferences.
3. **Everyone else.** They use a free tier for reading approved public lyrics and saving favourites. This is the acquisition funnel.

**Why churches will switch from PowerPoint, ProPresenter, EasyWorship, or OpenLP:**
- Amharic renders perfectly and searches properly (Ethiopic normalization, transliteration search).
- Nothing to install. It runs on any laptop with Chrome or Edge.
- A real presenter window and a separate audience window, with keyboard controls, black screen, and clear.
- It works offline once a service has been downloaded.
- The whole worship team prepares the service together before Sunday.
- It costs far less than Western presentation software.

**The single most important rule for the product:** On Sunday morning, the presentation must never fail. If you're forced to choose between a new feature and live-presentation reliability, choose reliability.

---

## 2. Scope strategy (read carefully, because it changes the build order)

The original vision included a large public lyrics library. That is the **least** reliable revenue and the **most** legally risky part, because Ethiopian Gospel lyrics are copyrighted by their writers and singers. So:

- **The core product is church-private.** Each church enters, imports, or pastes the songs it is entitled to use. Those songs live only inside that church's workspace. This is what churches pay for, and it works from day one with no licensed catalogue.
- **The public library is a later, curated layer.** It only ever contains songs whose rights status has been confirmed (public domain, or with written permission from the rights holder) and that an administrator has approved. Community submissions never go public automatically.
- **Demo content:** Seed the database only with original placeholder songs that you write yourself, clearly titled "Demo Song 1 / ማሳያ መዝሙር ፩" and so on, attributed to "Demo Artist". Never seed, scrape, or reproduce real Gospel lyrics, and never invent fake profiles of real singers.

---

## 3. Tech stack (fixed unless you record a reason to deviate)

Use the latest stable versions at setup time and record them in `README.md`.

| Concern | Choice |
|---|---|
| Framework | Next.js (App Router), React, TypeScript `strict` |
| Package manager | pnpm |
| Styling | Tailwind CSS, with design tokens in CSS variables |
| UI primitives | shadcn/ui (Radix) and lucide-react icons |
| Database / Auth / Storage / Realtime | Supabase (Postgres, Auth, Storage, Realtime) |
| Data access | `@supabase/ssr`. Server Components and Server Actions for mutations |
| Validation | Zod, shared between client and server |
| Forms | react-hook-form + Zod resolver |
| Drag and drop | dnd-kit |
| i18n | next-intl (`am` default, `en`). Every UI string goes in message files, none hardcoded |
| PWA / offline | Serwist (service worker) and IndexedDB (via `idb`) for offline service packages |
| Payments | A `BillingProvider` interface. Implement Stripe (diaspora, cards) first, and leave the design ready for an Ethiopian gateway (e.g. Chapa for ETB / Telebirr) |
| Email | Resend (behind an interface), with Supabase Auth emails for auth flows |
| Unit / integration tests | Vitest, plus the Supabase CLI local stack for RLS tests |
| E2E tests | Playwright (including multi-window tests) |
| Error monitoring | Sentry (optional, env-gated) |
| Hosting | Vercel + Supabase Cloud |
| Fonts | Noto Sans Ethiopic and Noto Serif Ethiopic (OFL), self-hosted via `next/font`. Inter or similar for Latin |

---

## 4. Architecture

```
app/
  [locale]/
    (marketing)/        landing, pricing, features, about, legal pages
    (auth)/             login, register, verify, forgot-password, reset-password
    (app)/              signed-in app shell
      dashboard/
      library/          songs visible to me: personal + my church + public
      songs/[id]/       view / edit song
      services/         service plans (playlists) list + editor
      settings/         profile, language, billing
      church/[slug]/    members, roles, themes, backgrounds, settings, billing
    (public)/           public catalogue: songs, singers, albums, categories
    admin/              platform super-admin
  studio/[serviceId]/   presenter (operator) window, no locale chrome
  display/[sessionId]/  audience window: fullscreen output only, minimal JS
  stage/[sessionId]/    (later) musician confidence monitor
  api/                  webhooks (billing), health check

lib/
  supabase/             server/client/middleware clients, generated types
  auth/  permissions/   role checks, plan-entitlement checks
  search/               Ethiopic normalization + query builders
  slides/               lyrics → slides engine (pure functions, fully unit-tested)
  presentation/         sync protocol, channel adapters, session state
  offline/              service packaging, cache verification, IndexedDB
  billing/              BillingProvider interface + Stripe implementation
  validation/           Zod schemas
components/ui | layout | songs | services | studio | display | admin
supabase/migrations/    numbered SQL migrations (the only way schema changes)
supabase/seed.sql       demo data only
tests/unit | integration | e2e
docs/SPEC.md PROGRESS.md DECISIONS.md ARCHITECTURE.md DEPLOYMENT.md
```

Keep these separate: UI components ↔ business logic (`lib/`) ↔ data access ↔ authorization. The slide engine and the sync protocol must be pure, framework-independent TypeScript so they can be tested in isolation.

---

## 5. Data model

All tables use UUID primary keys, `created_at` / `updated_at` (trigger-maintained), foreign keys, and indexes on every foreign key and filter column. Use soft delete (`deleted_at`) for user content. Media lives in Supabase Storage. Postgres only stores paths.

**Identity and tenancy**
- `profiles` (id → auth.users, display_name, avatar_path, preferred_locale)
- `platform_admins` (user_id, permissions text[]). The super-admin and granular admin permissions live here, separate from church roles.
- `organizations` (name, slug unique, logo_path, country, city, default_locale, description, type: `church` | `personal`). **Every user gets a personal organization at sign-up**, so individuals and churches share one code path.
- `organization_members` (organization_id, user_id, role, unique(organization_id, user_id)). Roles: `owner`, `admin`, `worship_leader`, `operator`, `musician`, `member`.
- `organization_invites` (organization_id, email, role, token hash, expires_at, accepted_at)

**Billing**
- `plans` (code, name, limits jsonb, features jsonb, active)
- `subscriptions` (organization_id, plan_code, provider, provider_customer_id, provider_subscription_id, status, current_period_end, trial_ends_at)
- `billing_events` (provider, event_id unique, payload jsonb, processed_at). This keeps webhook handling idempotent.

**Music**
- `artists` (name_am, name_en, slug, kind: `solo` | `group` | `choir`, bio, image_path, links jsonb, verification_status)
- `albums` (title_am, title_en, primary_artist_id, cover_path, release_year, language, copyright_owner)
- `categories` (name_am, name_en, slug)
- `songs`:
  - `owner_organization_id` (null = platform-owned public song)
  - `title_am`, `title_en`, `transliteration`, `slug`
  - `album_id`, `category_id`, `language`, `key`, `tempo` (optional, for musicians)
  - `visibility`: `private` (org only) | `public`
  - `rights_status`: `unknown` | `church_use_only` | `permission_granted` | `public_domain` | `restricted`
  - `copyright_owner`, `license_reference`, `source_note`
  - `status`: `draft` | `pending_review` | `approved` | `rejected` | `needs_revision` | `archived`
  - `submitted_by`, `approved_by`, `approved_at`, `forked_from_song_id`
  - `search_text_norm` (generated / trigger-maintained normalized text, see Section 8)
  - A check constraint: `visibility = 'public'` requires `status = 'approved'` and `rights_status IN ('permission_granted','public_domain')`
- `song_artists` (song_id, artist_id, role)
- `song_sections` (song_id, type: `verse|chorus|pre_chorus|bridge|intro|outro|refrain|tag|custom`, label, number, lyrics text, sort_order)
- `song_arrangements` (song_id, organization_id, name, sequence jsonb: an ordered array of section ids that allows repeats). This is how "Chorus ×3" works without copying lyrics.

**Community and governance**
- `submissions` (kind: `new_song|correction|new_artist|new_album`, target_id, payload jsonb, submitted_by, status, reviewer_id, review_notes, timestamps)
- `reports` (kind: `incorrect_lyrics|copyright|abuse|other`, song_id, reporter_id, description, status, resolved_by)
- `takedown_requests` (song_id, claimant_name, claimant_email, claim, evidence_path, status). Takedowns can be submitted without logging in.
- `audit_logs` (actor_id, organization_id, action, entity_type, entity_id, metadata jsonb). Written by triggers or server code, readable only by admins.

**Personal**
- `favorites` (user_id, song_id, unique), `follows` (user_id, artist_id), `recent_songs` (user_id, song_id, last_opened_at)

**Services and presentation**
- `services` (organization_id, title, service_date, notes, status: `draft|ready`, created_by). This is the Sunday plan.
- `service_items` (service_id, sort_order, kind: `song|custom|scripture|announcement|blank|verses`, song_id, arrangement_id, verse_list_id, custom_content jsonb, theme_override_id, notes)
- `themes` (organization_id null = built-in, name, settings jsonb validated by Zod: typography, layout, background ref, transition, aspect)
- `backgrounds` (organization_id null = built-in, name, kind: `image|video|gradient|css|particles`, storage_path, thumbnail_path, category, license_note, file_size)
- `presentation_sessions` (organization_id, service_id, created_by, state jsonb, updated_at). This is optional cloud mirroring for phone remote control later. The live path does not depend on it.

---

## 6. Security (enforced in the database, not just the UI)

- Enable RLS on **every** table. Default deny. Write policies with helper SQL functions such as `is_org_member(org_id)`, `has_org_role(org_id, roles[])`, `is_platform_admin(permission)`. Mark them `security definer` with a fixed `search_path`.
- Tenant isolation: a user can only read or write organization-scoped rows of organizations they belong to. This applies to songs, services, themes, backgrounds, members, and invites.
- Public (anon) users can only read songs where `visibility='public' AND status='approved'`, plus their sections, artists, albums, and categories.
- No user can approve their own submission. Status changes to `approved`/`public` happen only through a server action that checks platform-admin permission and runs with server credentials.
- Role changes: only `owner`/`admin` can change roles. Nobody can demote the last owner. Nobody can promote themselves.
- Never trust client-sent `user_id`, `organization_id` ownership, role, or plan. Derive them on the server from the session.
- Plan limits (e.g. number of members, storage, video backgrounds) are checked on the server in an `entitlements` module. The UI only reflects them.
- Uploads go to private buckets with signed URLs. Validate MIME type and magic bytes, cap sizes (images 5 MB, videos 50 MB configurable), and use storage policies scoped to the org folder.
- Rate-limit sign-up, submissions, reports, takedowns, and invites (Postgres-backed or Upstash, behind an interface).
- Webhooks: verify signatures and process idempotently via `billing_events`.
- Add security headers and a CSP in `next.config` / middleware.
- **RLS tests are mandatory.** For every major table, write integration tests against the local Supabase stack proving that: anon is blocked, an outsider is blocked, a member can read, only the right roles can write, and cross-tenant access fails.

---

## 7. Design system

**Direction:** premium, calm, dark-first, reverent. It should feel like a serious tool, not a generic AI dashboard.
- Palette: deep navy and charcoal surfaces, a single restrained accent (indigo to violet), gold reserved for rare highlights. Provide a light theme for the marketing site and reading mode.
- Define tokens as CSS variables: color (surface, elevated, border, text-primary/secondary/muted, accent, success/warning/danger), radius scale, spacing scale (4px base), shadow scale, motion durations (100/200/300ms), and z-index layers.
- Type scale: modest sizes. Ethiopic needs **more line height** than Latin (start at 1.6–1.8 for body text, and test). Never clip ascenders or descenders and never let lines overlap.
- Components (build once, reuse everywhere): Button, IconButton, Input, Textarea, Select, Combobox, Dialog, Sheet, DropdownMenu, Tabs, Table with pagination, Card, Badge, Toast, Skeleton, EmptyState, ErrorState, ConfirmDialog, AppShell with sidebar + top bar + mobile nav.
- Every data view needs four states: loading (skeleton), empty (helpful message + primary action), error (message + retry), success.
- Accessibility: WCAG AA contrast, visible focus rings, full keyboard operation, aria labels, and `prefers-reduced-motion` respected.
- Amharic is **left-to-right**. Do not apply RTL to it. Keep `dir` logic in the layout so a future RTL language works.
- Responsive: the studio is desktop-first (minimum 1280px wide, with a clear message on smaller screens). Library, song reading, service planning, and the phone remote are mobile-first.

---

## 8. Amharic text and search (get this right, because it's a selling point)

- Store lyrics and titles exactly as entered, NFC-normalized. Never alter what the user typed.
- Build a separate **search key** with `lib/search/ethiopic.ts` (mirrored in a SQL function so the database and the app agree):
  - Unicode NFC normalization.
  - Fold homophone character families to one canonical family for search only: ሀ/ሐ/ኀ → ሀ, ሰ/ሠ → ሰ, አ/ዐ → አ, ጸ/ፀ → ጸ (each across all seven orders), plus other common variants you find and document.
  - Strip Ethiopic punctuation (። ፣ ፤ ፥ ፦ ፧) and Latin punctuation, and collapse whitespace.
  - Lower-case Latin for English titles and transliterations.
- Postgres has no Amharic dictionary, so use **`pg_trgm`** GIN indexes on the normalized search key for partial and fuzzy matching of titles and lyrics. Use the `simple` text-search configuration for whole-word matches, and `unaccent` for Latin text.
- Rank by title match > first line / chorus match > other lyrics > artist/album match.
- Support searching with Latin transliteration (e.g. "yesus geta") against the `transliteration` column.
- Debounce search input (≈250ms) and paginate results.
- Write unit tests covering homophone folding, punctuation, mixed Amharic/English, and partial-line queries.

---

## 9. Feature requirements by area

### 9.1 Song management (church-private first)
- Create and edit songs with structured sections. Add, remove, and reorder sections (dnd-kit), and duplicate a section.
- **Paste-import:** paste raw lyrics and the app automatically splits them into sections on blank lines and on recognized labels (Verse/Chorus/አዝማች/ቁጥር etc.). The user confirms before saving.
- Arrangements: define the singing order (e.g. V1, C, V2, C, B, C, C) without duplicating text.
- Autosave drafts (debounced), with "saved / saving / offline" indicators.
- Duplicate detection on save: warn when the normalized title or first line closely matches an existing song in the same scope.
- Rights fields are always visible on the edit form. "Submit to public library" is a separate, explicit action that requires a permission declaration.

### 9.2 Library and discovery
- A unified library view with scope tabs: My songs · Church songs · Public library.
- Filters: artist, album, category, language, recently added, most used (per org).
- Song page: a clean lyrics reading view with an adjustable font size, plus favourite, add to service, and present now.
- Public pages (artists, albums, categories, songs) are server-rendered with SEO metadata. They list approved public content only.

### 9.3 Organizations and teams
- Every user has a personal workspace. Users can create a church organization or join one through an email invite.
- Members screen: invite, change role (with the rules from Section 6), remove.
- Church settings: name, logo, location, default language, default theme.
- A workspace switcher in the app shell.

### 9.4 Service planner
- Create a service with a title, date, and notes. Add items: songs (with arrangement choice), a specific section only (e.g. a single chorus), custom slides, scripture (manual entry for now), sermon verse lists (prepared by the church; no built-in Bible), announcements, and blank slides.
- Drag to reorder, duplicate, remove, and add per-item notes.
- Duplicate a whole service ("copy last Sunday").
- Status: draft → ready. "Download for offline" is available on any service.
- Real-time collaborative editing is **not** required. Use last-write-wins with an `updated_at` conflict warning.

### 9.5 Worship Studio (the paid core)
**Layout:** left = service items and quick library search, centre = slide grid for the selected item plus a large Preview / Live pair, right = theme / typography / background panel (collapsible), bottom bar = previous · next · slide n/N · black · clear · logo · display status · open display · exit.

**Lyrics → slides engine (`lib/slides`, pure functions):**
- Input: song sections + arrangement + layout settings (lines per slide, max characters per line, aspect ratio).
- One section produces one or more slides. Split long sections **only at line breaks**, balancing lines across slides. Never split mid-line, mid-word, or mid-grapheme cluster.
- Users can put a manual split marker in the lyrics editor (e.g. a line containing only `---`) to force a break.
- Preserve the original text exactly. Slide edits made in the studio become an org-level arrangement override, never silent changes to the song.
- Unit-test this thoroughly: short sections, long sections, a single very long line, empty lines, Ethiopic punctuation, repeated choruses, and manual markers.

**Live controls:**
- → / Space / PageDown = next. ← / PageUp = previous. Home/End. Number keys + Enter = jump. `B` = black. `C` = clear text (keep background). `L` = logo screen. Esc = exit fullscreen.
- Shortcuts are disabled while focus is in any input, textarea, or contenteditable element.
- Click any slide thumbnail to go live on it. "Preview" (operator-only) and "Live" (audience) are separate states.
- Show the next slide's text to the operator.

### 9.6 Audience display and sync (must be rock-solid)
- "Open display" opens `/display/[sessionId]` in a new window. Where the **Window Management API** is available (Chromium), offer to place it on a chosen external screen and go fullscreen. Otherwise show clear step-by-step instructions: drag the window to the projector, press F11, set the OS display mode to "Extend".
- Never claim you can control a projector automatically.
- **Sync protocol** (`lib/presentation`):
  - Transport: `BroadcastChannel`, with a fallback adapter using `localStorage` `storage` events. Both sit behind one `PresentationChannel` interface.
  - Messages are typed (Zod-validated) and versioned: `STATE_SNAPSHOT`, `SLIDE_CHANGE`, `THEME_CHANGE`, `BACKGROUND_CHANGE`, `BLACK`, `CLEAR`, `LOGO`, `PING`, `PONG`, `REQUEST_SNAPSHOT`.
  - The presenter is the source of truth and keeps the full state. The display sends `REQUEST_SNAPSHOT` on load, so **refreshing the display restores the current slide immediately**.
  - Heartbeat every 2s. The presenter shows Connected / Reconnecting / Disconnected.
  - The current session state is also persisted to `sessionStorage`/IndexedDB, so an accidental presenter refresh also recovers.
- The display window renders with no app chrome and no unnecessary JS. Text changes must not reload backgrounds or videos.
- Text auto-fit: compute the largest font size that fits the safe area for the current aspect ratio, with a manual override. Text must never clip.
- Aspect ratios: 16:9, 16:10, 4:3, 9:16 portrait, custom W:H, and wide LED presets. Letterbox correctly.

### 9.7 Themes, typography, backgrounds, transitions
- Typography controls: font family (bundled Ethiopic + Latin fonts), size/auto, weight, colour, alignment, line height, letter spacing, vertical position, max width, shadow, text box background + opacity, and a secondary-language line (show the English title or translation under the Amharic in a smaller size, optional).
- Background kinds: solid, image, animated CSS gradient, looping video (muted, `playsinline`, autoplay-safe), lightweight canvas particles.
- Background controls: brightness, overlay darkness, blur, animation speed. Favourites per org. Uploads go to org storage, subject to plan limits.
- Ship 15–20 **original** built-in backgrounds (CSS/canvas generated, or licensed CC0 assets with the license recorded) across categories: heavenly light, blue, gold, purple, water, clouds, nature, particles, minimal dark.
- If a video fails to load, fall back to the theme's static background automatically.
- Transitions: none, fade, crossfade, slide, minimal. Use CSS opacity/transform only, keep transitions ≤ 400ms, and make sure there are no dropped frames on a modest laptop.
- Themes are saved per org and selectable per service item.

### 9.8 Offline mode (a key differentiator)
- The app is a PWA (installable, with a manifest and icons).
- "Download service for offline" packages everything into IndexedDB plus the Cache Storage API: service data, all song sections, the themes used, fonts, background images and videos, and the studio/display app shell.
- **Verification step:** after downloading, read back every asset and only then mark the service "Ready offline ✓". Show per-asset status if anything fails. Never show "ready" before verification passes.
- The studio and display run entirely from local data when offline. Presenting must never wait on the network.
- When the connection returns, sync pending edits with a simple conflict rule (server wins, and the local copy is kept as a recoverable draft) and tell the user.

### 9.9 Community contributions and moderation (platform level)
- Signed-in users can submit a song to the public library, suggest corrections, suggest artists or albums, and report issues. Anyone can file a takedown request.
- Platform admin queue: review a diff of proposed vs current content, then approve, reject, or request changes with notes visible to the submitter. Admins can also verify artists, merge duplicate songs and artists, and archive.
- Submitters see their submission status and admin feedback on their dashboard.
- Approved public songs show contributor attribution and rights information.
- Every moderation action writes to `audit_logs`.

### 9.10 Billing and plans
- Plans are defined in the `plans` table, not hardcoded. Use placeholder prices that the owner sets later. Suggested shape:
  - **Free:** personal workspace, read the public library, favourites, a limited number of personal songs, present with built-in themes and a small watermark.
  - **Individual (Worship Leader):** unlimited personal songs, services, custom themes, offline mode, no watermark.
  - **Church:** organization workspace, N team members, shared library and services, custom backgrounds including video, church branding, priority support.
  - **Church Plus (later):** more members and storage, multi-campus, phone remote, stage display.
- A 14-day free trial of Church, with no card required.
- Stripe Checkout + Customer Portal for card payments. Webhooks update `subscriptions`. Design the `BillingProvider` so an Ethiopian gateway (ETB, mobile money) can be added without touching feature code.
- An `entitlements` module answers questions like "can this org do X / how many Y left". Use it on the server, and in the UI for upgrade prompts.
- Graceful downgrade: when a subscription lapses, content stays readable and exportable and paid features lock. **Never delete a church's data because of billing.**
- Data export: an org owner can export all songs and services as JSON (and as plain text for songs).

### 9.11 Platform admin dashboard
- Stats: songs (total / public / pending), artists, albums, users, organizations, active subscriptions, open reports, open takedowns.
- Sections: submissions, songs, artists, albums, categories, users, organizations, subscriptions (read-only view), reports, takedowns, built-in backgrounds, plans, audit log.
- Granular permissions from `platform_admins.permissions`, with a super-admin flag. Admin routes are protected in middleware **and** by RLS / server checks.

### 9.12 Marketing site
- Landing page: hero ("Ethiopian Gospel lyrics, beautifully presented" / Amharic equivalent), a short product demo (an animated mock of the studio + display), features, an offline reliability section, pricing, FAQ, and footer with legal links.
- Pricing page reads from `plans`.
- Legal pages: Terms, Privacy, Copyright & Takedown policy (placeholder text, marked "needs legal review").
- Amharic and English versions, SEO metadata, Open Graph images.

---

## 10. Performance targets (designed for ordinary laptops, phones, and Ethiopian connections)

- Marketing and public pages: server-rendered, LCP < 2.5s on simulated 4G, JS kept minimal.
- Library search results in < 300ms server time for 50k songs (verify with a seeded load test).
- Studio slide change to display update: < 100ms on the same machine.
- Display window: no layout shift, no background reload on slide change.
- Images through `next/image` with proper sizes. Videos: recommend ≤ 1080p H.264 ≤ 50 MB, and show file size before upload.
- Code-split the studio so it doesn't bloat the public bundle.

---

## 11. Testing (definition of done for each milestone)

- **Unit (Vitest):** Ethiopic normalization, slide engine, arrangement expansion, sync protocol reducer, entitlements, Zod schemas, paste-import parser.
- **Integration (Vitest + local Supabase):** auth flows, RLS for every major table (Section 6), submission → approval workflow, invites and role changes, service CRUD, billing webhook idempotency.
- **E2E (Playwright):** register → verify → log in; create a church; invite a member; add a song by paste-import; search in Amharic (including homophone variants); build a service; open the studio; open the display in a **second window** and verify sync, display refresh recovery, black/clear, and keyboard navigation; change background and theme; download a service offline, go offline (`context.setOffline(true)`), and present; free-plan limits block correctly; mobile viewport for library and song view.
- CI (GitHub Actions): lint, typecheck, unit, integration (Supabase CLI), and E2E on every PR.

---

## 12. Milestones (build in this order, keeping the app working after each one)

Each milestone ends with: every acceptance criterion met, tests written and run, `PROGRESS.md` updated, and a short summary to the owner (features done, files changed, tests actually run with results, known issues).

**M0 — Foundation**
Repo, tooling, CI, design tokens and core UI components, i18n (am/en), Supabase local stack, initial migrations (profiles, organizations, members, invites, platform_admins), RLS + tests, auth (email/password, verification, reset), app shell, personal workspace auto-created.
*Accept when:* a new user can sign up, verify, log in, switch language, and see an empty dashboard. RLS tests pass.

**M1 — Songs and search (church-private)**
Songs, sections, arrangements, categories, artists, albums (org-scoped), song editor with drag-reorder, paste-import, autosave, duplicate warning, Ethiopic search, library view, song reading view, favourites, demo seed.
*Accept when:* a user can paste an Amharic song, save it, find it by a partial lyric with a homophone variant, and read it on mobile.

**M2 — Worship Studio + dual-screen display (the MVP that sells)**
Slide engine, studio layout, preview/live, keyboard controls, display window, sync protocol with recovery, auto-fit text, aspect ratios, built-in themes and backgrounds, black/clear/logo.
*Accept when:* the Playwright two-window test passes, refreshing the display restores the current slide, and Amharic text never clips at any aspect ratio.

**M3 — Churches, teams, service planner**
Church orgs, invites, roles, service planner with all item kinds, copy-last-Sunday, themes per org, custom background uploads.
*Accept when:* a worship leader builds a service and an operator on another account presents it. Cross-tenant RLS tests pass.

**M4 — Offline + PWA**
Service worker, offline service packages, verification, offline presenting, reconnect sync.
*Accept when:* the E2E test presents a full service with the network disabled after download.

**M5 — Billing and entitlements**
Plans, trial, Stripe checkout/portal/webhooks, entitlements enforcement, upgrade prompts, graceful downgrade, data export, marketing + pricing pages.
*Accept when:* in Stripe test mode, an org upgrades, gains features, cancels, and keeps read and export access.

**M6 — Public library + community moderation**
Public visibility rules, submissions, corrections, reports, takedowns, admin moderation queue with diffs, artist verification, merges, audit log, public SEO pages.
*Accept when:* a submitted song is invisible to anon until an admin approves it **and** its rights status allows it. Self-approval is blocked at DB level.

**M7 — Production readiness**
Security review (go through Section 6 point by point), accessibility audit, performance pass against Section 10, error monitoring, docs (`README`, `ARCHITECTURE`, `DEPLOYMENT` covering Vercel, Supabase prod, migrations, storage buckets, env vars, custom-domain DNS steps), `.env.example`, a list of remaining tasks and required credentials.
*Accept when:* a fresh clone can be set up from the README alone. **Do not deploy without the owner's approval.**

**Later (do not build until asked):** phone remote control via Supabase Realtime, stage/confidence monitor for musicians, Bible module with a licensed Amharic translation, chord charts, ProPresenter/OpenLP import, multi-campus, native desktop wrapper.

---

## 13. Deliverables checklist (keep updated in `PROGRESS.md`)

- [ ] Source code, typed and linted
- [ ] SQL migrations + RLS policies + RLS tests
- [ ] Auth, organizations, roles, invites
- [ ] Song editor, paste-import, arrangements, Ethiopic search
- [ ] Worship Studio + audience display + sync recovery
- [ ] Themes, typography, backgrounds, transitions
- [ ] Service planner
- [ ] Offline PWA with verified downloads
- [ ] Billing, plans, entitlements, data export
- [ ] Public library + moderation + takedowns + audit log
- [ ] Platform admin dashboard
- [ ] Marketing site + pricing + legal placeholders (am/en)
- [ ] Unit, integration, and E2E tests running in CI
- [ ] README, ARCHITECTURE, DEPLOYMENT, `.env.example`
- [ ] Remaining tasks and required external credentials list

---

## 14. Your first action

1. Inspect the repository and any installed skills (read any design skill if present).
2. Create `docs/PROGRESS.md` and `docs/DECISIONS.md`.
3. Write a one-page implementation plan for **M0** in `PROGRESS.md`, and list any concerns about this spec.
4. Start building M0 straight away. Don't wait for approval of the plan.
