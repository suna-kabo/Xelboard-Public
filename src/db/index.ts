import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

type AppDb = ReturnType<typeof drizzlePg<typeof schema>> | ReturnType<typeof drizzlePglite<typeof schema>>;

const globalForDb = globalThis as unknown as {
  __journalDb?: AppDb;
  __journalPool?: Pool;
  __journalPglite?: PGlite;
  __journalSchemaReady?: Promise<void>;
};

function createDb(): AppDb {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    globalForDb.__journalPool = pool;
    return drizzlePg(pool, { schema });
  }

  const isTest = process.env.VITEST === "true" || process.env.NODE_ENV === "test";
  if (isTest) {
    const client = new PGlite("memory://");
    globalForDb.__journalPglite = client;
    return drizzlePglite(client, { schema });
  }

  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  globalForDb.__journalPglite = client;
  return drizzlePglite(client, { schema });
}

export function getDb(): AppDb {
  if (!globalForDb.__journalDb) {
    globalForDb.__journalDb = createDb();
  }
  return globalForDb.__journalDb;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY DEFAULT 1,
    account_equity DOUBLE PRECISION NOT NULL DEFAULT 100000,
    default_risk_pct DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    trail_ema TEXT NOT NULL DEFAULT '10',
    first_trim_r DOUBLE PRECISION NOT NULL DEFAULT 3.0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS trades (
    id TEXT PRIMARY KEY,
    ticker TEXT NOT NULL,
    broker TEXT NOT NULL,
    direction TEXT NOT NULL,
    status TEXT NOT NULL,
    entry_strategy TEXT NOT NULL DEFAULT 'Unspecified',
    entry_thesis TEXT NOT NULL DEFAULT '',
    entry_date TIMESTAMPTZ NOT NULL,
    exit_date TIMESTAMPTZ,
    entry_price DOUBLE PRECISION NOT NULL,
    exit_price DOUBLE PRECISION,
    open_shares DOUBLE PRECISION NOT NULL,
    total_entry_shares DOUBLE PRECISION NOT NULL,
    realized_pnl DOUBLE PRECISION NOT NULL DEFAULT 0,
    stop_loss_price DOUBLE PRECISION,
    initial_stop_loss_price DOUBLE PRECISION,
    current_price DOUBLE PRECISION,
    entry_adr_pct DOUBLE PRECISION,
    current_adr_pct DOUBLE PRECISION,
    ema9 DOUBLE PRECISION,
    ema10 DOUBLE PRECISION,
    ema20 DOUBLE PRECISION,
    ema50 DOUBLE PRECISION,
    sma200 DOUBLE PRECISION,
    rsi14 DOUBLE PRECISION,
    next_earnings_date TEXT,
    sector TEXT,
    execution_grade TEXT,
    discipline_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    discipline_notes TEXT NOT NULL DEFAULT '',
    telemetry_updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS fills (
    id TEXT PRIMARY KEY,
    trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
    external_fill_id TEXT NOT NULL UNIQUE,
    broker TEXT NOT NULL,
    ticker TEXT NOT NULL,
    side TEXT NOT NULL,
    quantity DOUBLE PRECISION NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    commission DOUBLE PRECISION NOT NULL DEFAULT 0,
    executed_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sync_logs (
    id TEXT PRIMARY KEY,
    broker TEXT NOT NULL,
    status TEXT NOT NULL,
    fills_imported INTEGER NOT NULL DEFAULT 0,
    trades_updated INTEGER NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS ai_reviews (
    id TEXT PRIMARY KEY,
    trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
    verdict TEXT NOT NULL,
    suggested_trailing_stop DOUBLE PRECISION,
    trailing_stop_basis TEXT NOT NULL DEFAULT '',
    next_scale_out_price DOUBLE PRECISION,
    next_scale_out_r DOUBLE PRECISION,
    scale_out_plan TEXT NOT NULL DEFAULT '',
    entry_review TEXT NOT NULL DEFAULT '',
    rationale TEXT NOT NULL DEFAULT '',
    risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    news_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    model_used TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS ai_chat_messages (
    id TEXT PRIMARY KEY,
    trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    model_used TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO settings (id, account_equity, default_risk_pct, trail_ema, first_trim_r)
   VALUES (1, 100000, 1.0, '10', 3.0)
   ON CONFLICT (id) DO NOTHING`,
];

export async function ensureSchema(): Promise<void> {
  if (!globalForDb.__journalSchemaReady) {
    globalForDb.__journalSchemaReady = (async () => {
      const db = getDb();
      for (const stmt of SCHEMA_STATEMENTS) {
        await db.execute(sql.raw(stmt));
      }
    })();
  }
  return globalForDb.__journalSchemaReady;
}
