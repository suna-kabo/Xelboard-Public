"use client";

import React, { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { DEFAULT_THEMES, useAppPrefs } from "./providers";

interface ThemeSelectorProps {
  value: string | null;
  onChange: (theme: string | null) => void;
  compact?: boolean;
}

export function ThemeSelector({
  value,
  onChange,
  compact = false,
}: ThemeSelectorProps) {
  const { customThemes, addCustomTheme, removeCustomTheme, t } = useAppPrefs();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const options = useMemo(() => {
    const base: string[] = [...DEFAULT_THEMES, ...customThemes];
    const trimmedVal = (value ?? "").trim();
    if (
      trimmedVal &&
      !base.some((s) => s.toLowerCase() === trimmedVal.toLowerCase())
    ) {
      base.push(trimmedVal);
    }
    return base;
  }, [customThemes, value]);

  const handleAdd = () => {
    const clean = draft.trim();
    if (!clean) {
      setAdding(false);
      return;
    }
    addCustomTheme(clean);
    onChange(clean);
    setDraft("");
    setAdding(false);
  };

  const pillPad = compact ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {options.map((themeItem) => {
          const active =
            (value ?? "").trim().toLowerCase() === themeItem.toLowerCase();
          const isCustom = customThemes.includes(themeItem);
          return (
            <div key={themeItem} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onChange(active ? null : themeItem)}
                className={`${pillPad} font-medium rounded-full border transition active:scale-[0.97] flex items-center gap-1 ${
                  active
                    ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)] border-[var(--ink-primary)]"
                    : "surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span>{themeItem}</span>
                {isCustom && (
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${themeItem}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCustomTheme(themeItem);
                      if (active) onChange(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        removeCustomTheme(themeItem);
                        if (active) onChange(null);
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
            <span>{t.detail.addTheme.replace(/^\+\s*/, "")}</span>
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
            placeholder={t.detail.newThemePlaceholder}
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
