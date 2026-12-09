<div align="center">

# Xelboard

**A minimalist US equities & ETF swing-trading journal with deterministic R-multiple & ADR risk math, portfolio allocation telemetry, and privacy-first Futu / IBKR sync.**

[![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Postgres / PGlite](https://img.shields.io/badge/DB-Neon%20Postgres%20%7C%20PGlite-059669)](https://neon.tech/)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc)](LICENSE)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsuna-kabo%2FXelboard-Public&project-name=xelboard&repository-name=xelboard&env=OWNER_PASSWORD&envDescription=Choose%20a%20login%20password%20for%20your%20personal%20Xelboard%20instance&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%2C%22productSlug%22%3A%22neon%22%7D%5D)

</div>

---

## Why Xelboard?

Most trading journals lock your fills behind third-party broker credentials or clutter your screen with noise. **Xelboard** keeps broker sessions 100% on your PC, computes clean position sizing & `R` telemetry locally or in your own private Vercel instance, and stays scannable at a glance.

```mermaid
flowchart LR
  subgraph PC["Your PC (Broker Credentials Stay Local)"]
    Futu["Futu OpenD / IBKR Gateway"] --> Sync["Sync-Xelboard.bat (Auto-launches OpenD)"]
  end
  Sync -->|"Normalized Fills + Active Stops + USD Equity (HTTPS Bearer)"| API["POST /api/sync"]
  API --> DB[("Built-in PGlite (Local) or Neon Postgres (Vercel)")]
  DB --> UI["Xelboard Web & Mobile PWA (Positions · Journal · Analytics)"]
```

---

## Key Capabilities

| Area | What You Get |
| :--- | :--- |
| **Positions Dashboard** | Account Value, **Open Unrealized P&L** (with `%` of equity), **Realized P&L** (`1D` \| `1M` \| `All` toggle), Total Open Heat %, Invested / Cash %, and high-contrast Portfolio Allocation Bar. |
| **8-Column Sortable Journal** | Scannable `#N` + readable date (`Dec 07 · 2d`), multi-column sorting (`Date`, `Ticker`, `Size`, `RR`, `P&L`, `Risk %`, `Hold`, `Grade`), scroll position memory, and `0 -> N -> 0` automatic round-trip grouping. |
| **Stop-Loss History** | Permanently locks `Initial 1R Stop` while tracking your live `Stop-Loss Price` (or Futu stop orders) — automatically surfacing `Orig $...` whenever you move a stop. |
| **Interactive Analytics** | Date presets (`All`, `7D`, `30D`, `90D`, `This Month`, `YTD`), Month selector, custom `From → To` range, Cumulative P&L Curve vs. R-Multiple Distribution, Execution & Sizing Panel (`Avg Size`, `Avg Hold W/L`, `Avg Stop ADR %`, `Max Streak`), and `Monthly / Ticker / Strategy & Grade / LONG vs SHORT` tables. |
| **Instant Refresh & UX** | 1-click top-bar **Refresh** updates live quotes & 20-day `ADR %` (and auto-opens Futu OpenD when running locally). Built-in Light / lifted Dark mode, `EN / 繁中`, `USD / HKD` (`1 USD = 7.78 HKD`), `Cmd/Ctrl+K` palette, and PWA support. |

---

## Option A — Beginner Local Setup (No Git, No Database, No Coding)

Perfect for Windows users who want everything running locally on their own PC in 2 minutes:

1. **Download Xelboard** — Click **`<> Code`** → **`Download ZIP`** on GitHub and unzip it to your Desktop or a folder of your choice.
2. **Install Node.js** — Download the **LTS** installer from [nodejs.org](https://nodejs.org) and click Next until finished.
3. **Double-click `Start-Xelboard.bat`** — On first run it automatically:
   - Installs dependencies
   - Generates `.env.local` with random local secrets and built-in PGlite storage (zero Docker/Postgres setup)
   - Opens `http://localhost:3000` (default password: **`xelboard`**)

### Optional: Connecting Futu on a Fresh Windows PC

Only needed if you want automatic Futu fill & stop-loss sync (skip this if logging trades manually):

1. Install & log in to **Futu OpenD (GUI)** from Futu's official website using your Futu account.
2. Install **Python** from [python.org/downloads](https://www.python.org/downloads/) (**be sure to check `"Add python.exe to PATH"`** at the bottom of the installer).
3. Double-click **`Sync-Xelboard.bat`** — it automatically installs `futu-api` on first run, opens `Futu_OpenD-GUI` if it isn't running yet, and syncs your fills, active stop orders, live prices, and USD equity.

> **macOS / Linux:** Run `./start-xelboard.sh` to start locally and `./sync-xelboard.sh` to sync brokers.

---

## Option B — 1-Click Cloud Deploy (Access from Phone + PC)

Deploy your own private instance to **Vercel + Neon Postgres** (free tiers work out of the box):

1. Click **[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsuna-kabo%2FXelboard-Public&project-name=xelboard&repository-name=xelboard&env=OWNER_PASSWORD&envDescription=Choose%20a%20login%20password%20for%20your%20personal%20Xelboard%20instance&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%7D%5D)**.
2. Connect the free **Neon Postgres** integration when prompted.
3. Enter **`OWNER_PASSWORD`** (the only required variable).
4. Open your new `https://*.vercel.app` link on your phone and tap **Add to Home Screen** to install as a standalone app.

> To push local Futu/IBKR trades to your cloud URL, copy `.env.example` to `.env.local` on your PC, set `JOURNAL_APP_URL` and a matching `SYNC_TOKEN` in both `.env.local` and Vercel Environment Variables, then double-click `Sync-Xelboard.bat`.

---

## Configuration Reference (`.env.local` / Vercel Env)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `OWNER_PASSWORD` | Yes | `xelboard` (local) | Your login password (`AUTH_SECRET` auto-derives if omitted) |
| `DATABASE_URL` | Cloud only | Local PGlite | Set automatically by Vercel Neon integration |
| `SYNC_TOKEN` | Broker sync | Auto-generated | Bearer token shared between PC sync script and `/api/sync` |
| `JOURNAL_APP_URL` | Broker sync | `http://localhost:3000` | Target URL (`http://localhost:3000` or `https://your-app.vercel.app`) |
| `FUTU_START_DATE` | Optional | All history | Optional `YYYY-MM-DD` cutoff filter (e.g. `2026-12-01`) |
| `FUTU_OPEND_EXE` | Optional | Auto-detected | Custom path to `Futu_OpenD-GUI.exe` if outside `Downloads`/`Desktop` |

---

## Verification

```powershell
# Windows
.\verify.ps1

# macOS / Linux
./verify.sh
```
