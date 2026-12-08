import {
  pgTable,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  accountEquity: doublePrecision("account_equity").notNull().default(100000),
  defaultRiskPct: doublePrecision("default_risk_pct").notNull().default(1.0),
  trailEma: text("trail_ema").notNull().default("10"),
  firstTrimR: doublePrecision("first_trim_r").notNull().default(3.0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const trades = pgTable("trades", {
  id: text("id").primaryKey(),
  ticker: text("ticker").notNull(),
  broker: text("broker").notNull(),
  direction: text("direction").notNull(),
  status: text("status").notNull(),
  entryStrategy: text("entry_strategy").notNull().default("Unspecified"),
  entryThesis: text("entry_thesis").notNull().default(""),
  entryDate: timestamp("entry_date", { withTimezone: true }).notNull(),
  exitDate: timestamp("exit_date", { withTimezone: true }),
  entryPrice: doublePrecision("entry_price").notNull(),
  exitPrice: doublePrecision("exit_price"),
  openShares: doublePrecision("open_shares").notNull(),
  totalEntryShares: doublePrecision("total_entry_shares").notNull(),
  realizedPnl: doublePrecision("realized_pnl").notNull().default(0),
  stopLossPrice: doublePrecision("stop_loss_price"),
  initialStopLossPrice: doublePrecision("initial_stop_loss_price"),
  currentPrice: doublePrecision("current_price"),
  entryAdrPct: doublePrecision("entry_adr_pct"),
  currentAdrPct: doublePrecision("current_adr_pct"),
  ema9: doublePrecision("ema9"),
  ema10: doublePrecision("ema10"),
  ema20: doublePrecision("ema20"),
  ema50: doublePrecision("ema50"),
  sma200: doublePrecision("sma200"),
  rsi14: doublePrecision("rsi14"),
  nextEarningsDate: text("next_earnings_date"),
  sector: text("sector"),
  executionGrade: text("execution_grade"),
  disciplineTags: jsonb("discipline_tags").$type<string[]>().notNull().default([]),
  disciplineNotes: text("discipline_notes").notNull().default(""),
  telemetryUpdatedAt: timestamp("telemetry_updated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fills = pgTable("fills", {
  id: text("id").primaryKey(),
  tradeId: text("trade_id")
    .notNull()
    .references(() => trades.id, { onDelete: "cascade" }),
  externalFillId: text("external_fill_id").notNull().unique(),
  broker: text("broker").notNull(),
  ticker: text("ticker").notNull(),
  side: text("side").notNull(),
  quantity: doublePrecision("quantity").notNull(),
  price: doublePrecision("price").notNull(),
  commission: doublePrecision("commission").notNull().default(0),
  executedAt: timestamp("executed_at", { withTimezone: true }).notNull(),
});

export const syncLogs = pgTable("sync_logs", {
  id: text("id").primaryKey(),
  broker: text("broker").notNull(),
  status: text("status").notNull(),
  fillsImported: integer("fills_imported").notNull().default(0),
  tradesUpdated: integer("trades_updated").notNull().default(0),
  message: text("message").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export interface NewsItem {
  title: string;
  publisher: string;
  link: string;
  publishedAt: string | null;
}

export const aiReviews = pgTable("ai_reviews", {
  id: text("id").primaryKey(),
  tradeId: text("trade_id")
    .notNull()
    .references(() => trades.id, { onDelete: "cascade" }),
  verdict: text("verdict").notNull(),
  suggestedTrailingStop: doublePrecision("suggested_trailing_stop"),
  trailingStopBasis: text("trailing_stop_basis").notNull().default(""),
  nextScaleOutPrice: doublePrecision("next_scale_out_price"),
  nextScaleOutR: doublePrecision("next_scale_out_r"),
  scaleOutPlan: text("scale_out_plan").notNull().default(""),
  entryReview: text("entry_review").notNull().default(""),
  rationale: text("rationale").notNull().default(""),
  riskFlags: jsonb("risk_flags").$type<string[]>().notNull().default([]),
  newsItems: jsonb("news_items").$type<NewsItem[]>().notNull().default([]),
  modelUsed: text("model_used").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiChatMessages = pgTable("ai_chat_messages", {
  id: text("id").primaryKey(),
  tradeId: text("trade_id")
    .notNull()
    .references(() => trades.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  modelUsed: text("model_used"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SettingsRow = typeof settings.$inferSelect;
export type TradeRow = typeof trades.$inferSelect;
export type FillRow = typeof fills.$inferSelect;
export type SyncLogRow = typeof syncLogs.$inferSelect;
export type AiReviewRow = typeof aiReviews.$inferSelect;
export type AiChatMessageRow = typeof aiChatMessages.$inferSelect;
