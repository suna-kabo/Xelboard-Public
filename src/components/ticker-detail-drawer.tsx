"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { EnrichedTradeDto } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import { StrategySelector } from "./strategy-selector";
import { ThemeSelector } from "./theme-selector";
import {
  formatDateShort,
  formatPct,
  formatPrice,
  formatTradeR,
  getPnlColorClass,
} from "@/lib/format";

const GRADE_OPTIONS = ["A+", "A", "B", "C", "F"] as const;
const R_TARGET_MULTIPLES = [-1, 0, 1, 2, 3, 5] as const;

type ModalTab = "overview" | "fills";

interface TickerDetailDrawerProps {
  trade: EnrichedTradeDto | null;
  onClose: () => void;
  onUpdated: (trade: EnrichedTradeDto) => void;
  onDeleted: (tradeId: string) => void;
  onPrevTrade?: () => void;
  onNextTrade?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

export function TickerDetailDrawer({
  trade,
  onClose,
  onUpdated,
  onDeleted,
  onPrevTrade,
  onNextTrade,
  hasPrev = false,
  hasNext = false,
}: TickerDetailDrawerProps) {
  const { t, money } = useAppPrefs();
  const [modalTab, setModalTab] = useState<ModalTab>("overview");
  const [stopLossPrice, setStopLossPrice] = useState("");
  const [initialStopLossPrice, setInitialStopLossPrice] = useState("");
  const [entryAccountEquity, setEntryAccountEquity] = useState("");
  const [entryStrategy, setEntryStrategy] = useState("");
  const [theme, setTheme] = useState<string | null>(null);
  const [executionGrade, setExecutionGrade] = useState<string>("");
  const [entryThesis, setEntryThesis] = useState("");
  const [disciplineNotes, setDisciplineNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  const [fillSide, setFillSide] = useState<"BUY" | "SELL">("SELL");
  const [fillQty, setFillQty] = useState("");
  const [fillPrice, setFillPrice] = useState("");
  const [addingFill, setAddingFill] = useState(false);

  const hydratedIdRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (!trade) {
      hydratedIdRef.current = null;
      isDirtyRef.current = false;
      setSaveState("idle");
      return;
    }
    const switchedTrade = hydratedIdRef.current !== trade.id;
    if (switchedTrade) {
      hydratedIdRef.current = trade.id;
      isDirtyRef.current = false;
      setSaveState("idle");
      setModalTab("overview");
      setFillSide(trade.direction === "LONG" ? "SELL" : "BUY");
      setFillQty("");
      setFillPrice(trade.currentPrice != null ? String(trade.currentPrice) : "");
      setFillOpen(false);
    }
    if (switchedTrade || !isDirtyRef.current) {
      setStopLossPrice(trade.stopLossPrice != null ? String(trade.stopLossPrice) : "");
      setInitialStopLossPrice(
        trade.initialStopLossPrice != null ? String(trade.initialStopLossPrice) : ""
      );
      setEntryAccountEquity(
        trade.entryAccountEquity != null ? String(trade.entryAccountEquity) : ""
      );
      setEntryStrategy(trade.entryStrategy ?? "");
      setTheme(trade.theme ?? null);
      setExecutionGrade(trade.executionGrade ?? "");
      setEntryThesis(trade.entryThesis ?? "");
      setDisciplineNotes(trade.disciplineNotes ?? "");
    }
  }, [trade]);

