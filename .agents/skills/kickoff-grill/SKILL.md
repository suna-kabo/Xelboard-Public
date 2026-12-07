---
name: kickoff-grill
description: Mandatory 3-round deep discovery & UI art-direction interview before writing any application code on a newly initialized project. Blocks coding while SPEC.md or DESIGN.md contains <!-- UNINITIALIZED -->.
---

# Kickoff Grill — 3-Round Deep Alignment Gate

When starting a new project (or whenever `SPEC.md` or `DESIGN.md` contains `<!-- UNINITIALIZED -->`), run this **3-Round Deep Interview** BEFORE writing any application code, scaffolds, or database schemas.

Why 3 rounds? A 5-question surface chat leaves blind spots (pricing logic, missing data policies, auth walls, per-page UI variety, async feedback states) that cause painful rewrites later. Ask **4–5 targeted questions per round** (~12–15 total), preferring fast multiple-choice prompts (`ask_question` when available) with concrete trade-offs.

---

## Pre-Interview Preparation (Do Silently First)
1. Read `AGENTS.md`, `SPEC.md`, and `DESIGN.md`.
2. If the user named a product domain or problem in their prompt, call the **Refero MCP** (`refero-design` skill) right away to inspect 2–3 real-world product directions in that domain so Round 2 can offer grounded, non-generic visual choices.

---

## Round 1 — Product Reality, Users & Hard Boundaries
Ask 4–5 questions to lock down real-world product mechanics:
1. **Primary Decision & Workflow:** Who is the core user, and what exact decision or action must they finish in <60 seconds? (Don't settle for "view a dashboard.")
2. **Real Inputs & External Constraints:** Which data comes from users, public web sources, or external APIs? Where do paywalls, login walls, rate limits, or geo-blocks exist, and how must the UI represent blocked or missing values? (Never fabricate data.)
3. **Non-Negotiable Invariants:** Which 2–4 rules must NEVER break? (e.g., deterministic math without LLMs, tenant/role isolation, audit/provenance links, read-only agent boundaries.)
4. **Failure, Latency & Recovery Behavior:** When external requests take >15s, return 429/504, or a background job stalls, what happens to partial work and what should the user see?

---

## Round 2 — Visual Direction & UI Craft (`refero-design` + `visual-taste-check`)
Prevent "same-looking blue-white SaaS dashboard" syndrome. Ask 4–5 questions:
1. **Art Direction Per Surface:** Present 3 distinct visual directions researched via `refero-design` / `VoltAgent/awesome-design-md` (for example: *Editorial Paper Studio*, *Apple Light Ceramic Bento*, *Dark Obsidian Telemetry*, *Neo-Swiss Monochrome*, etc.). Ask if different roles/workspaces should look distinct.
2. **Navigation Paradigm:** Floating translucent pill bar, command-canvas landing, top tabs, or sidebar? (Explicitly avoid defaulting to a generic left sidebar unless justified.)
3. **Card / Primary Information Hierarchy:** On the main list or gallery card, which **2–3 metrics** belong above the fold, and what stays hidden inside a detail drawer or page?
4. **Language, Copy Hygiene & Feedback:** Default UI language + optional i18n toggle (e.g., `EN` default + `繁中` toggle), strict removal of uppercase eyebrows and defensive prose, plus loading spinners + toast notifications on every mutation.

---

## Round 3 — Stack, Vertical Slices & Empirical Verification Gates
Lock Layer 3 and prove-it-works gates. Ask 3–4 questions:
1. **Layer 3 Stack & Runtime Constraints:** Framework/language choices (or confirm keeping it minimal), hosting/local target (Docker Compose, serverless, mobile), and budget/memory constraints (e.g., free-tier LLM key, 8 GB RAM).
2. **Vertical Slice 1 Boundary:** What is the smallest end-to-end flow (UI -> API/logic -> persistence -> observable output) that proves the core loop works? What is explicitly deferred to Slice 2/3?
3. **Verification Commands & Real Browser Check:** Which lint, unit/integration test, migration, build, and headless browser checks will populate `verify.ps1` / `verify.sh` and `FEATURE_MAP.md`?

---

## Unlocking the Pre-Flight Gate
Only when **all 3 rounds** are answered with zero ambiguity:
1. Rewrite `SPEC.md`, `DESIGN.md`, and `FEATURE_MAP.md` cleanly and **remove `<!-- UNINITIALIZED -->`**.
2. Populate concrete lint/test/build commands inside `verify.ps1` / `verify.sh` if the stack is chosen.
3. Show the user a concise summary of the locked Spec + Design + Slice 1 plan and wait for confirmation before writing Slice 1 code.
