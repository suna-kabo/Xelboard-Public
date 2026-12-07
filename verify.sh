#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "=== 0/4 Pre-Flight Kickoff Gate ==="
for doc in SPEC.md DESIGN.md; do
  if [ ! -f "$doc" ]; then
    echo "ERROR: Missing $doc" >&2
    exit 1
  fi
  if grep -qE "<!--\s*UNINITIALIZED\s*-->" "$doc"; then
    echo "BLOCKED: $doc is still UNINITIALIZED." >&2
    echo "Run .agents/skills/kickoff-grill/SKILL.md (3-Round Deep Interview + Refero UI check) before coding!" >&2
    exit 1
  fi
done
echo "Pre-Flight Gate unlocked."

echo ""
echo "=== 1/4 Skills & MCP Wiring Check ==="
for sk in kickoff-grill refero-design visual-taste-check emil-design-eng tdd implement-spec code-review ponytail; do
  if [ ! -f ".agents/skills/$sk/SKILL.md" ]; then
    echo "ERROR: Missing bundled skill .agents/skills/$sk/SKILL.md" >&2
    exit 1
  fi
done
echo "All 8 bundled skills verified."

echo ""
echo "=== 2/4 Stack Lint & Unit/Integration Tests ==="
echo "Configure your stack lint/test commands here during Kickoff Round 3."

echo ""
echo "=== 3/4 Typecheck & Production Build ==="
echo "Configure your stack build commands here during Kickoff Round 3."

echo ""
echo "ALL STARTER GATES PASSED!"
