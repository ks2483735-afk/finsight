/**
 * Provider bootstrap.
 *
 * Imports every provider descriptor, registers them with the registry, and
 * installs the mock/demo fallbacks, and registers the live adapters shipped
 * in the current release.
 *
 * Services call initializeProviders() on entry; it is idempotent and safe
 * across dev hot-reloads.
 */

import type { ProviderDescriptor } from "@/lib/providers/types";
import { getRegistry } from "@/lib/providers/registry";
import { geminiDescriptor } from "./gemini";
import { geminiProvider } from "./gemini/adapter";
import { aimlapiDescriptor } from "./aimlapi";
import { aimlapiProvider } from "./aimlapi/adapter";
import { bazaarlinkDescriptor } from "./bazaarlink";
import { bazaarlinkProvider } from "./bazaarlink/adapter";
import { alphaVantageDescriptor } from "./alphavantage";
import { alphaVantageProvider } from "./alphavantage/adapter";
import { finnhubDescriptor } from "./finnhub";
import { finnhubProvider } from "./finnhub/adapter";
import { newsApiDescriptor } from "./newsapi";
import { newsApiProvider } from "./newsapi/adapter";
import { rssDescriptor } from "./rss";
import { rssProvider } from "./rss/adapter";
import { tavilyDescriptor } from "./tavily";
import { tavilySearchProvider } from "./tavily/adapter";
import { mockMarketProvider } from "./mock/market-data";
import { mockNewsProvider } from "./mock/news";

export const PROVIDER_DESCRIPTORS: ProviderDescriptor[] = [
  // AI providers.
  geminiDescriptor,
  aimlapiDescriptor,
  bazaarlinkDescriptor,
  // Market data.
  alphaVantageDescriptor,
  finnhubDescriptor,
  // News.
  newsApiDescriptor,
  rssDescriptor,
  tavilyDescriptor,
];

const globalRef = globalThis as { __finsightProvidersReady?: boolean };

export function initializeProviders(): void {
  if (globalRef.__finsightProvidersReady) return;
  const registry = getRegistry();
  for (const descriptor of PROVIDER_DESCRIPTORS) {
    registry.registerDescriptor(descriptor);
  }
  // Spec §23 fallback chain: live providers → demo data → clear
  // "unavailable" message. The mock adapter is never presented as a
  // real API; its payload carries isMock = true end-to-end.
  registry.registerFallbacks({
    market: mockMarketProvider,
    news: mockNewsProvider,
  });
  // Live market-data adapters.
  registry.registerMarketAdapter(finnhubProvider);
  registry.registerMarketAdapter(alphaVantageProvider);
  // Prefer configured providers in this order; the AI router falls through
  // when a key, model, quota, or upstream request fails.
  registry.registerAIAdapter(geminiProvider);
  registry.registerAIAdapter(aimlapiProvider);
  registry.registerAIAdapter(bazaarlinkProvider);
  // Prefer configured NewsAPI; public RSS remains the zero-key fallback.
  registry.registerNewsAdapter(newsApiProvider);
  registry.registerNewsAdapter(rssProvider);
  registry.registerSearchAdapter(tavilySearchProvider);
  globalRef.__finsightProvidersReady = true;
}
