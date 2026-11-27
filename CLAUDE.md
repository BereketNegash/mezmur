# Mezmur — agent instructions

@AGENTS.md

Before doing anything else in a session:

1. Read `docs/SPEC.md` (source of truth), then `docs/PROGRESS.md` (current state), then `docs/DECISIONS.md`.
2. Continue from the next unchecked task in the current milestone. One milestone at a time.
3. Before marking a task done, run `pnpm lint`, `pnpm typecheck` and the relevant tests, and paste the
   real result summary into `PROGRESS.md`.
4. Record architectural decisions (and every new dependency) with a one-line reason in `DECISIONS.md`.

Environment notes:

- The local Supabase stack needs Docker. In a fresh cloud container you may have to start the daemon
  first (`dockerd > /tmp/dockerd.log 2>&1 &`), then `pnpm db:start` and `./scripts/write-local-env.sh`.
- Next.js 16 conventions apply: `proxy.ts` (not `middleware.ts`), async `params`/`searchParams`,
  global `PageProps`/`LayoutProps` types from `next typegen`.
