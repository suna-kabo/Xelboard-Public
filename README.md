# Xelboard

A clean US equities & ETF swing-trading journal with deterministic R-multiple & ADR risk math, portfolio sizing telemetry, optional local broker sync (Futu OpenD & IBKR), and a conversational AI Exit Coach.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsuna-kabo%2FXelboard-Public&project-name=xelboard&repository-name=xelboard&env=OWNER_PASSWORD&envDescription=Choose%20a%20login%20password%20for%20your%20personal%20Xelboard%20instance&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%7D%5D)

---

## Features

- **Portfolio Positions Main View:** Account Value, Unrealized P&L, Realized P&L, Total Open Heat %, Invested / Cash split, visual Portfolio Allocation Bar, and position sizing (`%` & `$`).
- **Round-Trip Trade Grouping:** Automatically groups scale-ins and partial scale-outs (`0 -> N -> 0` shares) into `LONG` or `SHORT` swing trades while preserving every execution in the Fill Ledger.
- **Deterministic Risk & ADR Math:** Computes `RR`, `Initial Risk %`, `Open Heat %` (`0%` once stop moves to breakeven or better), `Entry / Current ADR %`, `Stop-Loss ADR %`, and `Hold Days`. Missing metrics display honestly as `—`.
- **Interactive Analytics:** Filter by status, `LONG / SHORT`, broker, and period (`7D`, `30D`, `This Month`); inspect 12 execution & sizing KPIs (`Avg Position Size`, `Avg Hold Days`, `Avg Stop-Loss ADR %`, `Max Win/Loss Streak`, `Profit Factor`, `Expectancy`), `R-Multiple Distribution`, `Cumulative P&L Curve`, and breakdowns by Strategy, Grade, Direction, and Discipline Tag.
- **Conversational AI Exit Coach:** Server-side BYOK OpenAI-compatible AI chat inside each trade modal (`Hold / Tighten Stop / Trim Partial / Exit`), auto-rotating fast OpenRouter models and silently incorporating recent Yahoo Finance ticker news.
- **Bilingual & Multi-Currency UI:** Light/Dark themes, full `EN / 繁中` translation, `USD / HKD` display currency toggle (`1 USD = 7.78 HKD`), `Cmd/Ctrl+K` command palette, and installable PWA manifest.

---

## Quick Start 1 — Local App (Zero Database, Zero Keys)

Works completely offline on Windows, macOS, or Linux using embedded PGlite storage (`.data/pglite` — no Postgres or Docker needed):

```bash
git clone https://github.com/suna-kabo/Xelboard-Public.git
cd Xelboard-Public
```

- **Windows:** Double-click `Start-Xelboard.bat`
- **macOS / Linux:** Run `./start-xelboard.sh`

On first launch, it installs dependencies, creates `.env.local` automatically with random local secrets, opens `http://localhost:3000`, and sets your default login password to **`xelboard`** (change `OWNER_PASSWORD` in `.env.local` anytime).

---

## Quick Start 2 — 1-Click Cloud Deploy (Vercel + Auto Free Neon DB)

Use this if you want to access your journal from your phone, iPad, and PC:

1. Click **[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsuna-kabo%2FXelboard-Public&project-name=xelboard&repository-name=xelboard&env=OWNER_PASSWORD&envDescription=Choose%20a%20login%20password%20for%20your%20personal%20Xelboard%20instance&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%7D%5D)** above.
2. Connect a free **Neon Postgres** store when prompted and enter **1 environment variable**:
   - `OWNER_PASSWORD` — your personal login password (`AUTH_SECRET` is automatically derived if omitted).
3. *(Optional)* To enable **AI Exit Coach**, paste a free API key from [OpenRouter](https://openrouter.ai/keys) (`sk-or-v1-...`) as `AI_API_KEY` in Vercel Environment Variables and redeploy — OpenRouter endpoint & fast free models are auto-detected.
4. *(Optional)* Open your deployed URL on iOS Safari / Android Chrome and choose **Add to Home Screen** to install as a standalone app.

---

## Optional: Local PC Broker Sync (Futu OpenD & IBKR)

Broker credentials stay 100% on your PC (`scripts/sync-brokers.ts` + `scripts/sync-futu.py`). Nothing from your broker is stored on cloud servers except normalized trade fills pushed to `POST /api/sync`.

1. In `.env.local` on your PC, set:
   - `JOURNAL_APP_URL` — `http://localhost:3000` or your `https://your-app.vercel.app` URL
   - `SYNC_TOKEN` — matching token (for cloud sync, add the same `SYNC_TOKEN` in Vercel Environment Variables)
2. Start **Futu OpenD** (`pip install futu-api` if using Futu — pulls fills, active stop-loss orders, and USD account equity) and/or **IBKR Client Portal Gateway** (`https://localhost:5000/v1/api`).
3. Double-click `Sync-Xelboard.bat` (Windows) or run `./sync-xelboard.sh` (macOS/Linux).

> Tip: By default Futu sync pulls trades starting December 1 of the current year. Set `FUTU_START_DATE=YYYY-MM-DD` in `.env.local` to customize.

---

## Verification

```powershell
# Windows
.\verify.ps1

# macOS / Linux
./verify.sh
```
