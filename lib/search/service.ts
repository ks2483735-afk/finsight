/**
 * Search service for local FinSight suggestions and explicit web search.
 * Typing requests stay local; submitted searches may use the configured
 * Tavily adapter while keeping company, story, and page results available.
 */

import { marketDataService } from "@/lib/market-data/service";
import { newsService } from "@/lib/news/service";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import type { NewsStory } from "@/lib/news/types";
import type { DataSourceInfo } from "@/lib/providers/types";
import { getKeyStatus, isProviderEnabled, providerApiKey } from "@/lib/providers/config";
import { getRegistry } from "@/lib/providers/registry";
import { initializeProviders } from "@/providers";
import type { WebSearchHit } from "@/lib/search/types";

export interface CompanyHit {
  symbol: string;
  name: string;
  exchange: string;
  region: string;
  price: number;
  currency: string;
  changePercent: number;
}

export interface PageHit {
  label: string;
  href: string;
  hint: string;
}

export interface SearchResponse {
  query: string;
  companies: CompanyHit[];
  stories: NewsStory[];
  pages: PageHit[];
  webResults: WebSearchHit[];
  webSource: DataSourceInfo | null;
  webMessage: string | null;
}

export async function runSearch(rawQuery: string, includeWeb = false): Promise<SearchResponse> {
  const query = rawQuery.trim();
  if (!query) return { query, companies: [], stories: [], pages: [], webResults: [], webSource: null, webMessage: null };
  const q = query.toLowerCase();

  initializeProviders();
  const registry = getRegistry();
  const [companiesServed, storiesServed] = await Promise.all([
    marketDataService.getCompanies(),
    newsService.getStories({ limit: 50 }),
  ]);

  const companies = companiesServed.data
    .filter(
      (c) =>
        c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
    )
    .slice(0, 6)
    .map((c) => ({
      symbol: c.symbol,
      name: c.name,
      exchange: c.exchange,
      region: c.region,
      price: c.price,
      currency: c.currency,
      changePercent: c.changePercent,
    }));

  const stories = storiesServed.data
    .filter(
      (s) =>
        s.headline.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.symbols.some((sym) => sym.toLowerCase().includes(q)),
    )
    .slice(0, 4);

  const pages = ALL_NAV_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.hint.toLowerCase().includes(q),
  )
    .slice(0, 4)
    .map(({ label, href, hint }) => ({ label, href, hint }));

  let webResults: WebSearchHit[] = [];
  let webSource: DataSourceInfo | null = null;
  let webMessage: string | null = null;
  if (includeWeb) {
    const adapter = registry.listSearchAdapters().find((candidate) => candidate.id === "tavily-search");
    const descriptor = adapter ? registry.getDescriptor(adapter.id) : undefined;
    if (!adapter || !descriptor || !descriptor.adapterImplemented) {
      webMessage = "No web search provider is available. Local results are still shown.";
    } else if (!isProviderEnabled(descriptor.id)) {
      webMessage = "Tavily Search is disabled in Settings → Providers. Local results are still shown.";
    } else if (!getKeyStatus(descriptor).configured) {
      webMessage = "Add a Tavily API key in Settings → Providers to search the web. Local results are still shown.";
    } else {
      try {
        webResults = await adapter.search(query, 8);
        webSource = { providerId: adapter.id, label: adapter.label, isMock: false, degraded: false };
        if (!webResults.length) webMessage = "Tavily Search returned no web results. Local results are still shown.";
      } catch (error) {
        const key = providerApiKey(descriptor);
        let detail = error instanceof Error ? error.message : "Search request failed.";
        if (key) detail = detail.replaceAll(key, "[redacted]");
        detail = detail.replace(/\b(?:tvly-[A-Za-z0-9_-]{8,})\b/g, "[redacted]").slice(0, 240);
        webMessage = `Tavily Search failed (${detail}). Local results are still shown.`;
      }
    }
  }

  return { query, companies, stories, pages, webResults, webSource, webMessage };
}
