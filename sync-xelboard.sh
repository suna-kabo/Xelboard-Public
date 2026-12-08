#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
echo "=== Xelboard Broker Sync (IBKR + Futu) ==="
npm run sync:brokers -- --broker=all
