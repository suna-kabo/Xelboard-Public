"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { formatMoney, type DisplayCurrency } from "@/lib/format";

type ThemeMode = "light" | "dark";

interface AppPrefsContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  locale: Locale;
  toggleLocale: () => void;
  currency: DisplayCurrency;
  toggleCurrency: () => void;
  money: (value: number | null | undefined, signed?: boolean) => string;
  t: (typeof MESSAGES)[Locale];
}

const AppPrefsContext = createContext<AppPrefsContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [locale, setLocale] = useState<Locale>("en");
  const [currency, setCurrency] = useState<DisplayCurrency>("USD");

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
