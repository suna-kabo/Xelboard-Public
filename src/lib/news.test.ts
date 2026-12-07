import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchTickerNews } from "./news";

describe("fetchTickerNews", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes news items from Yahoo search endpoint", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          news: [
            {
              title: "NVDA expands data center guidance",
              publisher: "Reuters",
              link: "https://example.com/nvda-1",
              providerPublishTime: 1733616000,
            },
            {
              title: "Missing link item",
              publisher: "Wire",
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await fetchTickerNews("NVDA", 5);
    expect(res.ok).toBe(true);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].title).toBe("NVDA expands data center guidance");
    expect(res.items[0].publisher).toBe("Reuters");
    expect(res.items[0].publishedAt).toBe(new Date(1733616000 * 1000).toISOString());
  });

  it("degrades gracefully to ok:false and empty items on HTTP error or abort", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Rate Limited", { status: 429 })
    );
    const failed = await fetchTickerNews("NVDA");
    expect(failed).toEqual({ ok: false, items: [] });

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("aborted"));
    const aborted = await fetchTickerNews("PLTR");
    expect(aborted).toEqual({ ok: false, items: [] });
  });
});
