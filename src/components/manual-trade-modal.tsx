"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import type { EnrichedTradeDto } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { StrategySelector } from "./strategy-selector";
import { ThemeSelector } from "./theme-selector";
import { formatPct } from "@/lib/format";

interface ManualTradeModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (trade: EnrichedTradeDto) => void;
  accountEquity?: number;
}

export function ManualTradeModal({
  open,
  onClose,
  onCreated,
  accountEquity = 100000,
}: ManualTradeModalProps) {
  const { t, money } = useAppPrefs();
  const [ticker, setTicker] = useState("");
  const [direction, setDirection] = useState<"LONG" | "SHORT">("LONG");
  const [entryPrice, setEntryPrice] = useState("");
  const [shares, setShares] = useState("");
  const [stopLossPrice, setStopLossPrice] = useState("");
  const [entryStrategy, setEntryStrategy] = useState("Breakout");
  const [theme, setTheme] = useState<string | null>(null);
  const [maxPosCapPct, setMaxPosCapPct] = useState<number | null>(25);
  const [entryThesis, setEntryThesis] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ep = Number(entryPrice);
    const sh = Number(shares);
    const sl = stopLossPrice.trim() ? Number(stopLossPrice) : null;

    if (!ticker.trim() || !Number.isFinite(ep) || ep <= 0 || !Number.isFinite(sh) || sh <= 0) {
      toast.error("Enter a valid ticker, entry price, and share count.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: ticker.trim().toUpperCase(),
          direction,
          broker: "Manual",
          entryPrice: ep,
          shares: sh,
          stopLossPrice: sl,
          entryStrategy: entryStrategy.trim() || "Unspecified",
          theme: theme?.trim() || null,
          entryThesis,
        }),
      });
      if (!res.ok) throw new Error("Failed to create trade");
      const data = (await res.json()) as { trade: EnrichedTradeDto };
      onCreated(data.trade);
      toast.success(`${data.trade.ticker} logged with live telemetry check`);
      setTicker("");
      setEntryPrice("");
      setShares("");
      setStopLossPrice("");
      setTheme(null);
      setEntryThesis("");
      onClose();
    } catch {
      toast.error("Failed to log trade.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md surface-panel rounded-lg p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Log Swing Trade</h2>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                    Ticker
                  </label>
                  <input
                    type="text"
                    required
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value.toUpperCase())}
                    placeholder="NVDA"
                    className="w-full px-3 py-1.5 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                    Direction
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-md surface-elevated text-xs">
                    {(["LONG", "SHORT"] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setDirection(dir)}
                        className={`py-1 rounded font-mono-num transition ${
                          direction === dir
                            ? "surface-panel font-semibold text-[var(--ink-primary)]"
                            : "text-[var(--ink-secondary)]"
                        }`}
                      >
                        {dir}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                    Entry Price
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={entryPrice}
                    onChange={(e) => setEntryPrice(e.target.value)}
                    placeholder="125.00"
                    className="w-full px-3 py-1.5 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                    Shares
                  </label>
                  <input
                    type="number"
                    step="1"
                    required
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                    placeholder="100"
                    className="w-full px-3 py-1.5 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                    Stop-Loss
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={stopLossPrice}
                    onChange={(e) => setStopLossPrice(e.target.value)}
                    placeholder="121.00"
                    className="w-full px-3 py-1.5 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                  />
                </div>
              </div>

              {(() => {
                const ep = Number(entryPrice);
                const sl = Number(stopLossPrice);
                const sh = Number(shares);
                const riskPerShare =
                  Number.isFinite(ep) && Number.isFinite(sl) && ep > 0 && sl > 0
                    ? direction === "LONG"
                      ? ep - sl
                      : sl - ep
                    : 0;
                const canCalc = riskPerShare > 0 && accountEquity > 0;
                const estPosVal =
                  Number.isFinite(ep) && Number.isFinite(sh) && ep > 0 && sh > 0
                    ? ep * sh
                    : null;
                const estPosPct =
                  estPosVal != null && accountEquity > 0
                    ? (estPosVal / accountEquity) * 100
                    : null;
                const estRiskDollar =
                  canCalc && Number.isFinite(sh) && sh > 0
                    ? riskPerShare * sh
                    : null;
                const stopPct =
                  canCalc && ep > 0 ? (riskPerShare / ep) * 100 : null;
                const exceedsCap =
                  maxPosCapPct != null &&
                  estPosPct != null &&
                  estPosPct > maxPosCapPct;

                return (
                  <div className="rounded-lg surface-elevated p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[var(--ink-secondary)]">
                        {t.detail.riskCalc}
                        {stopPct != null && (
                          <span className="ml-1.5 font-mono-num text-[var(--ink-primary)]">
                            · SL {formatPct(stopPct, 2)}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1 font-mono-num">
                        {[0.3, 0.5, 1, 1.5, 2].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            disabled={!canCalc}
                            onClick={() => {
                              let calcShares = Math.max(
                                1,
                                Math.floor((accountEquity * (pct / 100)) / riskPerShare)
                              );
                              if (maxPosCapPct != null && ep > 0) {
                                const capShares = Math.max(
                                  1,
                                  Math.floor(
                                    (accountEquity * (maxPosCapPct / 100)) / ep
                                  )
                                );
                                calcShares = Math.min(calcShares, capShares);
                              }
                              setShares(String(calcShares));
                            }}
                            className="px-2 py-0.5 rounded-full surface-panel border hairline-border text-[11px] hover:border-[var(--ink-primary)] disabled:opacity-40 transition"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {t.detail.maxPosCap}
                      </span>
                      <div className="flex items-center gap-1 font-mono-num">
                        {([20, 25, 35, null] as const).map((cap) => {
                          const active = maxPosCapPct === cap;
                          return (
                            <button
                              key={cap ?? "off"}
                              type="button"
                              onClick={() => setMaxPosCapPct(cap)}
                              className={`px-2 py-0.5 rounded-full border text-[11px] transition ${
                                active
                                  ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)] border-[var(--ink-primary)]"
                                  : "surface-panel hairline-border text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {cap != null ? `${cap}%` : t.detail.noCap}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {estPosVal != null && (
                      <div className="flex items-center justify-between font-mono-num text-[11px] text-[var(--ink-secondary)]">
                        <span>
                          {t.detail.estPosition}: {money(estPosVal)} (
                          {formatPct(estPosPct, 1)})
                        </span>
                        {estRiskDollar != null && (
                          <span>
                            {t.detail.estRisk}: {money(estRiskDollar)} (
                            {formatPct((estRiskDollar / accountEquity) * 100, 2)})
                          </span>
                        )}
                      </div>
                    )}

                    {exceedsCap && (
                      <div className="text-[11px] font-medium text-amber-400">
                        {t.detail.capWarning} ({formatPct(estPosPct, 1)} &gt;{" "}
                        {maxPosCapPct}%)
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                  Entry Strategy
                </label>
                <StrategySelector
                  value={entryStrategy}
                  onChange={setEntryStrategy}
                  compact
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                  {t.detail.theme}
                </label>
                <ThemeSelector value={theme} onChange={setTheme} compact />
              </div>

              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                  Entry Thesis
                </label>
                <textarea
                  rows={2}
                  value={entryThesis}
                  onChange={(e) => setEntryThesis(e.target.value)}
                  placeholder="Setup catalyst, volume, base tightness..."
                  className="w-full px-3 py-1.5 text-sm rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-xs rounded-md surface-elevated hover:opacity-80"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Trade</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
