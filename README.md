<div align="center">

# Xelboard

**Minimalist US equities & ETF swing-trading journal with R-multiple math, ADR risk telemetry, and local broker sync.**

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Postgres](https://img.shields.io/badge/Postgres-Neon%20%7C%20PGlite-059669)](https://neon.tech/)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc)](LICENSE)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsuna-kabo%2FXelboard-Public&project-name=xelboard&repository-name=xelboard&env=OWNER_PASSWORD&envDescription=Choose%20a%20login%20password%20for%20your%20personal%20Xelboard%20instance&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%2C%22productSlug%22%3A%22neon%22%7D%5D)

<br />

<img src="docs/screenshots/positions-dark.png" alt="Xelboard Positions Dashboard" width="100%" />

</div>

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/journal-dark.png" alt="8-Column Sortable Trade Journal" />
      <p align="center"><sub><b>Journal</b> — Permanent trade numbers, full-column sorting, and original vs. trailed stops</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/positions-light.png" alt="Positions Dashboard in Light Mode" />
      <p align="center"><sub><b>Light Mode</b> — High-contrast portfolio allocation, 1D/1M/All realized P&amp;L, and USD/HKD switch</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="docs/screenshots/analytics-dark.png" alt="Analytics Dashboard" />
      <p align="center"><sub><b>Analytics</b> — Custom date ranges, equity curve, sizing telemetry, and monthly/ticker/strategy breakdowns</sub></p>
    </td>
  </tr>
</table>

---

## Features

- **Positions Dashboard** — Account value, open unrealized P&amp;L, `1D / 1M / All` realized P&amp;L, open heat %, sortable holdings table, and `100% Cash` state when flat.
- **Round-Trip Journal** — Earliest-to-latest `#N` trade IDs, automatic `0 -> N -> 0` fill grouping, `Needs Review` queue, full-column sorting, and 1-click CSV export.
- **2-Column Review Workbench** — `← / →` keyboard trade stepping, auto-saving Thesis &amp; Notes, R-Multiple Target Price Map (`-1R` to `+5R`), `TradingView` deep-link, and editable `Entry Equity`.
- **Smart Stop-Loss &amp; 9 EMA Status** — Backfills cancelled/filled Futu stops, separates `Initial Risk` vs. `Reduced Risk` vs. `Breakeven` vs. `9 EMA Trail Active`, and displays `BE` on scratch exits.
- **Pre-Trade Position Sizer** — Built-in `0.5% / 1% / 1.5% / 2%` portfolio risk calculator inside `Log Trade`.
- **Deep Analytics** — `Winners vs Losers` comparison (ignoring `BE`), interactive `$ / R` Equity Curve with Max Drawdown, P&amp;L Calendar Heatmap, `Stop / ADR` tight-vs-wide edge insight, and strategy/date filters.
- **Local-First Broker Sync** — Silent Windows background bridge pulls Futu OpenD fills, historical stops, nominal prices, and USD equity in 1 click from cloud or local.
- **Responsive &amp; Bilingual** — Mobile native bottom tab bar, consolidated Preferences popover, `USD / HKD`, `EN / 繁中`, Light / Dark themes, `Cmd/Ctrl+K` palette, and PWA support.

---

## Quick Start

### Local App (Windows — Zero Database Setup)

1. Click **`Code` → `Download ZIP`** and extract the folder.
2. Install **Node.js LTS** from [nodejs.org](https://nodejs.org).
3. Double-click **`Start-Xelboard.bat`** — opens `http://localhost:3000` with embedded PGlite storage (default password: `xelboard`).

> macOS / Linux: run `./start-xelboard.sh`.

### Optional: Futu OpenD / IBKR Sync (Windows)

1. Install &amp; sign in to **Futu OpenD (GUI)** and/or **IBKR Client Portal Gateway**.
2. Install **Python** from [python.org/downloads](https://www.python.org/downloads/) (check **`Add python.exe to PATH`**).
3. Double-click **`Setup-Auto-Sync.bat`** once — auto-installs `futu-api` and sets up a silent Windows background agent. Whenever **Futu OpenD** is open and signed in, clicking **Refresh** on Xelboard pulls fresh Futu fills, stops, equity, and market quotes (or prompts you to open OpenD if it is closed). *(Run `Setup-Auto-Sync.bat --uninstall` anytime to remove auto-start.)*

### Cloud Deploy (Vercel + Neon Postgres)

1. Click **[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsuna-kabo%2FXelboard-Public&project-name=xelboard&repository-name=xelboard&env=OWNER_PASSWORD&envDescription=Choose%20a%20login%20password%20for%20your%20personal%20Xelboard%20instance&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%7D%5D)**.
2. Attach the free **Neon Postgres** integration and set **`OWNER_PASSWORD`**.

---

## Environment Variables

| Variable | Scope | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `OWNER_PASSWORD` | Required | `xelboard` (local) | Single-owner login password |
| `DATABASE_URL` | Cloud only | Local PGlite | Postgres connection string (auto-set by Vercel Neon) |
| `SYNC_TOKEN` | Broker sync | Auto-generated | Bearer token for `POST /api/sync` |
| `JOURNAL_APP_URL` | Broker sync | `http://localhost:3000` | Target URL for local sync scripts |
| `FUTU_START_DATE` | Optional | All history | Optional `YYYY-MM-DD` cutoff (e.g. `2026-12-01`) |

---

## Verification

```powershell
.\verify.ps1   # Windows
./verify.sh    # macOS / Linux
```