  const persistTrade = useCallback(
    async (silent: boolean) => {
      if (!trade) return;
      const parsedStop = stopLossPrice.trim() ? Number(stopLossPrice) : null;
      const parsedInitialStop = initialStopLossPrice.trim()
        ? Number(initialStopLossPrice)
        : null;
      const parsedEquity = entryAccountEquity.trim()
        ? Number(entryAccountEquity)
        : null;

      if (
        (parsedStop != null && (!Number.isFinite(parsedStop) || parsedStop <= 0)) ||
        (parsedInitialStop != null &&
          (!Number.isFinite(parsedInitialStop) || parsedInitialStop <= 0)) ||
        (parsedEquity != null && (!Number.isFinite(parsedEquity) || parsedEquity <= 0))
      ) {
        if (!silent) {
          toast.error("Prices and portfolio equity must be positive numbers.");
        }
        return;
      }

      setSaving(true);
      setSaveState("saving");
      try {
        const res = await fetch(`/api/trades/${encodeURIComponent(trade.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stopLossPrice: parsedStop,
            initialStopLossPrice: parsedInitialStop,
            entryAccountEquity: parsedEquity,
            entryStrategy: entryStrategy.trim() || "Unspecified",
            theme: theme?.trim() || null,
            executionGrade: executionGrade || null,
            entryThesis,
            disciplineNotes,
          }),
        });
        if (!res.ok) throw new Error("Save failed");
        const data = (await res.json()) as { trade: EnrichedTradeDto };
        isDirtyRef.current = false;
        setSaveState("saved");
        onUpdated(data.trade);
        if (!silent) {
          toast.success(`${trade.ticker} saved`);
        }
      } catch {
        setSaveState("idle");
        if (!silent) {
          toast.error("Failed to save changes.");
        }
      } finally {
        setSaving(false);
      }
    },
    [
      trade,
      stopLossPrice,
      initialStopLossPrice,
      entryAccountEquity,
      entryStrategy,
      theme,
      executionGrade,
      entryThesis,
      disciplineNotes,
      onUpdated,
    ]
  );

  useEffect(() => {
    if (!trade || !isDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      void persistTrade(true);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [
    trade,
    stopLossPrice,
    initialStopLossPrice,
    entryAccountEquity,
    entryStrategy,
    theme,
    executionGrade,
    entryThesis,
    disciplineNotes,
    persistTrade,
  ]);

  useEffect(() => {
    if (!trade) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistTrade(false);
        return;
      }
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" && hasPrev && onPrevTrade) {
        e.preventDefault();
        onPrevTrade();
      } else if (e.key === "ArrowRight" && hasNext && onNextTrade) {
        e.preventDefault();
        onNextTrade();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trade, onClose, hasPrev, hasNext, onPrevTrade, onNextTrade, persistTrade]);

  const markDirty = () => {
    isDirtyRef.current = true;
    setSaveState("idle");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistTrade(false);
  };

  const handleRefreshTelemetry = async () => {
    if (!trade) return;
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/trades/${encodeURIComponent(trade.id)}/refresh`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        ok: boolean;
        trade: EnrichedTradeDto;
      };
      onUpdated(data.trade);
      if (data.ok) {
        toast.success(`${trade.ticker} telemetry refreshed`);
      } else {
        toast.warning("Market quote unavailable right now — showing —");
      }
    } catch {
      toast.error("Telemetry refresh failed.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async () => {
    if (!trade) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/trades/${encodeURIComponent(trade.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      toast.success(`${trade.ticker} deleted`);
      onDeleted(trade.id);
      onClose();
    } catch {
      toast.error("Failed to delete trade.");
    } finally {
      setDeleting(false);
    }
  };

  const rTargets = (() => {
    if (!trade) return [];
    const anchor = trade.initialStopLossPrice ?? trade.stopLossPrice;
    if (anchor == null) return [];
    const isLong = trade.direction === "LONG";
    const riskPerShare = isLong
      ? trade.entryPrice - anchor
      : anchor - trade.entryPrice;
    if (!Number.isFinite(riskPerShare) || riskPerShare <= 0) return [];
    return R_TARGET_MULTIPLES.map((mult) => {
      const price = isLong
        ? trade.entryPrice + mult * riskPerShare
        : trade.entryPrice - mult * riskPerShare;
      const reached =
        trade.status === "OPEN" &&
        trade.currentPrice != null &&
        (isLong ? trade.currentPrice >= price : trade.currentPrice <= price);
      return { mult, price, reached };
    });
  })();

  const displayShares = trade
    ? trade.status === "OPEN"
      ? trade.openShares
      : trade.totalEntryShares
    : 0;

  return (
    <AnimatePresence>
      {trade && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-[95vw] max-w-[1240px] h-[92vh] bg-[var(--bg-surface)] border hairline-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-[var(--bg-surface)] border-b hairline-border px-6 py-4 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <div
                  className="inline-flex items-center rounded-lg border hairline-border overflow-hidden"
                  title="← / →"
                >
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={onPrevTrade}
                    title={`${t.detail.prevTrade} (←)`}
                    aria-label={t.detail.prevTrade}
                    className="p-2 hover:bg-[var(--bg-elevated)] disabled:opacity-30 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs sm:text-sm font-semibold font-mono-num px-3 py-1 bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
                    #{trade.tradeNumber}
                  </span>
                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={onNextTrade}
                    title={`${t.detail.nextTrade} (→)`}
                    aria-label={t.detail.nextTrade}
                    className="p-2 hover:bg-[var(--bg-elevated)] disabled:opacity-30 transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <h2 className="text-2xl font-bold font-mono-num">
                  {trade.ticker}
                </h2>
                <DirectionBadge direction={trade.direction} />
                <ExitStatusBadge status={trade.metrics.exitStatus} />
                <span className="text-xs px-2.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border hairline-border">
                  {trade.broker}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {saveState === "saving" && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t.detail.autoSaving}
                  </span>
                )}
                {saveState === "saved" && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[var(--signal-bull)]">
                    <Check className="w-3.5 h-3.5" />
                    {t.detail.saved}
                  </span>
                )}

                <a
                  href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(
                    trade.ticker
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm rounded-md surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
                >
                  <span className="hidden sm:inline">{t.detail.openChart}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={handleRefreshTelemetry}
                  disabled={refreshing}
                  title={t.actions.refreshTelemetry}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm rounded-md surface-elevated hover:opacity-80 active:scale-[0.98] transition disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">{t.actions.refresh}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.actions.close}
                  className="p-2 rounded-md hover:bg-[var(--bg-elevated)] active:scale-[0.98] transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Segmented Modal Tabs */}
            <div className="px-6 py-2.5 border-b hairline-border bg-[var(--bg-elevated)]/40 shrink-0">
              <div className="inline-flex items-center p-1 rounded-lg surface-elevated">
                {(
                  [
                    { id: "overview", label: t.detail.tabOverview },
                    {
                      id: "fills",
                      label: `${t.detail.tabFills} (${trade.fills.length})`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = modalTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setModalTab(tab.id)}
                      className={`relative px-4 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors ${
                        active
                          ? "text-[var(--ink-primary)]"
                          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="modal-tab-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-md surface-panel shadow-xs"
                          style={{ zIndex: 0 }}
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 flex flex-col">
              {modalTab === "overview" && (
                <form
                  id="trade-detail-form"
                  onSubmit={handleSave}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1"
                >
                  {/* Left Workbench: KPIs, R-Targets, Telemetry, Stops, Strategy/Grade */}
                  <div className="lg:col-span-7 space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-xl overflow-hidden border hairline-border bg-[var(--border-hairline)]">
                      <div className="bg-[var(--bg-surface)] p-3.5 sm:p-4">
                        <div className="text-xs text-[var(--ink-secondary)]">RR</div>
                        <div
                          className={`mt-1 text-lg sm:text-xl font-semibold font-mono-num whitespace-nowrap ${
                            (trade.metrics.rr ?? 0) > 0
                              ? "text-[var(--signal-bull)]"
                              : (trade.metrics.rr ?? 0) < 0
                              ? "text-[var(--signal-bear)]"
                              : ""
                          }`}
                        >
                          {formatTradeR(trade)}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-surface)] p-3.5 sm:p-4">
                        <div className="text-xs text-[var(--ink-secondary)]">P&L</div>
                        <div
                          className={`mt-1 text-lg sm:text-xl font-semibold font-mono-num whitespace-nowrap ${getPnlColorClass(
                            trade.metrics.pnlDollar
                          )}`}
                        >
                          {money(trade.metrics.pnlDollar, true)}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-surface)] p-3.5 sm:p-4">
                        <div className="text-xs text-[var(--ink-secondary)]">
                          {t.detail.stopAdr}
                        </div>
                        <div className="mt-1 text-lg sm:text-xl font-semibold font-mono-num whitespace-nowrap">
                          {formatPct(trade.metrics.stopLossAdrPct, 0)}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-surface)] p-3.5 sm:p-4">
                        <div className="text-xs text-[var(--ink-secondary)]">
                          {t.detail.holdDays}
                        </div>
                        <div className="mt-1 text-lg sm:text-xl font-semibold font-mono-num whitespace-nowrap">
                          {trade.metrics.holdDays}
                          {t.columns.daysUnit}
                        </div>
                      </div>
                    </div>

                    {rTargets.length > 0 && (
                      <section className="space-y-2.5">
                        <h3 className="text-xs font-medium text-[var(--ink-secondary)]">
                          {t.detail.rTargets}
                        </h3>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 font-mono-num">
                          {rTargets.map((item) => (
                            <div
                              key={item.mult}
                              className={`rounded-lg px-2.5 py-2.5 border text-center ${
                                item.mult < 0
                                  ? "border-[var(--signal-bear)]/30 bg-[var(--signal-bear)]/5"
                                  : item.reached && item.mult > 0
                                  ? "border-[var(--signal-bull)]/40 bg-[var(--signal-bull)]/10"
                                  : "hairline-border bg-[var(--bg-elevated)]/60"
                              }`}
                            >
                              <div className="text-[11px] text-[var(--ink-secondary)]">
                                {item.mult > 0 ? `+${item.mult}R` : `${item.mult}R`}
                              </div>
                              <div className="text-xs sm:text-sm font-semibold mt-0.5">
                                {formatPrice(item.price)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    <section className="space-y-2.5">
                      <h3 className="text-xs font-medium text-[var(--ink-secondary)]">
                        {t.detail.telemetry}
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 surface-elevated rounded-xl p-4 sm:p-5 text-xs sm:text-sm font-mono-num">
                        <div>
                          <span className="text-xs text-[var(--ink-secondary)] block mb-1">
                            {t.detail.entryExit}
                          </span>
                          <span>
                            {formatPrice(trade.entryPrice)} / {formatPrice(trade.exitPrice)}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-secondary)] block mb-1">
                            {t.detail.current}
                          </span>
                          <span>{formatPrice(trade.currentPrice)}</span>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-secondary)] block mb-1">
                            {t.detail.posSize}
                          </span>
                          <span>
                            {formatPct(trade.metrics.positionSizePct, 1)} ·{" "}
                            {money(trade.metrics.positionValue)} ({displayShares}{" "}
                            {t.columns.sharesUnit})
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-secondary)] block mb-1">
                            {t.detail.riskPct} / {t.detail.openHeat}
                          </span>
                          <span>
                            {formatPct(trade.metrics.riskPct, 2)} /{" "}
                            {formatPct(trade.metrics.openRiskPct, 2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-secondary)] block mb-1">
                            {t.detail.entryAdr} / {t.detail.currentAdr}
                          </span>
                          <span>
                            {formatPct(trade.entryAdrPct, 1)} /{" "}
                            {formatPct(trade.currentAdrPct, 1)}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-secondary)] block mb-1">
                            {t.detail.stopLossPct}
                          </span>
                          <span>{formatPct(trade.metrics.initialStopPct, 2)}</span>
                        </div>
                      </div>
                    </section>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.stopLoss}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={stopLossPrice}
                          onChange={(e) => {
                            markDirty();
                            setStopLossPrice(e.target.value);
                          }}
                          placeholder="—"
                          className="w-full px-3.5 py-2.5 text-sm sm:text-base font-mono-num rounded-lg bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.initialStop}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={initialStopLossPrice}
                          onChange={(e) => {
                            markDirty();
                            setInitialStopLossPrice(e.target.value);
                          }}
                          placeholder="—"
                          className="w-full px-3.5 py-2.5 text-sm sm:text-base font-mono-num rounded-lg bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.entryEquity}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={entryAccountEquity}
                          onChange={(e) => {
                            markDirty();
                            setEntryAccountEquity(e.target.value);
                          }}
                          placeholder="—"
                          className="w-full px-3.5 py-2.5 text-sm sm:text-base font-mono-num rounded-lg bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.strategy}
                        </label>
                        <StrategySelector
                          value={entryStrategy}
                          onChange={(next) => {
                            markDirty();
                            setEntryStrategy(next);
                          }}
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.theme}
                        </label>
                        <ThemeSelector
                          value={theme}
                          onChange={(next) => {
                            markDirty();
                            setTheme(next);
                          }}
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.grade}
                        </label>
                        <div className="flex items-center gap-2 flex-wrap">
                          {GRADE_OPTIONS.map((grade) => {
                            const active = executionGrade === grade;
                            return (
                              <button
                                key={grade}
                                type="button"
                                onClick={() => {
                                  markDirty();
                                  setExecutionGrade(active ? "" : grade);
                                }}
                                className={`px-3.5 py-1.5 text-xs sm:text-sm font-mono-num rounded-full border transition active:scale-[0.97] ${
                                  active
                                    ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)] border-[var(--ink-primary)]"
                                    : "surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                                }`}
                              >
                                {grade}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Workbench: Thesis & Notes */}
                  <div className="lg:col-span-5 flex flex-col gap-5">
                    <div className="flex-1 flex flex-col">
                      <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                        {t.detail.thesis}
                      </label>
                      <textarea
                        rows={5}
                        value={entryThesis}
                        onChange={(e) => {
                          markDirty();
                          setEntryThesis(e.target.value);
                        }}
                        className="w-full flex-1 px-4 py-3 text-sm sm:text-base leading-relaxed rounded-xl bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)] resize-y"
                      />
                    </div>

                    <div className="flex-1 flex flex-col">
                      <label className="block text-xs text-[var(--ink-secondary)] mb-1.5">
                        {t.detail.notes}
                      </label>
                      <textarea
                        rows={5}
                        value={disciplineNotes}
                        onChange={(e) => {
                          markDirty();
                          setDisciplineNotes(e.target.value);
                        }}
                        className="w-full flex-1 px-4 py-3 text-sm sm:text-base leading-relaxed rounded-xl bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)] resize-y"
                      />
                    </div>
                  </div>
                </form>
              )}

              {modalTab === "fills" && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-[var(--ink-secondary)]">
                      {t.detail.fillLedger} ({trade.fills.length})
                    </h3>
                    {trade.status === "OPEN" && (
                      <button
                        type="button"
                        onClick={() => setFillOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md surface-elevated hover:opacity-80 active:scale-[0.98] transition"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{t.detail.recordFill}</span>
                      </button>
                    )}
                  </div>

                  {fillOpen && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const qty = Number(fillQty);
                        const px = Number(fillPrice);
                        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(px) || px <= 0) {
                          toast.error("Enter valid positive quantity and price.");
                          return;
                        }
                        setAddingFill(true);
                        try {
                          const res = await fetch(
                            `/api/trades/${encodeURIComponent(trade.id)}/fills`,
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                side: fillSide,
                                quantity: qty,
                                price: px,
                              }),
                            }
                          );
                          const json = (await res.json()) as {
                            trade?: EnrichedTradeDto;
                            error?: string;
                          };
                          if (!res.ok || !json.trade) {
                            toast.error(json.error ?? "Failed to record fill.");
                            return;
                          }
                          onUpdated(json.trade);
                          toast.success(`${fillSide} ${qty} ${trade.ticker} @ ${formatPrice(px)}`);
                          setFillOpen(false);
                          setFillQty("");
                        } catch {
                          toast.error("Failed to record fill.");
                        } finally {
                          setAddingFill(false);
                        }
                      }}
                      className="surface-elevated rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end"
                    >
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                          {t.detail.side}
                        </label>
                        <select
                          value={fillSide}
                          onChange={(e) => setFillSide(e.target.value as "BUY" | "SELL")}
                          className="w-full px-3 py-2 text-sm font-mono-num rounded bg-[var(--bg-canvas)] border hairline-border"
                        >
                          <option value="SELL">SELL</option>
                          <option value="BUY">BUY</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                          {t.detail.qty}
                        </label>
                        <input
                          type="number"
                          step="1"
                          required
                          value={fillQty}
                          onChange={(e) => setFillQty(e.target.value)}
                          placeholder="50"
                          className="w-full px-3 py-2 text-sm font-mono-num rounded bg-[var(--bg-canvas)] border hairline-border"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                          {t.detail.price}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={fillPrice}
                          onChange={(e) => setFillPrice(e.target.value)}
                          placeholder="135.00"
                          className="w-full px-3 py-2 text-sm font-mono-num rounded bg-[var(--bg-canvas)] border hairline-border"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={addingFill}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
                      >
                        {addingFill && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{t.detail.addFillBtn}</span>
                      </button>
                    </form>
                  )}

