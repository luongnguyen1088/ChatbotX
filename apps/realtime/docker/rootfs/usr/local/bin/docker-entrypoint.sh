#!/bin/bash
set -euo pipefail

cd /app/apps/realtime

# PartyKit/Miniflare only injects process.env into workerd from .env/.env.local files.
node -e '
const fs = require("node:fs");
const keys = ["REALTIME_BROADCAST_SECRET", "LOG_LEVEL", "NODE_ENV", "SKIP_ENV_CHECK"];
const lines = [];
for (const key of keys) {
  const val = process.env[key];
  if (val !== undefined && val !== "") {
    lines.push(`${key}=${JSON.stringify(val)}`);
  }
}
fs.writeFileSync(".env.local", lines.join("\n") + (lines.length ? "\n" : ""), { mode: 0o600 });
'

export NODE_OPTIONS="${NODE_OPTIONS:---no-node-snapshot}"
export HOSTNAME="${HOSTNAME:-0.0.0.0}"
export PORT="${PORT:-1999}"

exec pnpm exec partykit dev --port "$PORT" --no-hotkeys
