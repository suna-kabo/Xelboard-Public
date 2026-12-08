"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type {
  EnrichedTradeDto,
  PortfolioSummary,
  SettingsRow,
  SyncLogRow,
  TradesApiResponse,
} from "@/types/journal";
import { TopNav, type ActiveTab } from "./top-nav";
import { CommandPalette } from "./command-palette";
import { PositionsView } from "./positions-view";
import { JournalView } from "./journal-view";
import { AnalyticsView } from "./analytics-view";
import { ConnectionsView } from "./connections-view";
import { TickerDetailDrawer } from "./ticker-detail-drawer";
import { ManualTradeModal } from "./manual-trade-modal";

export function JournalShell() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("positions");
  const [data, setData] = useState<TradesApiResponse | null>(null);
  const [logs, setLogs] = useState<SyncLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newTradeOpen, setNewTradeOpen] = useState(false);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [syncingDemo, setSyncingDemo] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const [tradesRes, logsRes] = await Promise.all([
        fetch("/api/trades", { cache: "no-store" }),
        fetch("/api/sync/logs", { cache: "no-store" }),
      ]);
      if (tradesRes.status === 401) {
        router.replace("/login");
        return;
      }
      if (!tradesRes.ok) throw new Error("Failed to load trades");
      const tradesJson = (await tradesRes.json()) as TradesApiResponse;
      setData(tradesJson);
      if (logsRes.ok) {
        const logsJson = (await logsRes.json()) as { logs: SyncLogRow[] };
        setLogs(logsJson.logs);
      }
    } catch {
      toast.error("Failed to load journal data.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleRunDemoSync = async () => {
    setSyncingDemo(true);
    try {
      const res = await fetch("/api/sync/demo", { method: "POST" });
      const json = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok) throw new Error("Demo sync failed");
      await loadWorkspace();
      toast.success(json.message ?? "Demo sync completed");
    } catch {
      toast.error("Demo sync failed.");
    } finally {
      setSyncingDemo(false);
    }
  };

  const handleRefreshTrade = async (tradeId: string) => {
    setRefreshingId(tradeId);
    try {
      const res = await fetch(`/api/trades/${encodeURIComponent(tradeId)}/refresh`, {
        method: "POST",
      });
      const json = (await res.json()) as { ok: boolean; trade: EnrichedTradeDto };
      await loadWorkspace();
      if (json.ok) {
        toast.success(`${json.trade.ticker} quote & ADR updated`);
      } else {
        toast.warning("Market quote unavailable — showing —");
      }
    } catch {
      toast.error("Refresh failed.");
    } finally {
      setRefreshingId(null);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const selectedTrade =
    data?.trades.find((tr) => tr.id === selectedTradeId) ?? null;

  const emptySummary: PortfolioSummary = {
    openCount: 0,
    closedCount: 0,
    totalOpenHeatPct: 0,
    financedCount: 0,
    totalUnrealizedPnl: 0,
    totalRealizedPnl: 0,
    winRate: null,
    expectancyR: null,
    avgWinR: null,
    avgLossR: null,
    profitFactor: null,
    rDistribution: [],
  };

  const summary = data?.summary ?? emptySummary;
  const trades = data?.trades ?? [];
  const settings: SettingsRow = data?.settings ?? {
    id: 1,
    accountEquity: 100000,
    defaultRiskPct: 1,
    trailEma: "10",
    firstTrimR: 3,
    updatedAt: new Date(),
  };

  const containerWidth =
    activeTab === "journal" ? "max-w-[1680px]" : "max-w-7xl";

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenNewTrade={() => setNewTradeOpen(true)}
        onSignOut={handleSignOut}
        openCount={summary.openCount}
      />

      <main className={`flex-1 ${containerWidth} w-full mx-auto px-4 sm:px-6 py-6 transition-[max-width] duration-200`}>
        {loading ? (
          <div className="py-24 flex items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--ink-secondary)]" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === "positions" && (
                <PositionsView
                  trades={trades}
                  summary={summary}
                  settings={settings}
                  onSelectTrade={(tr) => setSelectedTradeId(tr.id)}
                  onGoConnections={() => setActiveTab("connections")}
                  onRefreshTrade={handleRefreshTrade}
                  refreshingId={refreshingId}
                />
              )}
              {activeTab === "journal" && (
                <JournalView
                  trades={trades}
                  onSelectTrade={(tr) => setSelectedTradeId(tr.id)}
                  onOpenNewTrade={() => setNewTradeOpen(true)}
                />
              )}
              {activeTab === "analytics" && (
                <AnalyticsView trades={trades} summary={summary} />
              )}
              {activeTab === "connections" && (
                <ConnectionsView
                  settings={settings}
                  logs={logs}
                  onSettingsUpdated={() => loadWorkspace()}
                  onRunDemoSync={handleRunDemoSync}
                  syncingDemo={syncingDemo}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        trades={trades}
        onSelectTrade={(tr) => setSelectedTradeId(tr.id)}
        onSelectTab={setActiveTab}
        onRunDemoSync={handleRunDemoSync}
      />

      <ManualTradeModal
        open={newTradeOpen}
        onClose={() => setNewTradeOpen(false)}
        onCreated={() => loadWorkspace()}
      />

      <TickerDetailDrawer
        trade={selectedTrade}
        onClose={() => setSelectedTradeId(null)}
        onUpdated={() => loadWorkspace()}
        onDeleted={() => loadWorkspace()}
      />
    </div>
  );
}
