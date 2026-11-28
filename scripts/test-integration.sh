#!/usr/bin/env bash
# Runs the on-chain integration suite against a fresh, offline Surfpool network.
#
# The registry tests assume an empty chain: the protocol config PDA is global
# and can only be initialized once. Surfpool is started without persistence, so
# every invocation is a clean network.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

RPC_URL="${SOLANA_LOCAL_RPC_URL:-http://127.0.0.1:8899}"
LOG_FILE="${SURFPOOL_LOG:-/tmp/aegisfi-surfpool.log}"

if curl -sf -m 1 "$RPC_URL" -X POST -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' >/dev/null 2>&1; then
  echo "A Surfpool/validator is already running at $RPC_URL." >&2
  echo "Stop it first so the integration suite starts from a clean chain." >&2
  exit 1
fi

echo "Building Anchor programs..."
NO_DNA=1 anchor build

echo "Starting Surfpool (offline)..."
NO_DNA=1 surfpool start --offline --legacy-anchor-compatibility >"$LOG_FILE" 2>&1 &
SURFPOOL_PID=$!
cleanup() {
  kill "$SURFPOOL_PID" >/dev/null 2>&1 || true
  wait "$SURFPOOL_PID" 2>/dev/null || true
}
trap cleanup EXIT

ready=false
for _ in $(seq 1 120); do
  if curl -sf -m 1 "$RPC_URL" -X POST -H 'Content-Type: application/json' \
    -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' 2>/dev/null | grep -q '"ok"'; then
    ready=true
    break
  fi
  sleep 0.5
done

if [ "$ready" != "true" ]; then
  echo "Surfpool did not become healthy. Log: $LOG_FILE" >&2
  tail -40 "$LOG_FILE" >&2 || true
  exit 1
fi

echo "Running integration tests..."
ANCHOR_TEST=1 npx vitest run tests/
