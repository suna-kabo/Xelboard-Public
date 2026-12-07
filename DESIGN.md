# DESIGN.md — Art Direction & UX Specification

## Selected Art Direction
- **Primary Visual Theme & Inspiration:** Hybrid **Swiss Financial Ledger (Light)** + **Obsidian Trading Desk (Dark)** with an instant Light/Dark mode toggle. Grounded in `refero-design` anti-AI-slop rules: zero indigo/violet defaults, zero decorative emojis, zero redundant card-shadow boxes — rely on crisp `1px` hairline borders, structured data tables, and disciplined surface hierarchy.
- **Color Palette & Surface Hierarchy:**
  - **Light (Swiss Ledger):**
    - Canvas: `#F8F8F7`
    - Surface: `#FFFFFF`
    - Hairline Border: `#E4E4E7`
    - Primary Ink: `#09090B`
    - Secondary Ink: `#52525B`
    - Bullish / Profit: `#059669`
    - Bearish / Stop Breach: `#DC2626`
    - Warning / Action: `#D97706`
  - **Dark (Obsidian Desk):**
    - Canvas: `#0B0D10`
    - Surface: `#12151B`
    - Elevated Surface: `#181C24`
    - Hairline Border: `#232833`
    - Primary Ink: `#F4F4F5`
    - Secondary Ink: `#A1A1AA`
    - Bullish / Profit: `#10B981`
    - Bearish / Stop Breach: `#F43F5E`
    - Warning / Action: `#F59E0B`
- **Typography Pairing & Scale:**
  - **UI / Navigation / Prose:** `Geist` / `Inter` sans-serif.
  - **Numeric & Market Telemetry:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` enforced across all prices, R-multiples, P&L figures, share counts, and technical indicators.
- **Navigation Paradigm:**
  - **Top Segmented Tabs** (`Positions`, `Journal`, `Analytics`, `Connections`) using a shared-element spring pill (`layoutId`).
  - Paired with a floating **`Cmd/Ctrl+K` Command Palette** and subtle floating quick-action bar for instant ticker jumping, broker sync, and AI exit checks.
  - Full-width precision ledger tables opening into a structured slide-over or dedicated Ticker Detail view.
- **Motion & Interaction Craft (`emil-design-eng` + Framer Motion):**
  - Physics-grounded spring transitions (`180–240ms` perceived duration) for tab pills, command palette, drawer open/close, and row hover/expand states.
  - Tactile press feedback (`active:scale-[0.98]`), smooth tabular numeric transitions, inline async spinners on sync/AI actions, floating toast notifications for every mutation, and full `prefers-reduced-motion` support.
- **Above-the-Fold Row Hierarchy (5-Column High-Signal Open Positions Layout):**
  1. **Ticker & Strategy:** Symbol + subtle `entryStrategy` label + broker badge (`IBKR` / `Futu` / `Demo`).
  2. **Entry / Current / Stop:** Tabular mono price levels + Stop distance `%` & `Stop-Loss ADR %`.
  3. **Unrealized P&L & RR:** `+2.4R` + `$` / `%` in emerald/crimson.
  4. **Risk % · Size · Hold:** Account `Risk %`, `Position Size`, `Hold Days`, and `Current ADR %`.
  5. **Exit Status:** Slice 1 shows deterministic stop/EMA status; Slice 2 adds concrete AI trailing-stop / action verdict badge (`Hold` / `Tighten Stop` / `Trim Partial` / `Exit`).
  - Supporting technical indicators (`EMA 10/20/50`, `SMA 200`, `RSI 14`, `Entry ADR %`), fill ledger, `executionGrade`, `entryThesis`, news, and detailed AI exit execution panel live inside the Ticker Detail view.
- **Language & i18n Policy:**
  - **English default** with an instant **`EN / 繁中` toggle** in the header (preserving standard English technical and trading terms such as `R-multiple`, `Stop-Loss`, `EMA`, `RSI`, `ATR`, `Exit Plan`).
- **Copy Hygiene:**
  - Zero uppercase micro-eyebrow clutter (`SYSTEM`, `TRACK A`, etc.), zero decorative emojis, zero defensive disclaimers, and explicit `—` whenever market, indicator, or AI data is unavailable.
