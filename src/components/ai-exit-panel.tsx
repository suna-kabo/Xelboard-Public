"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { AiReviewRow } from "@/types/journal";
import type { NewsItem } from "@/db/schema";
import { useAppPrefs } from "./providers";
import { formatDateShort, formatPrice, formatR } from "@/lib/format";

interface AiExitPanelProps {
  tradeId: string;
  ticker: string;
  initialReview: AiReviewRow | null;
  onApplyStop: (price: number) => void;
  onReviewSaved: () => void;
}

export function AiExitPanel({
  tradeId,
  ticker,
  initialReview,
  onApplyStop,
  onReviewSaved,
}: AiExitPanelProps) {
  const { t } = useAppPrefs();
  const [review, setReview] = useState<AiReviewRow | null>(initialReview);
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fallbackNews, setFallbackNews] = useState<NewsItem[]>([]);

  useEffect(() => {
    setReview(initialReview);
    setErrorCode(null);
    setErrorMsg(null);
    setFallbackNews([]);
  }, [tradeId, initialReview]);

  const handleRunCheck = async () => {
    setLoading(true);
    setErrorCode(null);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/trades/${encodeURIComponent(tradeId)}/ai-review`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        review?: AiReviewRow;
        code?: string;
        error?: string;
        newsItems?: NewsItem[];
      };

      if (!res.ok || !data.review) {
        setErrorCode(data.code ?? "AI_UPSTREAM_ERROR");
        setErrorMsg(data.error ?? "AI exit review failed.");
        if (data.newsItems) setFallbackNews(data.newsItems);
        if (data.code === "AI_NOT_CONFIGURED") {
          toast.warning(t.ai.notConfiguredTitle);
        } else {
          toast.error(data.error ?? "AI review failed.");
        }
        return;
      }

      setReview(data.review);
      toast.success(`${ticker} AI exit review updated`);
      onReviewSaved();
    } catch {
      setErrorCode("AI_UPSTREAM_ERROR");
      setErrorMsg("Network error running AI review.");
      toast.error("Network error running AI review.");
    } finally {
      setLoading(false);
    }
  };

  const newsToShow =
    review?.newsItems && review.newsItems.length > 0
      ? review.newsItems
      : fallbackNews;

  const verdictBadgeColor =
    review?.verdict === "Exit"
      ? "border-[var(--signal-bear)]/40 text-[var(--signal-bear)] bg-[var(--signal-bear)]/10"
      : review?.verdict === "Trim Partial" || review?.verdict === "Tighten Stop"
      ? "border-[var(--signal-warn)]/40 text-[var(--signal-warn)] bg-[var(--signal-warn)]/10"
      : "border-[var(--signal-bull)]/40 text-[var(--signal-bull)] bg-[var(--signal-bull)]/10";

  return (
    <section className="surface-elevated rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--signal-warn)]" />
          <h3 className="text-xs font-semibold">{t.ai.panelTitle}</h3>
          {review && (
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-medium border ${verdictBadgeColor}`}
            >
              {review.verdict}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleRunCheck}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>
            {loading
              ? t.ai.running
              : errorMsg
              ? t.actions.retry
              : t.ai.runCheck}
          </span>
        </button>
      </div>

      {/* Honest Unconfigured / Error Banner */}
      {errorMsg && (
        <div className="rounded-md border border-[var(--signal-warn)]/40 bg-[var(--signal-warn)]/10 p-3 text-xs space-y-1">
          <div className="font-medium text-[var(--signal-warn)]">
            {errorCode === "AI_NOT_CONFIGURED" ? t.ai.notConfiguredTitle : errorMsg}
          </div>
          {errorCode === "AI_NOT_CONFIGURED" && (
            <p className="text-[var(--ink-secondary)]">{t.ai.notConfiguredHint}</p>
          )}
        </div>
      )}

      {/* Concrete Price Levels Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="surface-panel rounded-md p-3 space-y-1.5">
          <div className="text-[11px] text-[var(--ink-secondary)]">
            {t.ai.trailingStop}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold font-mono-num">
              {formatPrice(review?.suggestedTrailingStop)}
            </span>
            {review?.suggestedTrailingStop != null && (
              <button
                type="button"
                onClick={() => onApplyStop(review.suggestedTrailingStop!)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border hairline-border hover:bg-[var(--bg-elevated)] active:scale-[0.98] transition"
              >
                <ArrowDownToLine className="w-3 h-3" />
                <span>{t.ai.applyStop}</span>
              </button>
            )}
          </div>
          <div className="text-[11px] text-[var(--ink-secondary)]">
            {review?.trailingStopBasis || "—"}
          </div>
        </div>

        <div className="surface-panel rounded-md p-3 space-y-1.5">
          <div className="text-[11px] text-[var(--ink-secondary)]">
            {t.ai.nextScaleOut}
          </div>
          <div className="flex items-baseline gap-2 font-mono-num">
            <span className="text-base font-semibold">
              {formatPrice(review?.nextScaleOutPrice)}
            </span>
            <span className="text-xs text-[var(--signal-bull)]">
              {review?.nextScaleOutR != null ? formatR(review.nextScaleOutR) : "—"}
            </span>
          </div>
          <div className="text-[11px] text-[var(--ink-secondary)]">
            {review?.scaleOutPlan || "—"}
          </div>
        </div>
      </div>

      {/* Risk Warning Flags */}
      {review && review.riskFlags.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-[var(--ink-secondary)]">
            {t.ai.riskFlags}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {review.riskFlags.map((flag, i) => (
              <span
                key={`${flag}-${i}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border border-[var(--signal-bear)]/35 bg-[var(--signal-bear)]/10 text-[var(--signal-bear)]"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{flag}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Entry Review & Rationale */}
      {review && (
        <div className="space-y-2.5 text-xs leading-relaxed">
          <div>
            <span className="text-[var(--ink-secondary)] font-medium block mb-0.5">
              {t.ai.entryReview}
            </span>
            <p>{review.entryReview}</p>
          </div>
          <div>
            <span className="text-[var(--ink-secondary)] font-medium block mb-0.5">
              {t.ai.rationale}
            </span>
            <p>{review.rationale}</p>
          </div>
          <div className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {review.modelUsed} · {formatDateShort(review.createdAt)}
          </div>
        </div>
      )}

      {/* Recent News */}
      <div className="space-y-1.5 pt-1 border-t hairline-border">
        <div className="text-[11px] text-[var(--ink-secondary)]">
          {t.ai.recentNews}
        </div>
        {newsToShow.length === 0 ? (
          <div className="text-xs font-mono-num text-[var(--ink-secondary)]">—</div>
        ) : (
          <ul className="space-y-1.5">
            {newsToShow.map((item, idx) => (
              <li key={`${item.link}-${idx}`}>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start justify-between gap-2 text-xs hover:text-[var(--signal-bull)] transition"
                >
                  <span className="line-clamp-1">{item.title}</span>
                  <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-mono-num text-[var(--ink-secondary)]">
                    <span>{item.publisher}</span>
                    <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
