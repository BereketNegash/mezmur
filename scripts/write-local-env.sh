#!/usr/bin/env bash
# Writes .env.local from the running local Supabase stack (`pnpm db:start` first).
# Local keys are the CLI's well-known development defaults, not production secrets.
set -euo pipefail

status="$(pnpm exec supabase status -o env 2>/dev/null)"
value() { printf '%s\n' "$status" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p"; }

api_url="$(value API_URL)"
publishable="$(value PUBLISHABLE_KEY)"
secret="$(value SECRET_KEY)"
mailpit="$(value MAILPIT_URL)"

if [[ -z "$api_url" || -z "$publishable" || -z "$secret" ]]; then
  echo "Could not read keys from 'supabase status'. Is the local stack running? (pnpm db:start)" >&2
  exit 1
fi

cat > .env.local <<ENV
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=${api_url}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishable}
SUPABASE_SECRET_KEY=${secret}
MAILPIT_URL=${mailpit:-http://127.0.0.1:54324}
ENV
echo "Wrote .env.local for ${api_url}"
