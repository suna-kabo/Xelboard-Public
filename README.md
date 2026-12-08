# Xelboard

A cloud-ready US equities & ETF swing-trading journal with deterministic R-multiple & ADR risk math, local-only broker sync (IBKR & Futu), and a server-side BYOK AI exit execution & entry review agent.

## Key Features

- **Round-Trip Trade Grouping:** Automatically groups scale-ins and partial scale-outs (`0 -> N -> 0` shares) into single `LONG` or `SHORT` swing trades while preserving every execution in the Fill Ledger.
- **Deterministic Risk & ADR Math:** Computes `RR`, `Risk %`, `Open Heat %` (`0%` once moved to breakeven), `Entry / Current ADR %`, `Stop-Loss ADR %`, `Hold Days`, `Position Size`, `EMA 9/10/20/50`, `SMA 200`, and `RSI 14` in unit-tested TypeScript. Missing market values render honestly as `—`.
- **Configurable Exit Playbook:** Customize `Account Equity`, `Default Risk %`, `Trailing EMA` (`9`, `10`, `20`, or `none`), and `First Trim Target (R)` in `Connections`.
- **Server-Side BYOK AI Exit Agent + News:** Connects to any OpenAI-compatible provider (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` — e.g. Google AI Studio Gemini, OpenRouter, DeepSeek, OpenAI) strictly from server-side environment variables to suggest concrete trailing-stop and scale-out levels alongside recent ticker news.
- **Swiss Ledger / Obsidian Desk UI:** Instant Light/Dark toggle, `EN / 繁中` toggle, `Cmd/Ctrl+K` command palette, responsive mobile layout, and installable PWA manifest.

---

## Security Architecture

- **Broker Credentials Stay 100% Local:** `scripts/sync-brokers.ts` runs on your PC against your local IBKR Client Portal Gateway (`https://localhost:5000/v1/api`) and Futu OpenD (`127.0.0.1:11111`), pushing normalized fills to `POST /api/sync` using `Authorization: Bearer <SYNC_TOKEN>`.
- **Single-Owner Authentication:** All pages and API routes (except `/login`, `/api/auth/*`, `/api/sync`, and PWA manifest/icon) require an `HttpOnly`, `SameSite=Lax` HMAC-SHA256 session cookie.
- **Server-Only AI Key:** `AI_API_KEY` lives exclusively in `.env.local` or Vercel Encrypted Environment Variables and is never serialized to the browser or stored in the database.

---

## Local Development

```bash
git clone https://github.com/suna-kabo/Xelboard.git
cd Xelboard
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.  
When `OWNER_PASSWORD` is unset in local development, the default password is `journal-dev`. Embedded PGlite storage is created automatically under `.data/pglite` (zero Docker required).

---

## Deploying to Vercel + Neon Postgres

1. Create a PostgreSQL database (e.g., [Neon](https://neon.tech)) and copy its connection string.
2. Deploy this repository to Vercel and configure the following **Encrypted Environment Variables**:
   - `DATABASE_URL` — Postgres connection string (`?sslmode=require`)
   - `OWNER_PASSWORD` — Strong password for your personal login
   - `AUTH_SECRET` — Random 32+ character secret for signing session cookies
   - `SYNC_TOKEN` — Bearer token used by your local PC sync CLI
   - `AI_BASE_URL` — e.g. `https://generativelanguage.googleapis.com/v1beta/openai`
   - `AI_API_KEY` — Your server-side AI API key
   - `AI_MODEL` — e.g. `gemini-2.5-flash`
3. On your phone, open the Vercel URL, sign in, and choose **Add to Home Screen** (Safari iOS / Chrome Android) to install Xelboard as a standalone PWA.

---

## Local Broker Sync CLI

Copy `.env.example` to `.env.local` on your PC, set `JOURNAL_APP_URL` (your Vercel URL or `http://localhost:3000`) and `SYNC_TOKEN`. With IBKR Client Portal Gateway and/or Futu OpenD running locally (`pip install futu-api` for Futu):

- **Windows (1-click):** Double-click `Sync-Xelboard.bat` (or create a desktop shortcut to it)
- **macOS / Linux:** Run `./sync-xelboard.sh`
- **CLI:**
  ```bash
  npm run sync:brokers -- --broker=all
  # or Futu only:
  npm run sync:futu
  ```

---

## Verification

```powershell
.\verify.ps1
```
