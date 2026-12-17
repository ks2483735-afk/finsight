import type { SearchProviderAdapter, WebSearchHit } from "@/lib/search/types";
import { fetchWithTimeout } from "@/lib/providers/fetch-with-timeout";
import { resolveApiKey, responseError } from "@/providers/ai/shared";

export const tavilySearchProvider: SearchProviderAdapter = {
  id: "tavily-search",
  label: "Tavily Search",

  async search(query: string, limit = 6): Promise<WebSearchHit[]> {
    const apiKey = resolveApiKey("tavily-search");
    const response = await fetchWithTimeout("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: query.trim().slice(0, 400),
        search_depth: "fast",
        topic: "general",
        max_results: Math.min(Math.max(1, limit), 10),
        include_answer: false,
        include_raw_content: false,
        include_images: false,
      }),
      cache: "no-store",
    }, 12_000);
    if (!response.ok) throw await responseError(response, apiKey);

    const data = (await response.json()) as {
      results?: Array<{
        title?: string;
        url?: string;
        content?: string;
        score?: number;
        published_date?: string;
      }>;
    };
    return (data.results ?? [])
      .filter((item) => item.title && item.url && isHttpUrl(item.url))
      .slice(0, limit)
      .map((item) => ({
        title: item.title!,
        url: item.url!,
        content: item.content ?? "",
        score: typeof item.score === "number" ? item.score : 0,
        ...(item.published_date ? { publishedAt: item.published_date } : {}),
      }));
  },

  async testConnection() {
    await this.search("FinSight finance research terminal", 1);
  },
};

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
