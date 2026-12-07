"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, ArrowRight } from "lucide-react";
import type { EnrichedTradeDto } from "@/types/journal";
import type { ActiveTab } from "./top-nav";
import { formatR } from "@/lib/format";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  trades: EnrichedTradeDto[];
  onSelectTrade: (trade: EnrichedTradeDto) => void;
  onSelectTab: (tab: ActiveTab) => void;
  onRunDemoSync: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  trades,
  onSelectTrade,
  onSelectTab,
  onRunDemoSync,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const tradeItems: PaletteItem[] = trades
      .filter(
        (tr) =>
          !q ||
          tr.ticker.toLowerCase().includes(q) ||
          tr.entryStrategy.toLowerCase().includes(q) ||
          tr.broker.toLowerCase().includes(q)
      )
      .slice(0, 8)
      .map((tr) => ({
        id: `trade-${tr.id}`,
        label: `${tr.ticker} (${tr.direction} · ${tr.status})`,
        hint: `${tr.entryStrategy} · ${formatR(tr.metrics.rr)}`,
        action: () => {
          onSelectTrade(tr);
          onClose();
        },
      }));

    const navItems: PaletteItem[] = [
      {
        id: "nav-positions",
        label: "Go to Positions",
        hint: "Tab",
        action: () => {
          onSelectTab("positions");
          onClose();
        },
      },
      {
        id: "nav-journal",
        label: "Go to Journal",
        hint: "Tab",
        action: () => {
          onSelectTab("journal");
          onClose();
        },
      },
      {
        id: "nav-analytics",
        label: "Go to Analytics",
        hint: "Tab",
        action: () => {
          onSelectTab("analytics");
          onClose();
        },
      },
      {
        id: "nav-connections",
        label: "Go to Connections & Settings",
        hint: "Tab",
        action: () => {
          onSelectTab("connections");
          onClose();
        },
      },
      {
        id: "act-demo-sync",
        label: "Run Demo Broker Sync",
        hint: "Action",
        action: () => {
          onRunDemoSync();
          onClose();
        },
      },
    ].filter((item) => !q || item.label.toLowerCase().includes(q));

    return [...tradeItems, ...navItems];
  }, [query, trades, onSelectTrade, onSelectTab, onRunDemoSync, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length === 0 ? 0 : (prev + 1) % items.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
        );
      } else if (e.key === "Enter" && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].action();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, selectedIndex, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-[14vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg surface-panel rounded-lg overflow-hidden shadow-2xl"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b hairline-border">
              <Search className="w-4 h-4 text-[var(--ink-secondary)]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Jump to ticker, strategy, tab, or action..."
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <span className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
                ESC
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto py-1.5">
              {items.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-[var(--ink-secondary)]">
                  No matching tickers or commands.
                </p>
              ) : (
                items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.action}
                    className={`w-full px-4 py-2.5 flex items-center justify-between text-left text-sm transition ${
                      idx === selectedIndex
                        ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <span className="font-medium">{item.label}</span>
                    <span className="flex items-center gap-2 text-xs font-mono-num text-[var(--ink-secondary)]">
                      <span>{item.hint}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
