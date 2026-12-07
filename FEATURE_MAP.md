# FEATURE_MAP.md

Living verification map for empirical checks ("Prove It Works").
Update this table as each vertical slice is unlocked and verified.

## Global Verification Commands
- Windows: `.\verify.ps1`
- macOS / Linux: `./verify.sh`
- Setup check: `.\setup.ps1` (or `./setup.sh`)

## Slice & Release Verification Gates

| Slice | Scope & Acceptance Criteria | Status | Empirical Verification Gate |
| :--- | :--- | :--- | :--- |
| **Gate 0** | Complete 3-Round `kickoff-grill` + `refero-design` UI direction lock (`SPEC.md`, `DESIGN.md` unlocked, Option C + 做法 1 + Round-Trip/ADR% schema locked, `verify.ps1` conditional checks wired) | Done | `<!-- UNINITIALIZED -->` removed; `.\verify.ps1` passes Gate 0 |
| **Slice 1** | **Cloud-Ready Journal + Single-Owner Auth + Round-Trip Sync + Deterministic Bidirectional ADR/RR Math:** Next.js + Drizzle (PGlite local / Neon Postgres prod), `/login` + HMAC session middleware, token-protected `POST /api/sync` + local IBKR/Futu CLI (`scripts/sync-brokers.ts`) + Demo sync, Round-trip trade grouper (`LONG` & `SHORT`), configurable exit playbook (`trailEma`, `firstTrimR`), deterministic math (`RR`, `Risk %`, `Open Heat %`, `Entry/Current ADR %`, `Stop-Loss ADR %`, `Hold Days`, `Position Size`), market telemetry fetcher (`EMA 9/10/20/50`, `SMA 200`, `RSI 14`, 20d `ADR %` with `—` fallback), Swiss-Obsidian 4-tab UI (`Positions`, `Journal`, `Analytics`, `Connections`, Ticker Detail, `Cmd/Ctrl+K`, `EN / 繁中`, Light/Dark, Framer Motion) | Done | `.\verify.ps1` (`lint`, `vitest`, `tsc --noEmit`, `next build`) + live Next.js server + Chromium desktop & mobile check (`visual-taste-check`) |
| **Slice 2** | **Server-Side BYOK AI Exit & Entry Review Agent + News:** Server-side OpenAI-compatible AI route (`AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` in Vercel/local encrypted env vars), per-ticker Entry Review & Exit Execution panel focused on concrete trailing-stop & scale-out price levels balanced with concise Action Verdict & Risk Warning Flags (earnings, EMA breaks, news), async feedback & `—` + retry fallback | Done | `.\verify.ps1` + mocked/live AI & news integration tests + real browser end-to-end verification |
| **Slice 3** | **Mobile PWA Polish, Post-Trade Discipline Analytics & Vercel Deploy:** Execution-grade, direction (`LONG` / `SHORT`) & discipline-tag analytics, in-drawer partial scale-out / add-on fill recording (`POST /api/trades/[id]/fills`), PWA manifest + SVG icon + mobile viewport metadata, and Vercel + Neon Postgres deployment guide (`README.md`) | Done | `.\verify.ps1` + mobile viewport & PWA/security verification in headless Chromium |
