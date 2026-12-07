# SPEC.md — Project Specification

## 1. Product Goal & Core User Decision
- **Who:** Individual US Stocks & ETFs swing trader using **Futu (Moomoo)** and **Interactive Brokers (IBKR)** (standalone journal — no external theme-dashboard coupling).
- **Primary 60-Second Job-to-be-Done:** Review open `LONG` and `SHORT` swing positions with deterministic `RR`, `Risk %`, `Stop-Loss ADR %`, `Current ADR %`, `Hold Days`, and `Position Size`, log/update stops & execution discipline across a configurable exit playbook, and (in Slice 2) get concrete AI trailing-stop and scale-out price suggestions.

## 2. Trade Grouping & Exact Journal Data Model
- **Round-Trip Grouping:** Automatically group fills from open (`0 -> N` shares) to flat (`N -> 0` shares) as one Swing Trade (`LONG` or `SHORT`), preserving every add-on and scale-out fill in the trade's fill ledger.
- **Configurable Exit Playbook (Settings):** `accountEquity`, `defaultRiskPct`, `trailEma` (`9` | `10` | `20` | `none`), and `firstTrimR` (e.g., `2R` or `3R`) — adaptable to any swing-trading style rather than hardcoded to a single methodology.
- **Core Fields per Swing Trade:**
  - `ticker`, `broker` (`IBKR` | `Futu` | `Demo` | `Manual`), `direction` (`LONG` | `SHORT`), `status` (`OPEN` | `CLOSED`)
  - `entryStrategy` (e.g., `Breakout`, `EMA Pullback`, `EP`, `Base Break`, `Short Laggard`, custom) + `entryThesis`
  - `entryDate`, `exitDate` (`—` while open), `holdDays`
  - `entryPrice` (weighted average entry), `exitPrice` (weighted average exit, or `—` while open), `currentPrice`
  - `stopLossPrice` (editable initial/trailing stop) + `initialStopLossPrice` (anchors 1R even after trailing stop moves to breakeven)
  - `positionSize` (shares, dollar value, and `% of account equity`)
  - `riskPct` (initial risk `%` of account equity; plus `openRiskPct` which drops to `0%` once stop is at/beyond breakeven)
  - `rr` (Realized R when closed; Unrealized R while open, direction-aware for `LONG` & `SHORT`; `—` if stop-loss is not set)
  - `entryAdrPct` (20-day Average Daily Range % at entry: `avg((High - Low) / Low * 100)`)
  - `currentAdrPct` (latest 20-day ADR %)
  - `stopLossAdrPct` (Stop distance as % of ADR: `(|entryPrice - stopLossPrice| / entryPrice * 100) / entryAdrPct * 100`)
  - Supporting market telemetry: `ema9`, `ema10`, `ema20`, `ema50`, `sma200`, `rsi14`, `nextEarningsDate`, `sector`
  - Execution & discipline review: `executionGrade` (`A+` / `A` / `B` / `C` / `F`) + `disciplineTags` (`Followed Plan`, `FOMO`, `Early Exit`, `Ignored Stop`, `Chased`) + `disciplineNotes`

## 3. Data Reality, Security & External Constraints (Option C + 做法 1)
- **Broker Sync (100% Local on User's PC):** A lightweight local sync CLI (`scripts/sync-brokers.ts`) connects locally to **IBKR Client Portal Gateway** (`https://localhost:5000/v1/api`) and **Futu OpenD** (`127.0.0.1:11111`), and pushes normalized fills/positions over HTTPS with `Authorization: Bearer <SYNC_TOKEN>` to the cloud web app (`POST /api/sync`). Broker credentials and 2FA sessions NEVER leave the user's PC.
- **Offline / Demo Sync Provider:** Built-in deterministic Demo sync in `Connections` for instant testing and verification without live market hours.
- **LLM API Key (做法 1 — Server-Side Encrypted Env Vars):** OpenAI-compatible interface (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` — supports free Google AI Studio Gemini OpenAI-compatible endpoint, OpenRouter, DeepSeek, and OpenAI). Stored strictly in `.env.local` / Vercel Encrypted Environment Variables — NEVER exposed to the browser or stored in DB.
- **Single-Owner Authentication:** `HttpOnly`, `Secure`, `SameSite=Lax` HMAC-signed session cookie protecting all pages and API routes (except `/login` and token-protected `/api/sync`).
- **Missing Data & Failure Policy:** Never fabricate quotes, ADR %, earnings dates, or AI verdicts. Unavailable or timed-out values MUST render honestly as `—` with an inline retry action. Journal edits persist immediately.

## 4. Non-Negotiable Invariants
1. **Deterministic Financial & ADR Math:** All P&L, weighted averages, `RR`, `Risk %`, `ADR %`, `Stop-Loss ADR %`, and `Hold Days` are computed deterministically in unit-tested TypeScript — never by an LLM.
2. **Read-Only Broker Sync & Advisory AI Only:** Zero live order placement, modification, or cancellation.
3. **Strict Credential Isolation:** Broker sessions stay 100% local on the PC; `AI_API_KEY`, `SYNC_TOKEN`, and `AUTH_SECRET` live strictly in server-side env vars and never reach the browser.
4. **Graceful Non-Blocking Degradation:** Journal data works 24/7 on phone and PC even if market-data or AI APIs fail (`—` + retry).

## 5. Layer 3 Runtime Stack
- **Stack:** Next.js (App Router, TypeScript) + Tailwind CSS + Framer Motion + Drizzle ORM on PostgreSQL (`@electric-sql/pglite` locally for zero-Docker dev/tests; Neon / Vercel Postgres in production via `DATABASE_URL`) + Vitest + ESLint.

## 6. Vertical Slices
- **Slice 1 (Core Loop — Cloud-Ready Journal + Auth + Round-Trip Sync + Deterministic ADR/RR Math):** Next.js + Drizzle Postgres/PGlite schema, Single-Owner Auth (`/login` + middleware), `POST /api/sync` (token-protected) + local IBKR/Futu sync script (`scripts/sync-brokers.ts`) + Demo sync button, Round-trip trade grouper, deterministic math engine (`RR`, `Risk %`, `ADR %`, `Stop-Loss ADR %`, `Hold Days`, `Position Size`), market telemetry fetcher (EOD bars -> 20d ADR %, EMA 10/20/50, SMA 200, RSI 14 with `—` fallback), responsive Swiss-Obsidian UI (`Positions`, `Journal`, `Analytics`, `Connections` + Ticker Detail + `Cmd/Ctrl+K` + `EN / 繁中` + Light/Dark + Framer Motion).
- **Slice 2 (BYOK AI Exit & Entry Review Agent + News):** Server-side OpenAI-compatible AI route (`AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL`), per-ticker Exit Execution panel focused primarily on **concrete price levels** (suggested trailing stop + next scale-out price/R) balanced with a concise Action Verdict (`Hold` / `Tighten Stop` / `Trim Partial` / `Exit`) & Risk Warning Flags (earnings, EMA breaks, news).
- **Slice 3 (Mobile PWA Polish, Post-Trade Discipline Analytics & Vercel Deploy):** Execution-grade analytics (win rate & expectancy by `entryStrategy` and `executionGrade`), PWA manifest & mobile polish, Vercel + Neon deployment guide.
