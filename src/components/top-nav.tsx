"use client";

import React from "react";
import { motion } from "framer-motion";
import { Command, LogOut, Moon, Plus, RefreshCw, Sun } from "lucide-react";
import { useAppPrefs } from "./providers";

export type ActiveTab = "positions" | "journal" | "analytics";

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenPalette: () => void;
  onOpenNewTrade: () => void;
  onRefreshAll: () => void;
  refreshingAll: boolean;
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
  onSignOut,
  openCount,
}: TopNavProps) {
  const { theme, toggleTheme, locale, toggleLocale, currency, toggleCurrency, t } =
    useAppPrefs();

  const tabs: Array<{ id: ActiveTab; label: string; count?: number }> = [
    { id: "positions", label: t.tabs.positions, count: openCount },
    { id: "journal", label: t.tabs.journal },
    { id: "analytics", label: t.tabs.analytics },
  ];

  return (
    <header className="sticky top-0 z-30 border-b hairline-border bg-[var(--bg-canvas)]/80 backdrop-blur-md">
      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 h-14 flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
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
          <span className="text-sm font-semibold tracking-tight hidden sm:inline">
            {t.appName}
          </span>
        </button>

        <nav
          aria-label="Primary"
          className="flex items-center p-1 rounded-full surface-elevated overflow-x-auto no-scrollbar max-w-full md:justify-self-center"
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
            title={t.actions.refreshTelemetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full surface-panel text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)] active:scale-[0.98] transition disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshingAll ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">
              {refreshingAll ? t.actions.refreshing : t.actions.refreshAll}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTrade}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.actions.logTrade}</span>
          </button>

          <button
            type="button"
            onClick={toggleCurrency}
            className="px-2.5 py-1.5 text-xs font-mono-num rounded-full surface-panel text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition"
            title={t.actions.switchCurrency}
          >
            {currency}
          </button>

          <button
            type="button"
            onClick={toggleLocale}
            className="px-2.5 py-1.5 text-xs font-mono-num rounded-full surface-panel text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition"
            title={t.actions.switchLang}
          >
            {locale === "en" ? "繁中" : "EN"}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t.actions.toggleTheme}
            title={t.actions.toggleTheme}
            className="p-1.5 rounded-full surface-panel text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title={t.actions.signOut}
            aria-label={t.actions.signOut}
            className="p-1.5 rounded-full surface-panel text-[var(--ink-secondary)] hover:text-[var(--signal-bear)] active:scale-[0.98] transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
