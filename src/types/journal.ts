import type {
  AiChatMessageRow,
  AiReviewRow,
  FillRow,
  SettingsRow,
  SyncLogRow,
  TradeRow,
} from "@/db/schema";
import type { ComputedTradeMetrics, PortfolioSummary } from "@/lib/trade-math";

export interface EnrichedTradeDto extends TradeRow {
  fills: FillRow[];
  latestAiReview?: AiReviewRow | null;
  metrics: ComputedTradeMetrics;
}

export interface TradesApiResponse {
  trades: EnrichedTradeDto[];
  summary: PortfolioSummary;
  settings: SettingsRow;
}

export type {
  AiChatMessageRow,
  AiReviewRow,
  PortfolioSummary,
  SettingsRow,
  SyncLogRow,
};
