"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, Loader2, Play, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { toast } from "sonner";
import type { SettingsRow, SyncLogRow } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { formatDateShort } from "@/lib/format";

interface ConnectionsViewProps {
  settings: SettingsRow;
  logs: SyncLogRow[];
  onSettingsUpdated: (settings: SettingsRow) => void;
  onRunDemoSync: () => Promise<void>;
  syncingDemo: boolean;
}

export function ConnectionsView({
  settings,
  logs,
  onSettingsUpdated,
  onRunDemoSync,
  syncingDemo,
}: ConnectionsViewProps) {
  const { t, currency, money } = useAppPrefs();
  const [accountEquity, setAccountEquity] = useState(String(settings.accountEquity));
  const [defaultRiskPct, setDefaultRiskPct] = useState(String(settings.defaultRiskPct));
  const [firstTrimR, setFirstTrimR] = useState(String(settings.firstTrimR));
  const [saving, setSaving] = useState(false);
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    providerHost: string | null;
    model: string | null;
  } | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  useEffect(() => {
    fetch("/api/ai/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setAiStatus(d);
      })
      .catch(() => {});
  }, []);

  const handleTestAi = async () => {
    setTestingAi(true);
    try {
      const res = await fetch("/api/ai/test", { method: "POST" });
      const data = (await res.json()) as {
        ok: boolean;
        latencyMs: number | null;
        model: string | null;
        error?: string;
      };
      if (data.ok) {
        toast.success(`AI connected (${data.model}, ${data.latencyMs ?? 0}ms)`);
      } else {
        toast.warning(data.error ?? "AI connection test failed.");
      }
    } catch {
      toast.error("Failed to test AI connection.");
    } finally {
      setTestingAi(false);
    }
  };

  useEffect(() => {
    setAccountEquity(String(settings.accountEquity));
    setDefaultRiskPct(String(settings.defaultRiskPct));
    setFirstTrimR(String(settings.firstTrimR));
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const eqVal = Number(accountEquity);
    const riskVal = Number(defaultRiskPct);
    const trimVal = Number(firstTrimR);
    if (
      !Number.isFinite(eqVal) ||
      eqVal <= 0 ||
      !Number.isFinite(riskVal) ||
      riskVal <= 0 ||
      !Number.isFinite(trimVal) ||
      trimVal <= 0
    ) {
      toast.error("Please enter valid positive numbers.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountEquity: eqVal,
          defaultRiskPct: riskVal,
          firstTrimR: trimVal,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { settings: SettingsRow };
      onSettingsUpdated(data.settings);
      toast.success("Account settings updated");
    } catch {
      toast.error("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Account & Risk Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="surface-panel rounded-lg p-5 space-y-4"
      >
        <div>
          <h2 className="text-sm font-semibold">{t.connections.playbookSettings}</h2>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            {t.connections.accountEquityHint}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">
              {t.connections.accountEquity}
              {currency === "HKD" && Number.isFinite(Number(accountEquity)) && (
                <span className="ml-2 font-mono-num text-[var(--ink-primary)]">
                  ≈ {money(Number(accountEquity))}
                </span>
              )}
            </label>
            <input
              type="number"
              step="0.01"
              value={accountEquity}
              onChange={(e) => setAccountEquity(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">
              {t.connections.defaultRiskPct}
            </label>
            <input
              type="number"
              step="0.1"
              value={defaultRiskPct}
              onChange={(e) => setDefaultRiskPct(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">
              {t.connections.firstTrimR}
            </label>
            <input
              type="number"
              step="0.5"
              value={firstTrimR}
              onChange={(e) => setFirstTrimR(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{saving ? t.actions.saving : t.actions.saveChanges}</span>
          </button>
        </div>
      </form>

      {/* 2. Server-Side AI Exit Agent */}
      <section className="surface-panel rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--signal-warn)]" />
            <h3 className="text-sm font-semibold">{t.ai.envTitle}</h3>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-xs font-mono-num border ${
              aiStatus?.configured
                ? "border-[var(--signal-bull)]/40 text-[var(--signal-bull)] bg-[var(--signal-bull)]/10"
                : "border-[var(--signal-warn)]/40 text-[var(--signal-warn)] bg-[var(--signal-warn)]/10"
            }`}
          >
            {aiStatus?.configured ? t.ai.configured : t.ai.notConfigured}
          </span>
        </div>

        <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
          {t.ai.envDesc}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-num">
          <div className="surface-elevated rounded-md p-3">
            <span className="text-[var(--ink-secondary)] block">
              {t.ai.providerHost}
            </span>
            <span>{aiStatus?.providerHost ?? "—"}</span>
          </div>
          <div className="surface-elevated rounded-md p-3">
            <span className="text-[var(--ink-secondary)] block">
              {t.ai.primaryModel}
            </span>
            <span>{aiStatus?.model ?? "—"}</span>
          </div>
        </div>

        <div className="surface-elevated rounded-md p-3 font-mono-num text-xs space-y-1 overflow-x-auto text-[var(--ink-secondary)]">
          <div>AI_BASE_URL=https://openrouter.ai/api/v1</div>
          <div>AI_API_KEY=your_openrouter_key</div>
          <div>AI_MODEL=nvidia/nemotron-3.5-lightning:free,openrouter/free</div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleTestAi}
            disabled={testingAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md surface-elevated hover:opacity-80 active:scale-[0.98] transition disabled:opacity-60"
          >
            {testingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{testingAi ? t.ai.testing : t.ai.testConnection}</span>
          </button>
        </div>
      </section>

      {/* 3. Recent Sync History */}
      <section className="surface-panel rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b hairline-border text-sm font-semibold">
          {t.connections.syncHistory}
        </div>
        {logs.length === 0 ? (
          <p className="p-6 text-xs text-[var(--ink-secondary)]">—</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono-num">
              <thead>
                <tr className="border-b hairline-border text-[var(--ink-secondary)]">
                  <th className="py-2.5 px-4 font-medium">{t.connections.colDate}</th>
                  <th className="py-2.5 px-4 font-medium">{t.connections.colBroker}</th>
                  <th className="py-2.5 px-4 font-medium">{t.connections.colFills}</th>
                  <th className="py-2.5 px-4 font-medium">{t.connections.colMessage}</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline-border">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {formatDateShort(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4">{log.broker}</td>
                    <td className="py-2.5 px-4">+{log.fillsImported}</td>
                    <td className="py-2.5 px-4 font-sans text-[var(--ink-secondary)]">
                      {log.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Collapsible Demo & Local CLI Tools */}
      <details className="surface-panel rounded-lg overflow-hidden group">
        <summary className="px-5 py-3.5 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer flex items-center justify-between hover:text-[var(--ink-primary)] transition">
          <span>{t.connections.advancedTools}</span>
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="p-5 pt-2 grid grid-cols-1 lg:grid-cols-2 gap-4 border-t hairline-border">
          <div className="surface-elevated rounded-lg p-4 space-y-2.5">
            <h4 className="text-xs font-semibold">{t.connections.demoTitle}</h4>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              {t.connections.demoDesc}
            </p>
            <button
              type="button"
              onClick={onRunDemoSync}
              disabled={syncingDemo}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md bg-[var(--signal-bull)] text-white hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
            >
              {syncingDemo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{syncingDemo ? t.actions.syncing : t.actions.demoSync}</span>
            </button>
          </div>

          <div className="surface-elevated rounded-lg p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--signal-bull)]" />
              <h4 className="text-xs font-semibold">{t.connections.localCliTitle}</h4>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              {t.connections.localCliDesc}
            </p>
            <div className="rounded-md p-2.5 bg-[var(--bg-canvas)] border hairline-border font-mono-num text-xs flex items-center gap-2 overflow-x-auto">
              <Terminal className="w-3.5 h-3.5 shrink-0 text-[var(--ink-secondary)]" />
              <code>Sync-Xelboard.bat</code>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
