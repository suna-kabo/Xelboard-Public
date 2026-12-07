"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2, Lock, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { useAppPrefs } from "@/components/providers";

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useAppPrefs();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [devHint, setDevHint] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d: { authenticated?: boolean; usingDefaultDevPassword?: boolean }) => {
        if (d.authenticated) {
          router.replace("/");
        }
        if (d.usingDefaultDevPassword) {
          setDevHint(true);
        }
      })
      .catch(() => {});
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        toast.error("Invalid password.");
        setSubmitting(false);
        return;
      }
      toast.success("Signed in");
      router.replace("/");
      router.refresh();
    } catch {
      toast.error("Connection failed.");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="fixed top-5 right-5 p-2 rounded-md surface-panel hover:opacity-80 active:scale-[0.98] transition"
      >
        {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 30 }}
        className="w-full max-w-sm surface-panel rounded-lg p-7"
      >
        <div className="flex items-center gap-2.5 mb-6">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="2"
              width="20"
              height="20"
              rx="4"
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
          <div>
            <h1 className="text-base font-semibold tracking-tight">Swing Ledger</h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              Private owner workspace
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="owner-password"
              className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5"
            >
              Owner Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="owner-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoFocus
                className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)] transition"
              />
            </div>
            {devHint && (
              <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                Local dev default: <code className="font-mono-num">journal-dev</code>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 px-4 rounded-md text-sm font-medium bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? "Signing in..." : "Unlock Journal"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
