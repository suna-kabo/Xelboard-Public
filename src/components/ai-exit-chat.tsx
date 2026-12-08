"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Send, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AiChatMessageRow } from "@/types/journal";
import { useAppPrefs } from "./providers";

interface AiExitChatProps {
  tradeId: string;
}

export function AiExitChat({ tradeId }: AiExitChatProps) {
  const { t } = useAppPrefs();
  const [messages, setMessages] = useState<AiChatMessageRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    setErrorCode(null);
    setErrorMsg(null);
    fetch(`/api/trades/${encodeURIComponent(tradeId)}/chat`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { messages: [] }))
      .then((d: { messages?: AiChatMessageRow[] }) => {
        if (active) setMessages(d.messages ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [tradeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;

    setSending(true);
    setErrorCode(null);
    setErrorMsg(null);
    setInput("");

    try {
      const res = await fetch(
        `/api/trades/${encodeURIComponent(tradeId)}/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: clean }),
        }
      );

      const data = (await res.json()) as {
        userMessage?: AiChatMessageRow;
        assistantMessage?: AiChatMessageRow;
        code?: string;
        error?: string;
      };

      if (!res.ok || !data.userMessage || !data.assistantMessage) {
        setInput(clean);
        setErrorCode(data.code ?? "AI_UPSTREAM_ERROR");
        setErrorMsg(data.error ?? "AI request failed.");
        if (data.code === "AI_NOT_CONFIGURED") {
          toast.warning(t.ai.notConfiguredTitle);
        } else {
          toast.error(data.error ?? "AI request failed.");
        }
        return;
      }

      setMessages((prev) => [
        ...prev,
        data.userMessage!,
        data.assistantMessage!,
      ]);
    } catch {
      setInput(clean);
      setErrorCode("AI_UPSTREAM_ERROR");
      setErrorMsg("Network error contacting AI coach.");
      toast.error("Network error contacting AI coach.");
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await fetch(`/api/trades/${encodeURIComponent(tradeId)}/chat`, {
        method: "DELETE",
      });
      setMessages([]);
      toast.success("Chat cleared");
    } catch {
      toast.error("Failed to clear chat.");
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-[460px]">
      <div className="flex items-center justify-between pb-3 border-b hairline-border shrink-0">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="w-4 h-4 text-[var(--signal-warn)]" />
          <span>{t.ai.chatTitle}</span>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded hover:bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--signal-bear)] transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.ai.clearChat}</span>
          </button>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto py-4 space-y-3.5 min-h-0">
        {loadingHistory ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--ink-secondary)]" />
          </div>
        ) : messages.length === 0 ? (
          <div className="space-y-4 pt-2">
            <p className="text-sm text-[var(--ink-secondary)]">
              {t.ai.chatPlaceholder}
            </p>
            <div className="flex flex-wrap gap-2.5">
              {t.ai.quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  disabled={sending}
                  className="text-left px-3.5 py-2.5 text-sm rounded-lg surface-elevated hover:border-[var(--ink-primary)]/40 active:scale-[0.98] transition"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                      : "surface-elevated text-[var(--ink-primary)]"
                  }`}
                >
                  <div>{msg.content}</div>
                  {!isUser && msg.modelUsed && (
                    <div className="mt-2 text-[11px] font-mono-num text-[var(--ink-secondary)]">
                      {msg.modelUsed}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="surface-elevated rounded-lg px-4 py-3 text-sm text-[var(--ink-secondary)] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t.ai.sending}</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-md border border-[var(--signal-warn)]/40 bg-[var(--signal-warn)]/10 p-3.5 text-sm space-y-1">
            <div className="font-medium text-[var(--signal-warn)]">
              {errorCode === "AI_NOT_CONFIGURED"
                ? t.ai.notConfiguredTitle
                : errorMsg}
            </div>
            {errorCode === "AI_NOT_CONFIGURED" && (
              <p className="text-[var(--ink-secondary)]">{t.ai.notConfiguredHint}</p>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts when chat has history */}
      {messages.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar py-2.5 border-t hairline-border shrink-0">
          {t.ai.quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              disabled={sending}
              className="shrink-0 px-3 py-1.5 text-xs rounded-md surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="pt-3 flex items-center gap-2.5 border-t hairline-border shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t.ai.chatPlaceholder}
          disabled={sending}
          className="flex-1 px-4 py-3 text-sm rounded-md bg-[var(--bg-canvas)] border hairline-border focus:outline-none focus:border-[var(--ink-primary)]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition disabled:opacity-50"
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span>{t.ai.send}</span>
        </button>
      </form>
    </div>
  );
}
