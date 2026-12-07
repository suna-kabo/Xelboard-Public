#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "=== Agentic Starter Setup Check ==="
if [ ! -d ".agents/skills" ]; then
  echo "ERROR: Missing .agents/skills directory." >&2
  exit 1
fi

echo "Bundled skills:"
ls -1 .agents/skills | sed 's/^/  - /'

if [ -f ".mcp.json" ]; then
  echo "Refero MCP config (.mcp.json) detected: https://api.refero.design/mcp"
else
  echo "WARNING: .mcp.json not found."
fi

if grep -qE "UNINITIALIZED" SPEC.md DESIGN.md 2>/dev/null; then
  echo "Next step: Open this repo in your AI agent to run .agents/skills/kickoff-grill/SKILL.md (3 rounds + Refero UI choice)."
else
  echo "SPEC.md & DESIGN.md initialized. Run ./verify.sh to verify."
fi
