"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  Command,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  TrendingUp,
} from "lucide-react";
import { useAppPrefs } from "./providers";

export type ActiveTab = "positions" | "journal" | "analytics";

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenPalette: () => void;
  onOpenNewTrade: () => void;
  onRefreshAll: () => void;
  refreshingAll: boolean;
  lastSyncedAt: Date | null;
  onSignOut: () => void;
  openCount: number;
}

export function TopNav({
  activeTab,
  onSelectTab,
  onOpenPalette,
  onOpenNewTrade,
  onRefreshAll,
  refreshingAll,
  lastSyncedAt,
  onSignOut,
  openCount,
}: TopNavProps) {
  const { theme, toggleTheme, locale, toggleLocale, currency, toggleCurrency, t } =
    useAppPrefs();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!prefsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPrefsOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [prefsOpen]);

  const syncedLabel = (() => {
    if (!lastSyncedAt) return null;
    const diffSec = Math.max(0, Math.floor((nowMs - lastSyncedAt.getTime()) / 1000));
    if (diffSec < 60) return `${t.actions.lastSynced} ${t.actions.justNow}`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${t.actions.lastSynced} ${diffMin}${t.actions.minsAgo}`;
    const diffHr = Math.floor(diffMin / 60);
    return `${t.actions.lastSynced} ${diffHr}${t.actions.hoursAgo}`;
  })();

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "positions", label: t.tabs.positions, count: openCount, icon: TrendingUp },
    { id: "journal", label: t.tabs.journal, icon: BookOpen },
    { id: "analytics", label: t.tabs.analytics, icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b hairline-border bg-[var(--bg-canvas)]/80 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectTab("positions")}
            className="flex items-center gap-2.5 shrink-0 rounded-full px-2 py-1 hover:bg-[var(--bg-elevated)] active:scale-[0.98] transition md:justify-self-start"
            title={t.actions.goPositions}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                stroke="currentColor"
                strokeWidth="1.75"
              />
              <path
                d="M6.5 15.5L10.5 11.5L13.5 14L17.5 8.5"
                stroke="var(--signal-bull)"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-sm font-semibold tracking-tight">{t.appName}</span>
          </button>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center p-1 rounded-full surface-elevated overflow-x-auto no-scrollbar max-w-full md:justify-self-center"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-full transition-colors whitespace-nowrap active:scale-[0.98] ${
                    isActive
                      ? "text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="active-nav-pill"
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-full surface-panel"
                      style={{ zIndex: 0 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <span>{tab.label}</span>
                    {typeof tab.count === "number" && (
                      <span className="font-mono-num text-[11px] px-1.5 py-0.2 rounded-full bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
                        {tab.count}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0 md:justify-self-end">
            <button
              type="button"
              onClick={onOpenPalette}
              title={t.actions.searchShortcut}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full surface-panel text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition"
            >
              <Command className="w-3.5 h-3.5" />
              <span>K</span>
            </button>

            <button
              type="button"
              onClick={onRefreshAll}
              disabled={refreshingAll}
              title={syncedLabel ?? t.actions.refreshTelemetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full surface-panel text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] active:scale-[0.98] transition disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshingAll ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">
                {refreshingAll ? t.actions.refreshing : t.actions.refreshAll}
              </span>
              {syncedLabel && !refreshingAll && (
                <span className="hidden xl:inline text-[10px] font-mono-num text-[var(--ink-secondary)] border-l hairline-border pl-1.5">
                  {syncedLabel}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenNewTrade}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.actions.logTrade}</span>
            </button>

            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setPrefsOpen((v) => !v)}
                aria-label={t.actions.settings}
                title={t.actions.settings}
                aria-expanded={prefsOpen}
                className={`p-1.5 rounded-full surface-panel transition active:scale-[0.98] ${
                  prefsOpen
                    ? "text-[var(--ink-primary)] bg-[var(--bg-elevated)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {prefsOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 6 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-64 surface-panel rounded-2xl shadow-xl border hairline-border p-3 space-y-2.5 z-50"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-semibold text-[var(--ink-primary)]">
                        {t.actions.settings}
                      </span>
                      {syncedLabel && (
                        <span className="text-[10px] font-mono-num text-[var(--ink-secondary)]">
                          {syncedLabel}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <button
                        type="button"
                        onClick={toggleCurrency}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl surface-elevated hover:opacity-90 transition"
                      >
                        <span className="text-[var(--ink-secondary)]">Currency</span>
                        <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                          {currency}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleLocale}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl surface-elevated hover:opacity-90 transition"
                      >
                        <span className="text-[var(--ink-secondary)]">Language</span>
                        <span className="font-medium text-[var(--ink-primary)]">
                          {locale === "en" ? "English → 繁中" : "繁中 → EN"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl surface-elevated hover:opacity-90 transition"
                      >
                        <span className="text-[var(--ink-secondary)]">
                          {t.actions.toggleTheme}
                        </span>
                        {theme === "dark" ? (
                          <Sun className="w-3.5 h-3.5 text-[var(--ink-primary)]" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-[var(--ink-primary)]" />
                        )}
                      </button>
                    </div>

                    <div className="pt-2 border-t hairline-border space-y-1 px-1">
                      <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
                        {t.actions.shortcuts}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                        <span>{t.actions.shortcutPalette}</span>
                        <kbd className="font-mono-num px-1.5 py-0.5 rounded surface-elevated text-[10px]">
                          ⌘ / Ctrl+K
                        </kbd>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                        <span>{t.actions.shortcutReview}</span>
                        <kbd className="font-mono-num px-1.5 py-0.5 rounded surface-elevated text-[10px]">
                          ← / →
                        </kbd>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                        <span>{t.actions.shortcutClose}</span>
                        <kbd className="font-mono-num px-1.5 py-0.5 rounded surface-elevated text-[10px]">
                          Esc
                        </kbd>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPrefsOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border hairline-border text-xs text-[var(--signal-bear)] hover:bg-[var(--signal-bear)]/10 transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t.actions.signOut}</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile bottom native-style tab bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t hairline-border bg-[var(--bg-canvas)]/90 backdrop-blur-md px-2 py-1.5 grid grid-cols-3 gap-1"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition ${
                isActive
                  ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)]"
              }`}
            >
              <div className="relative">
                <Icon className="w-4 h-4" />
                {typeof tab.count === "number" && tab.count > 0 && (
                  <span className="absolute -top-1.5 -right-3 px-1 rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] text-[9px] font-mono-num leading-tight">
                    {tab.count}
                  </span>
                )}
              </div>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
