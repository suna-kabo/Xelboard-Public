# AGENTS.md

## Pre-Flight Hard-Stop Gate
Check `SPEC.md` and `DESIGN.md` before writing ANY application code or project scaffolding:
- If either file contains `<!-- UNINITIALIZED -->`, you are **blocked from writing application code**.
- Load and execute `.agents/skills/kickoff-grill/SKILL.md` (mandatory 3-Round Deep Interview + `refero-design` visual direction research).
- Only remove `<!-- UNINITIALIZED -->` and start Slice 1 after the user confirms the completed `SPEC.md`, `DESIGN.md`, and `FEATURE_MAP.md`.
- Always load and follow all relevant bundled skills in `.agents/skills/` automatically without asking the user to install them manually.

## Three-Layer Architecture (Stack-Agnostic Starter)
1. **Layer 1 — Workflow & Guardrails:** Poteto Pyramid (Architecture -> Static Analysis -> Empirical Verification) + `.agents/skills/` (`kickoff-grill`, `to-spec` / `tdd`, `implement-spec`, `code-review`, `ponytail`).
2. **Layer 2 — UI & Interaction Craft:** Dynamic per-project art direction via `.agents/skills/refero-design/` + `DESIGN.md` (plus `VoltAgent/awesome-design-md`), verified by `.agents/skills/visual-taste-check/` and animated with `.agents/skills/emil-design-eng/`.
3. **Layer 3 — Project Runtime Stack:** Locked in `SPEC.md` during Kickoff Round 3 (keep zero unneeded abstractions per `.agents/skills/ponytail/`).

## Poteto Engineering Principles
- **No Unstructured Clutter:** Write self-explanatory code through clear naming, types, and schemas. Skip obvious comments or filler docstrings.
- **Best Code Is Unwritten (`ponytail`):** Resist premature abstractions, speculative adapters, or unused boilerplate.
- **Encode Mistakes as Guardrails:** When a bug or misunderstanding happens, encode the fix as a linter rule, type/DB constraint, verification script check, or regression test—never just prose.
- **Fix Root Causes:** Never ship bandaid workarounds that future turns will copy.
- **Prove Empirically:** A task is never done on build/typecheck alone. Boot the real app/worker/UI and verify observable behavior against `FEATURE_MAP.md`.
- **Independent Verification:** Separate writing code from verifying it—use `code-review` and a real browser check (`visual-taste-check`) before declaring a slice complete.
- **Periodic Gardening:** Every 1–2 slices, prune dead code, tighten lints/types, and sync `DESIGN.md`, `FEATURE_MAP.md`, and `README.md`.

## UI Copy & Anti-Slop Rules
- Never reuse the same default blue/white SaaS layout across different projects—consult `refero-design` and `DESIGN.md` fresh on every project.
- Omit noisy uppercase eyebrows (`SYSTEM`, `TRACK A`, etc.) and defensive explanatory disclaimers.
- Display unavailable metrics honestly as `—`; never fabricate placeholder numbers or bypass external auth/CAPTCHAs.
