"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { formatMoney, type DisplayCurrency } from "@/lib/format";

type ThemeMode = "light" | "dark";

export const DEFAULT_STRATEGIES = ["Pullback", "Breakout", "EP"] as const;
export const DEFAULT_THEMES = [
  "Semis",
  "Optics",
  "AI / Software",
  "Metals",
  "Crypto",
  "Energy",
  "Biotech",
  "Isolated",
] as const;

interface AppPrefsContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  locale: Locale;
  toggleLocale: () => void;
  currency: DisplayCurrency;
  toggleCurrency: () => void;
  money: (value: number | null | undefined, signed?: boolean) => string;
  customStrategies: string[];
  addCustomStrategy: (name: string) => void;
  removeCustomStrategy: (name: string) => void;
  customThemes: string[];
  addCustomTheme: (name: string) => void;
  removeCustomTheme: (name: string) => void;
  t: (typeof MESSAGES)[Locale];
}

const AppPrefsContext = createContext<AppPrefsContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [locale, setLocale] = useState<Locale>("en");
  const [currency, setCurrency] = useState<DisplayCurrency>("USD");
  const [customStrategies, setCustomStrategies] = useState<string[]>([]);
  const [customThemes, setCustomThemes] = useState<string[]>([]);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("journal-theme");
    const initialTheme: ThemeMode =
      savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";
    setTheme(initialTheme);
    document.documentElement.classList.toggle("dark", initialTheme === "dark");

    const savedLocale = window.localStorage.getItem("journal-locale");
    if (savedLocale === "en" || savedLocale === "zh") {
      setLocale(savedLocale);
    }

    const savedCurrency = window.localStorage.getItem("journal-currency");
    if (savedCurrency === "USD" || savedCurrency === "HKD") {
      setCurrency(savedCurrency);
    }

    const savedStrats = window.localStorage.getItem("xelboard-strategies");
    if (savedStrats) {
      try {
        const parsed = JSON.parse(savedStrats) as unknown;
        if (Array.isArray(parsed)) {
          setCustomStrategies(
            parsed.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          );
        }
      } catch {
        // Ignore malformed localStorage value
      }
    }

    const savedThemes = window.localStorage.getItem("xelboard-themes");
    if (savedThemes) {
      try {
        const parsed = JSON.parse(savedThemes) as unknown;
        if (Array.isArray(parsed)) {
          setCustomThemes(
            parsed.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          );
        }
      } catch {
        // Ignore malformed localStorage value
      }
    }
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      window.localStorage.setItem("journal-theme", next);
      return next;
    });
  };

  const toggleLocale = () => {
    setLocale((prev) => {
      const next: Locale = prev === "en" ? "zh" : "en";
      window.localStorage.setItem("journal-locale", next);
      return next;
    });
  };

  const toggleCurrency = () => {
    setCurrency((prev) => {
      const next: DisplayCurrency = prev === "USD" ? "HKD" : "USD";
      window.localStorage.setItem("journal-currency", next);
      return next;
    });
  };

  const addCustomStrategy = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setCustomStrategies((prev) => {
      const exists =
        DEFAULT_STRATEGIES.some((d) => d.toLowerCase() === clean.toLowerCase()) ||
        prev.some((s) => s.toLowerCase() === clean.toLowerCase());
      if (exists) return prev;
      const next = [...prev, clean];
      window.localStorage.setItem("xelboard-strategies", JSON.stringify(next));
      return next;
    });
  }, []);

  const removeCustomStrategy = useCallback((name: string) => {
    setCustomStrategies((prev) => {
      const next = prev.filter((s) => s !== name);
      window.localStorage.setItem("xelboard-strategies", JSON.stringify(next));
      return next;
    });
  }, []);

  const addCustomTheme = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setCustomThemes((prev) => {
      const exists =
        DEFAULT_THEMES.some((d) => d.toLowerCase() === clean.toLowerCase()) ||
        prev.some((s) => s.toLowerCase() === clean.toLowerCase());
      if (exists) return prev;
      const next = [...prev, clean];
      window.localStorage.setItem("xelboard-themes", JSON.stringify(next));
      return next;
    });
  }, []);

  const removeCustomTheme = useCallback((name: string) => {
    setCustomThemes((prev) => {
      const next = prev.filter((s) => s !== name);
      window.localStorage.setItem("xelboard-themes", JSON.stringify(next));
      return next;
    });
  }, []);

  const money = useCallback(
    (value: number | null | undefined, signed = false) =>
      formatMoney(value, signed, currency),
    [currency]
  );

  return (
    <AppPrefsContext.Provider
      value={{
        theme,
        toggleTheme,
        locale,
        toggleLocale,
        currency,
        toggleCurrency,
        money,
        customStrategies,
        addCustomStrategy,
        removeCustomStrategy,
        customThemes,
        addCustomTheme,
        removeCustomTheme,
        t: MESSAGES[locale],
      }}
    >
      <MotionConfig reducedMotion="user">
        {children}
        <Toaster
          position="bottom-right"
          theme={theme}
          toastOptions={{
            style: {
              background: "var(--bg-surface)",
              color: "var(--ink-primary)",
              border: "1px solid var(--border-hairline)",
            },
          }}
        />
      </MotionConfig>
    </AppPrefsContext.Provider>
  );
}

export function useAppPrefs() {
  const ctx = useContext(AppPrefsContext);
  if (!ctx) throw new Error("useAppPrefs must be used inside Providers");
  return ctx;
}
