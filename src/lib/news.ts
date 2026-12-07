import type { NewsItem } from "@/db/schema";

interface YahooNewsItemRaw {
  title?: string;
  publisher?: string;
  link?: string;
  providerPublishTime?: number;
}

interface YahooSearchResponse {
  news?: YahooNewsItemRaw[];
}

export interface NewsFetchResult {
  ok: boolean;
  items: NewsItem[];
}

export async function fetchTickerNews(
  ticker: string,
  limit = 5,
  timeoutMs = 6000
): Promise<NewsFetchResult> {
  const cleanTicker = ticker.trim().toUpperCase();
  if (!cleanTicker) return { ok: false, items: [] };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
      cleanTicker
    )}&quotesCount=0&newsCount=${limit}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "SwingJournal/1.0" },
      cache: "no-store",
    });

    if (!res.ok) return { ok: false, items: [] };

    const json = (await res.json()) as YahooSearchResponse;
    const rawItems = json.news ?? [];
    const items: NewsItem[] = [];

    for (const item of rawItems) {
      if (!item.title || !item.link) continue;
      items.push({
        title: item.title.trim(),
        publisher: item.publisher?.trim() || "Market Wire",
        link: item.link,
        publishedAt:
          typeof item.providerPublishTime === "number"
            ? new Date(item.providerPublishTime * 1000).toISOString()
            : null,
      });
      if (items.length >= limit) break;
    }

    return { ok: true, items };
  } catch {
    return { ok: false, items: [] };
  } finally {
    clearTimeout(timer);
  }
}
