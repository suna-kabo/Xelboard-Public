"use client";

import React, { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { DEFAULT_STRATEGIES, useAppPrefs } from "./providers";

interface StrategySelectorProps {
  value: string;
  onChange: (strategy: string) => void;
  compact?: boolean;
}

export function StrategySelector({
  value,
  onChange,
  compact = false,
}: StrategySelectorProps) {
  const { customStrategies, addCustomStrategy, removeCustomStrategy, t } =
    useAppPrefs();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const options = useMemo(() => {
    const base: string[] = [...DEFAULT_STRATEGIES, ...customStrategies];
    const trimmedVal = value.trim();
    if (
      trimmedVal &&
      trimmedVal !== "Unspecified" &&
      !base.some((s) => s.toLowerCase() === trimmedVal.toLowerCase())
    ) {
      base.push(trimmedVal);
    }
    return base;
  }, [customStrategies, value]);

  const handleAdd = () => {
    const clean = draft.trim();
    if (!clean) {
      setAdding(false);
      return;
    }
    addCustomStrategy(clean);
    onChange(clean);
    setDraft("");
    setAdding(false);
  };

  const pillPad = compact ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {options.map((strat) => {
          const active = value.trim().toLowerCase() === strat.toLowerCase();
          const isCustom = customStrategies.includes(strat);
          return (
            <div key={strat} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onChange(strat)}
                className={`${pillPad} font-medium rounded-full border transition active:scale-[0.97] flex items-center gap-1 ${
                  active
                    ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)] border-[var(--ink-primary)]"
                    : "surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span>{strat}</span>
                {isCustom && (
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${strat}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCustomStrategy(strat);
                      if (active) onChange(DEFAULT_STRATEGIES[0]);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        removeCustomStrategy(strat);
                        if (active) onChange(DEFAULT_STRATEGIES[0]);
                      }
                    }}
                    className="ml-0.5 opacity-60 hover:opacity-100 rounded-full p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </span>
                )}
              </button>
            </div>
          );
        })}

        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={`${pillPad} rounded-full border border-dashed hairline-border text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition inline-flex items-center gap-1`}
          >
            <Plus className="w-3 h-3" />
            <span>{t.detail.addStrategy.replace(/^\+\s*/, "")}</span>
          </button>
        )}
      </div>

      {adding && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                handleAdd();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setAdding(false);
                setDraft("");
              }
            }}
            placeholder={t.detail.newStrategyPlaceholder}
            className="flex-1 max-w-xs px-3 py-1.5 text-xs rounded-full bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="px-3 py-1.5 text-xs font-medium rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 transition"
          >
            {t.detail.addBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setDraft("");
            }}
            className="p-1.5 rounded-full surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            aria-label={t.actions.close}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
