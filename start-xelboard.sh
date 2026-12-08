#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "=== Xelboard Local Launcher ==="

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies (first run only)..."
  npm install
fi

node scripts/init-env.mjs

echo ""
echo "Starting Xelboard at http://localhost:3000"
echo "Default password (if newly initialized): xelboard"
echo ""

(sleep 3 && (command -v open >/dev/null 2>&1 && open http://localhost:3000 || xdg-open http://localhost:3000 >/dev/null 2>&1 || true)) &
npm run dev
