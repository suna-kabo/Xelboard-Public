import type {
  FillRow,
  SettingsRow,
  SyncLogRow,
  TradeRow,
} from "@/db/schema";
import type { ComputedTradeMetrics, PortfolioSummary } from "@/lib/trade-math";

export interface EnrichedTradeDto extends TradeRow {
  tradeNumber: number;
  fills: FillRow[];
  metrics: ComputedTradeMetrics;
}

export interface TradesApiResponse {
  trades: EnrichedTradeDto[];
  summary: PortfolioSummary;
  settings: SettingsRow;
}

export type { PortfolioSummary, SettingsRow, SyncLogRow };
