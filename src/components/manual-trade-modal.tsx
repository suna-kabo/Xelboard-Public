"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import type { EnrichedTradeDto } from "@/types/journal";

interface ManualTradeModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (trade: EnrichedTradeDto) => void;
}

export function ManualTradeModal({
  open,
  onClose,
  onCreated,
}: ManualTradeModalProps) {
  const [ticker, setTicker] = useState("");
  const [direction, setDirection] = useState<"LONG" | "SHORT">("LONG");
  const [entryPrice, setEntryPrice] = useState("");
  const [shares, setShares] = useState("");
  const [stopLossPrice, setStopLossPrice] = useState("");
  const [entryStrategy, setEntryStrategy] = useState("ORH Breakout");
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

              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                  Entry Strategy
                </label>
                <input
                  type="text"
                  value={entryStrategy}
                  onChange={(e) => setEntryStrategy(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                />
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
