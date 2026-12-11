"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type {
  EnrichedTradeDto,
  PortfolioSummary,
  SettingsRow,
  TradesApiResponse,
} from "@/types/journal";
import { TopNav, type ActiveTab } from "./top-nav";
import { useAppPrefs } from "./providers";
import { CommandPalette } from "./command-palette";
import { PositionsView } from "./positions-view";
import { JournalView } from "./journal-view";
import { AnalyticsView } from "./analytics-view";
import { TickerDetailDrawer } from "./ticker-detail-drawer";
import { ManualTradeModal } from "./manual-trade-modal";

export function JournalShell() {
  const router = useRouter();
  const { locale } = useAppPrefs();
  const [activeTab, setActiveTab] = useState<ActiveTab>("positions");
  const [data, setData] = useState<TradesApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newTradeOpen, setNewTradeOpen] = useState(false);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const journalScrollRef = useRef<number>(0);

  const restoreJournalScroll = useCallback(() => {
    const targetY = journalScrollRef.current;
    if (targetY <= 0) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
      });
    });
  }, []);

  const handleSelectTab = useCallback(
    (tab: ActiveTab) => {
      if (activeTab === "journal") {
        journalScrollRef.current = window.scrollY;
      }
      setActiveTab(tab);
      if (tab === "journal") {
        restoreJournalScroll();
      }
    },
    [activeTab, restoreJournalScroll]
  );

  const handleSelectTrade = useCallback(
    (tr: EnrichedTradeDto) => {
      if (activeTab === "journal") {
        journalScrollRef.current = window.scrollY;
      }
      setSelectedTradeId(tr.id);
    },
    [activeTab]
  );

  const handleCloseDrawer = useCallback(() => {
    setSelectedTradeId(null);
    if (activeTab === "journal") {
      restoreJournalScroll();
    }
  }, [activeTab, restoreJournalScroll]);

  const loadWorkspace = useCallback(async () => {
    try {
      const tradesRes = await fetch("/api/trades", { cache: "no-store" });
      if (tradesRes.status === 401) {
        router.replace("/login");
        return;
      }
      if (!tradesRes.ok) throw new Error("Failed to load trades");
      const tradesJson = (await tradesRes.json()) as TradesApiResponse;
      setData(tradesJson);
      setLastSyncedAt(new Date());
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

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      let bridgeAvailable = false;
      let bridgeWarned = false;
      let opendOffline = false;
      try {
        const health = await fetch("http://127.0.0.1:4789/health", {
          signal: AbortSignal.timeout(3000),
        });
        bridgeAvailable = health.ok;
      } catch {
        bridgeAvailable = false;
      }

      if (bridgeAvailable) {
        try {
          const bridgeRes = await fetch("http://127.0.0.1:4789/sync", {
            method: "POST",
            signal: AbortSignal.timeout(50_000),
          });
          const bridgeJson = (await bridgeRes.json()) as {
            ok?: boolean;
            synced?: boolean;
            code?: string;
            message?: string;
          };
          if (bridgeJson.synced) {
            await loadWorkspace();
            toast.success(bridgeJson.message ?? "Futu synced");
            return;
          }
          if (
            bridgeJson.code === "OPEND_OFFLINE" ||
            /OpenD not reachable|Futu OpenD is not open/i.test(
              bridgeJson.message ?? ""
            )
          ) {
            opendOffline = true;
          } else if (bridgeJson.message) {
            bridgeWarned = true;
            toast.warning(bridgeJson.message);
          }
        } catch {
          // Fall through to quote refresh if bridge call fails
        }
      }

      const res = await fetch(
        bridgeAvailable
          ? "/api/trades/refresh-all?mode=quotes"
          : "/api/trades/refresh-all",
        { method: "POST" }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        opendOffline?: boolean;
        message?: string;
        error?: string;
      };
      await loadWorkspace();
      if (res.ok && json.ok) {
        if (opendOffline || json.opendOffline) {
          toast.info(
            locale === "zh"
              ? "市場報價已更新 · 請先打開並登入 Futu OpenD，再按 Refresh 同步富途交易"
              : "Market quotes refreshed · Open & sign in to Futu OpenD to sync Futu trades"
          );
        } else if (!bridgeWarned) {
          const isCloudHost =
            window.location.hostname !== "localhost" &&
            window.location.hostname !== "127.0.0.1";
          if (!bridgeAvailable && isCloudHost) {
            toast.info(
              locale === "zh"
                ? "報價已更新 · 本機富途同步未啟動（喺電腦執行一次 Setup-Auto-Sync.bat）"
                : "Quotes refreshed · Local Futu sync offline (run Setup-Auto-Sync.bat once on PC)"
            );
          } else {
            toast.success(json.message ?? "Quotes & positions refreshed");
          }
        }
      } else {
        toast.error(json.error ?? "Refresh failed.");
      }
    } catch {
      toast.error("Refresh failed.");
    } finally {
      setRefreshingAll(false);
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

  const chronologicalTrades = [...(data?.trades ?? [])].sort(
    (a, b) => a.tradeNumber - b.tradeNumber
  );
  const selectedIndex = selectedTrade
    ? chronologicalTrades.findIndex((tr) => tr.id === selectedTrade.id)
    : -1;
  const hasPrevTrade = selectedIndex > 0;
  const hasNextTrade =
    selectedIndex >= 0 && selectedIndex < chronologicalTrades.length - 1;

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

  // Lightweight 1-minute auto-refresh for open positions when browser tab is visible
  useEffect(() => {
    if (summary.openCount === 0) return;
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== "visible" || refreshingAll) return;
      try {
        const res = await fetch("/api/trades/refresh-all?mode=quotes", {
          method: "POST",
        });
        if (res.ok) {
          await loadWorkspace();
        }
      } catch {
        // Silent background refresh; ignore transient network errors
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [summary.openCount, refreshingAll, loadWorkspace]);
  const settings: SettingsRow = data?.settings ?? {
    id: 1,
    accountEquity: 100000,
    defaultRiskPct: 1,
    trailEma: "9",
    firstTrimR: 3,
    updatedAt: new Date(),
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenNewTrade={() => setNewTradeOpen(true)}
        onRefreshAll={handleRefreshAll}
        refreshingAll={refreshingAll}
        lastSyncedAt={lastSyncedAt}
        onSignOut={handleSignOut}
        openCount={summary.openCount}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-6">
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
                  onSelectTrade={handleSelectTrade}
                  onOpenNewTrade={() => setNewTradeOpen(true)}
                  onGoJournal={() => handleSelectTab("journal")}
                  onRefreshTrade={handleRefreshTrade}
                  refreshingId={refreshingId}
                />
              )}
              {activeTab === "journal" && (
                <JournalView
                  trades={trades}
                  onSelectTrade={handleSelectTrade}
                  onOpenNewTrade={() => setNewTradeOpen(true)}
                />
              )}
              {activeTab === "analytics" && (
                <AnalyticsView trades={trades} summary={summary} />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        trades={trades}
        onSelectTrade={handleSelectTrade}
        onSelectTab={handleSelectTab}
        onRefreshAll={handleRefreshAll}
      />

      <ManualTradeModal
        open={newTradeOpen}
        onClose={() => setNewTradeOpen(false)}
        onCreated={() => loadWorkspace()}
        accountEquity={settings.accountEquity}
      />

      <TickerDetailDrawer
        trade={selectedTrade}
        onClose={handleCloseDrawer}
        onUpdated={() => loadWorkspace()}
        onDeleted={() => loadWorkspace()}
        hasPrev={hasPrevTrade}
        hasNext={hasNextTrade}
        onPrevTrade={
          hasPrevTrade
            ? () => setSelectedTradeId(chronologicalTrades[selectedIndex - 1].id)
            : undefined
        }
        onNextTrade={
          hasNextTrade
            ? () => setSelectedTradeId(chronologicalTrades[selectedIndex + 1].id)
            : undefined
        }
      />
    </div>
  );
}
