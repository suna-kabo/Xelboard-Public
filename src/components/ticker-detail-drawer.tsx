"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { EnrichedTradeDto } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import { AiExitChat } from "./ai-exit-chat";
import {
  formatDateShort,
  formatPct,
  formatPrice,
  formatR,
} from "@/lib/format";

const GRADE_OPTIONS = ["A+", "A", "B", "C", "F"] as const;
const DISCIPLINE_TAGS = [
  "Followed Plan",
  "FOMO",
  "Early Exit",
  "Ignored Stop",
  "Chased",
  "Sized Right",
];

type ModalTab = "overview" | "chat" | "fills";

interface TickerDetailDrawerProps {
  trade: EnrichedTradeDto | null;
  onClose: () => void;
  onUpdated: (trade: EnrichedTradeDto) => void;
  onDeleted: (tradeId: string) => void;
}

export function TickerDetailDrawer({
  trade,
  onClose,
  onUpdated,
  onDeleted,
}: TickerDetailDrawerProps) {
  const { t, money } = useAppPrefs();
  const [modalTab, setModalTab] = useState<ModalTab>("overview");
  const [stopLossPrice, setStopLossPrice] = useState("");
  const [initialStopLossPrice, setInitialStopLossPrice] = useState("");
  const [entryStrategy, setEntryStrategy] = useState("");
  const [executionGrade, setExecutionGrade] = useState<string>("");
  const [disciplineTags, setDisciplineTags] = useState<string[]>([]);
  const [entryThesis, setEntryThesis] = useState("");
  const [disciplineNotes, setDisciplineNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  const [fillSide, setFillSide] = useState<"BUY" | "SELL">("SELL");
  const [fillQty, setFillQty] = useState("");
  const [fillPrice, setFillPrice] = useState("");
  const [addingFill, setAddingFill] = useState(false);

  useEffect(() => {
    if (!trade) return;
    setModalTab("overview");
    setStopLossPrice(trade.stopLossPrice != null ? String(trade.stopLossPrice) : "");
    setInitialStopLossPrice(
      trade.initialStopLossPrice != null ? String(trade.initialStopLossPrice) : ""
    );
    setEntryStrategy(trade.entryStrategy ?? "");
    setExecutionGrade(trade.executionGrade ?? "");
    setDisciplineTags(trade.disciplineTags ?? []);
    setEntryThesis(trade.entryThesis ?? "");
    setDisciplineNotes(trade.disciplineNotes ?? "");
    setFillSide(trade.direction === "LONG" ? "SELL" : "BUY");
    setFillQty("");
    setFillPrice(trade.currentPrice != null ? String(trade.currentPrice) : "");
    setFillOpen(false);
  }, [trade]);

  useEffect(() => {
    if (!trade) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trade, onClose]);

  const toggleTag = (tag: string) => {
    setDisciplineTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade) return;
    setSaving(true);
    try {
      const parsedStop = stopLossPrice.trim() ? Number(stopLossPrice) : null;
      const parsedInitialStop = initialStopLossPrice.trim()
        ? Number(initialStopLossPrice)
        : null;

      if (
        (parsedStop != null && (!Number.isFinite(parsedStop) || parsedStop <= 0)) ||
        (parsedInitialStop != null &&
          (!Number.isFinite(parsedInitialStop) || parsedInitialStop <= 0))
      ) {
        toast.error("Stop-loss price must be a positive number.");
        setSaving(false);
        return;
      }

      const res = await fetch(`/api/trades/${encodeURIComponent(trade.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stopLossPrice: parsedStop,
          initialStopLossPrice: parsedInitialStop,
          entryStrategy: entryStrategy.trim() || "Unspecified",
          executionGrade: executionGrade || null,
          disciplineTags,
          entryThesis,
          disciplineNotes,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      const data = (await res.json()) as { trade: EnrichedTradeDto };
      onUpdated(data.trade);
      toast.success(`${trade.ticker} saved`);
    } catch {
      toast.error("Failed to save changes.");
    } finally {
      setSaving(false);
    }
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
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-[95vw] max-w-6xl h-[90vh] bg-[var(--bg-surface)] border hairline-border rounded-xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-[var(--bg-surface)] border-b hairline-border px-6 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-2xl font-bold font-mono-num">
                  {trade.ticker}
                </h2>
                <DirectionBadge direction={trade.direction} />
                <ExitStatusBadge status={trade.metrics.exitStatus} />
                <span className="text-xs px-2.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border hairline-border">
                  {trade.broker}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRefreshTelemetry}
                  disabled={refreshing}
                  title={t.actions.refreshTelemetry}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-md surface-elevated hover:opacity-80 active:scale-[0.98] transition disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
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
                    { id: "chat", label: t.detail.tabAiChat },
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
                      className={`relative px-4 py-2 text-sm font-medium rounded-md transition-colors ${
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
            <div className="p-6 sm:p-7 overflow-y-auto flex-1 flex flex-col">
              {modalTab === "overview" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-lg overflow-hidden border hairline-border bg-[var(--border-hairline)]">
                    <div className="bg-[var(--bg-surface)] p-4">
                      <div className="text-xs text-[var(--ink-secondary)]">RR</div>
                      <div
                        className={`mt-1 text-xl sm:text-2xl font-semibold font-mono-num ${
                          (trade.metrics.rr ?? 0) > 0
                            ? "text-[var(--signal-bull)]"
                            : (trade.metrics.rr ?? 0) < 0
                            ? "text-[var(--signal-bear)]"
                            : ""
                        }`}
                      >
                        {formatR(trade.metrics.rr)}
                      </div>
                    </div>
                    <div className="bg-[var(--bg-surface)] p-4">
                      <div className="text-xs text-[var(--ink-secondary)]">P&L</div>
                      <div className="mt-1 text-xl sm:text-2xl font-semibold font-mono-num">
                        {money(trade.metrics.pnlDollar, true)}
                      </div>
                    </div>
                    <div className="bg-[var(--bg-surface)] p-4">
                      <div className="text-xs text-[var(--ink-secondary)]">
                        {t.detail.stopAdr}
                      </div>
                      <div className="mt-1 text-xl sm:text-2xl font-semibold font-mono-num">
                        {formatPct(trade.metrics.stopLossAdrPct, 0)}
                      </div>
                    </div>
                    <div className="bg-[var(--bg-surface)] p-4">
                      <div className="text-xs text-[var(--ink-secondary)]">
                        {t.detail.holdDays}
                      </div>
                      <div className="mt-1 text-xl sm:text-2xl font-semibold font-mono-num">
                        {trade.metrics.holdDays}
                        {t.columns.daysUnit}
                      </div>
                    </div>
                  </div>

                  <section className="space-y-2.5">
                    <h3 className="text-sm font-medium text-[var(--ink-secondary)]">
                      {t.detail.telemetry}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 surface-elevated rounded-lg p-4 sm:p-5 text-sm font-mono-num">
                      <div>
                        <span className="text-xs text-[var(--ink-secondary)] block mb-0.5">
                          {t.detail.entryExit}
                        </span>
                        <span>
                          {formatPrice(trade.entryPrice)} / {formatPrice(trade.exitPrice)}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-[var(--ink-secondary)] block mb-0.5">
                          {t.detail.current}
                        </span>
                        <span>{formatPrice(trade.currentPrice)}</span>
                      </div>
                      <div>
                        <span className="text-xs text-[var(--ink-secondary)] block mb-0.5">
                          {t.detail.posSize}
                        </span>
                        <span>
                          {formatPct(trade.metrics.positionSizePct, 1)} ·{" "}
                          {money(trade.metrics.positionValue)} ({trade.openShares}{" "}
                          {t.columns.sharesUnit})
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-[var(--ink-secondary)] block mb-0.5">
                          {t.detail.riskPct} / {t.detail.openHeat}
                        </span>
                        <span>
                          {formatPct(trade.metrics.riskPct, 2)} /{" "}
                          {formatPct(trade.metrics.openRiskPct, 2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-[var(--ink-secondary)] block mb-0.5">
                          {t.detail.entryAdr} / {t.detail.currentAdr}
                        </span>
                        <span>
                          {formatPct(trade.entryAdrPct, 1)} /{" "}
                          {formatPct(trade.currentAdrPct, 1)}
                        </span>
                      </div>
                    </div>
                  </section>

                  <form onSubmit={handleSave} className="space-y-4">
                    <h3 className="text-sm font-medium text-[var(--ink-secondary)]">
                      {t.detail.editableRisk}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.stopLoss}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={stopLossPrice}
                          onChange={(e) => setStopLossPrice(e.target.value)}
                          placeholder="—"
                          className="w-full px-3.5 py-2.5 text-base font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.initialStop}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={initialStopLossPrice}
                          onChange={(e) => setInitialStopLossPrice(e.target.value)}
                          placeholder="—"
                          className="w-full px-3.5 py-2.5 text-base font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.strategy}
                        </label>
                        <input
                          type="text"
                          value={entryStrategy}
                          onChange={(e) => setEntryStrategy(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-base rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                        {t.detail.grade}
                      </label>
                      <div className="flex items-center gap-2">
                        {GRADE_OPTIONS.map((grade) => {
                          const active = executionGrade === grade;
                          return (
                            <button
                              key={grade}
                              type="button"
                              onClick={() => setExecutionGrade(active ? "" : grade)}
                              className={`px-3.5 py-1.5 text-sm font-mono-num rounded-md border transition active:scale-[0.97] ${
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

                    <div>
                      <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                        {t.detail.tags}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {DISCIPLINE_TAGS.map((tag) => {
                          const active = disciplineTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleTag(tag)}
                              className={`px-3.5 py-1.5 text-sm rounded-md border transition active:scale-[0.97] ${
                                active
                                  ? "border-[var(--signal-bull)]/50 bg-[var(--signal-bull)]/15 text-[var(--signal-bull)]"
                                  : "surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.thesis}
                        </label>
                        <textarea
                          rows={3}
                          value={entryThesis}
                          onChange={(e) => setEntryThesis(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-base rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-[var(--ink-secondary)] mb-1.5">
                          {t.detail.notes}
                        </label>
                        <textarea
                          rows={3}
                          value={disciplineNotes}
                          onChange={(e) => setDisciplineNotes(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-base rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleDelete}
                        disabled={deleting}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm rounded-md border border-[var(--signal-bear)]/40 text-[var(--signal-bear)] hover:bg-[var(--signal-bear)]/10 active:scale-[0.98] transition"
                      >
                        {deleting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                        <span>{t.actions.deleteTrade}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
                      >
                        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{saving ? t.actions.saving : t.actions.saveChanges}</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {modalTab === "chat" && <AiExitChat tradeId={trade.id} />}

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
                      <tbody className="divide-y hairline-border">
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