                  <div className="surface-elevated rounded-lg overflow-hidden">
                    <table className="w-full text-left text-sm font-mono-num">
                      <thead>
                        <tr className="border-b hairline-border text-[var(--ink-secondary)]">
                          <th className="py-3 px-4 font-medium">{t.detail.date}</th>
                          <th className="py-3 px-4 font-medium">{t.detail.side}</th>
                          <th className="py-3 px-4 font-medium">{t.detail.shares}</th>
                          <th className="py-3 px-4 font-medium text-right">
                            {t.detail.price}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="row-divide">
                        {trade.fills.map((f) => (
                          <tr key={f.id}>
                            <td className="py-3 px-4">
                              {formatDateShort(f.executedAt)}
                            </td>
                            <td
                              className={`py-3 px-4 font-semibold ${
                                f.side === "BUY"
                                  ? "text-[var(--signal-bull)]"
                                  : "text-[var(--signal-bear)]"
                              }`}
                            >
                              {f.side}
                            </td>
                            <td className="py-3 px-4">{f.quantity}</td>
                            <td className="py-3 px-4 text-right">
                              {formatPrice(f.price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>

            {modalTab === "overview" && (
              <div className="px-6 py-3.5 border-t hairline-border bg-[var(--bg-surface)] flex items-center justify-between gap-4 shrink-0">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm rounded-md border border-[var(--signal-bear)]/40 text-[var(--signal-bear)] hover:bg-[var(--signal-bear)]/10 active:scale-[0.98] transition"
                >
                  {deleting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>{t.actions.deleteTrade}</span>
                </button>

                <div className="hidden md:flex items-center gap-3 text-xs text-[var(--ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <kbd className="font-mono-num px-1.5 py-0.5 rounded surface-elevated border hairline-border text-[11px]">
                      ←
                    </kbd>
                    <kbd className="font-mono-num px-1.5 py-0.5 rounded surface-elevated border hairline-border text-[11px]">
                      →
                    </kbd>
                    <span>{t.actions.shortcutReview}</span>
                  </span>
                  <span className="opacity-40">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <kbd className="font-mono-num px-1.5 py-0.5 rounded surface-elevated border hairline-border text-[11px]">
                      Esc
                    </kbd>
                    <span>{t.actions.shortcutClose}</span>
                  </span>
                </div>

                <button
                  type="submit"
                  form="trade-detail-form"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{saving ? t.actions.saving : t.actions.saveChanges}</span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
