import type { RawFillInput } from "./round-trip";

export interface DemoTradePreset {
  broker: "IBKR" | "Futu";
  ticker: string;
  entryStrategy: string;
  entryThesis: string;
  stopLossPrice: number;
  initialStopLossPrice: number;
  currentPrice: number;
  entryAdrPct: number;
  currentAdrPct: number;
  ema9: number;
  ema10: number;
  ema20: number;
  ema50: number;
  sma200: number;
  rsi14: number;
  nextEarningsDate: string | null;
  sector: string;
  theme?: string | null;
  executionGrade: string | null;
  disciplineTags: string[];
  disciplineNotes: string;
}

export const DEMO_FILLS: RawFillInput[] = [
  // Open LONG NVDA with partial trim (+3.2R, stop moved to breakeven, trailing 10 EMA)
  {
    externalFillId: "demo-nvda-1",
    broker: "IBKR",
    ticker: "NVDA",
    side: "BUY",
    quantity: 120,
    price: 124.5,
    commission: 1.2,
    executedAt: new Date(Date.now() - 9 * 86400_000),
  },
  {
    externalFillId: "demo-nvda-2",
    broker: "IBKR",
    ticker: "NVDA",
    side: "SELL",
    quantity: 20,
    price: 138.2,
    commission: 0.8,
    executedAt: new Date(Date.now() - 4 * 86400_000),
  },
  // Open LONG PLTR in initial risk / approaching trim
  {
    externalFillId: "demo-pltr-1",
    broker: "Futu",
    ticker: "PLTR",
    side: "BUY",
    quantity: 180,
    price: 62.4,
    commission: 1.5,
    executedAt: new Date(Date.now() - 4 * 86400_000),
  },
  // Open SHORT SMCI (bearish breakdown)
  {
    externalFillId: "demo-smci-1",
    broker: "IBKR",
    ticker: "SMCI",
    side: "SELL",
    quantity: 150,
    price: 44.8,
    commission: 1.5,
    executedAt: new Date(Date.now() - 3 * 86400_000),
  },
  // Closed winning LONG HOOD
  {
    externalFillId: "demo-hood-1",
    broker: "Futu",
    ticker: "HOOD",
    side: "BUY",
    quantity: 250,
    price: 31.2,
    commission: 1.5,
    executedAt: new Date(Date.now() - 22 * 86400_000),
  },
  {
    externalFillId: "demo-hood-2",
    broker: "Futu",
    ticker: "HOOD",
    side: "SELL",
    quantity: 250,
    price: 38.4,
    commission: 1.5,
    executedAt: new Date(Date.now() - 12 * 86400_000),
  },
  // Closed small stop-out LONG COIN (-1R discipline)
  {
    externalFillId: "demo-coin-1",
    broker: "IBKR",
    ticker: "COIN",
    side: "BUY",
    quantity: 40,
    price: 298.0,
    commission: 1.0,
    executedAt: new Date(Date.now() - 17 * 86400_000),
  },
  {
    externalFillId: "demo-coin-2",
    broker: "IBKR",
    ticker: "COIN",
    side: "SELL",
    quantity: 40,
    price: 289.5,
    commission: 1.0,
    executedAt: new Date(Date.now() - 15 * 86400_000),
  },
];

export const DEMO_PRESETS: Record<string, DemoTradePreset> = {
  "IBKR::NVDA": {
    broker: "IBKR",
    ticker: "NVDA",
    entryStrategy: "ORH Breakout",
    entryThesis: "Tight 6-day consolidation above 20 EMA, broke opening range high on 1.6x RVOL.",
    stopLossPrice: 124.5,
    initialStopLossPrice: 120.8,
    currentPrice: 139.4,
    entryAdrPct: 4.1,
    currentAdrPct: 4.3,
    ema9: 134.1,
    ema10: 133.2,
    ema20: 129.4,
    ema50: 122.0,
    sma200: 109.5,
    rsi14: 67.4,
    nextEarningsDate: "2027-02-24",
    sector: "Semiconductors",
    theme: "Semis",
    executionGrade: "A+",
    disciplineTags: ["Followed Plan"],
    disciplineNotes: "Trimmed 20 shares near +3.7R and moved stop to breakeven.",
  },
  "Futu::PLTR": {
    broker: "Futu",
    ticker: "PLTR",
    entryStrategy: "EMA Pullback",
    entryThesis: "Inside-day bounce off rising 10 EMA after strong earnings gap.",
    stopLossPrice: 60.4,
    initialStopLossPrice: 60.4,
    currentPrice: 66.9,
    entryAdrPct: 4.8,
    currentAdrPct: 4.6,
    ema9: 64.2,
    ema10: 63.8,
    ema20: 61.1,
    ema50: 54.5,
    sma200: 41.2,
    rsi14: 64.1,
    nextEarningsDate: "2027-02-03",
    sector: "Enterprise Software",
    theme: "AI / Software",
    executionGrade: "A",
    disciplineTags: ["Followed Plan"],
    disciplineNotes: "Holding full size until +3R or 10 EMA break.",
  },
  "IBKR::SMCI": {
    broker: "IBKR",
    ticker: "SMCI",
    entryStrategy: "Short Laggard",
    entryThesis: "Failed bounce into declining 20 EMA on weak volume; stopped below LOD failure.",
    stopLossPrice: 47.0,
    initialStopLossPrice: 47.0,
    currentPrice: 40.9,
    entryAdrPct: 6.4,
    currentAdrPct: 6.1,
    ema9: 42.8,
    ema10: 43.2,
    ema20: 45.1,
    ema50: 49.8,
    sma200: 58.2,
    rsi14: 36.2,
    nextEarningsDate: null,
    sector: "Hardware",
    theme: "Semis",
    executionGrade: "A",
    disciplineTags: ["Followed Plan"],
    disciplineNotes: "Short side working smoothly; watching 10 EMA resistance.",
  },
  "Futu::HOOD": {
    broker: "Futu",
    ticker: "HOOD",
    entryStrategy: "Base Break",
    entryThesis: "Multi-week cup breakout with surging volume.",
    stopLossPrice: 36.8,
    initialStopLossPrice: 29.7,
    currentPrice: 38.4,
    entryAdrPct: 4.9,
    currentAdrPct: 4.7,
    ema9: 37.1,
    ema10: 36.8,
    ema20: 34.9,
    ema50: 30.8,
    sma200: 24.4,
    rsi14: 61.8,
    nextEarningsDate: null,
    sector: "Fintech",
    theme: "Crypto",
    executionGrade: "A+",
    disciplineTags: ["Followed Plan"],
    disciplineNotes: "Closed cleanly on first daily close below 10 EMA.",
  },
  "IBKR::COIN": {
    broker: "IBKR",
    ticker: "COIN",
    entryStrategy: "EP",
    entryThesis: "Attempted continuation off high tight flag; market faded intraday.",
    stopLossPrice: 289.5,
    initialStopLossPrice: 289.5,
    currentPrice: 289.5,
    entryAdrPct: 5.7,
    currentAdrPct: 5.5,
    ema9: 292.0,
    ema10: 291.2,
    ema20: 284.0,
    ema50: 262.0,
    sma200: 230.0,
    rsi14: 48.0,
    nextEarningsDate: null,
    sector: "Crypto Equities",
    theme: "Isolated",
    executionGrade: "A",
    disciplineTags: ["Followed Plan"],
    disciplineNotes: "Respected tight stop immediately; kept loss locked to -1.0R.",
  },
};
