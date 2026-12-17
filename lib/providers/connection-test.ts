import { getKeyStatus, isProviderEnabled, providerApiKey } from "@/lib/providers/config";
import { getRegistry } from "@/lib/providers/registry";
import { initializeProviders } from "@/providers";
import { testAlphaVantageConnection } from "@/providers/alphavantage/test";
import { testFinnhubConnection } from "@/providers/finnhub/test";

export interface TestResult {
ok: boolean;
requestSent: boolean;
message: string;
}

export async function buildTestResult(id: string): Promise<TestResult | null> {
  initializeProviders();
  const registry = getRegistry();
  const descriptor = registry.getDescriptor(id);
  if (!descriptor) return null;

  if (!isProviderEnabled(id)) {
    return {
      ok: false,
      requestSent: false,
      message: `${descriptor.name} is disabled. Enable it to use this provider.`,
    };
  }

  if (descriptor.envVar && !getKeyStatus(descriptor).configured) {
    return {
      ok: false,
      requestSent: false,
      message: `No key configured. Add your ${descriptor.name} API key first.`,
    };
  }

  if (!descriptor.adapterImplemented) {
    return {
      ok: false,
      requestSent: false,
      message: `${descriptor.name} does not have a live adapter yet. No request was sent.`,
    };
  }

  try {
    if (id === "alphavantage") {
      return { ok: true, requestSent: true, message: await testAlphaVantageConnection() };
    }
    if (id === "finnhub") {
      return { ok: true, requestSent: true, message: await testFinnhubConnection() };
    }
    if (id === "newsapi") {
      const stories = await registry.listNewsAdapters().find((adapter) => adapter.id === id)?.getStories({ limit: 1 });
      if (!stories?.length) throw new Error("NewsAPI returned no usable headlines.");
      return { ok: true, requestSent: true, message: "Connection successful. NewsAPI returned a live headline." };
    }
    if (id === "rss-public") {
      const stories = await registry.listNewsAdapters().find((adapter) => adapter.id === id)?.getStories({ limit: 1 });
      if (!stories?.length) throw new Error("The public RSS feed returned no usable stories.");
      return { ok: true, requestSent: true, message: "Connection successful. A public RSS feed returned a live story." };
    }

    const searchAdapter = registry.listSearchAdapters().find((adapter) => adapter.id === id);
    if (searchAdapter) {
      await searchAdapter.testConnection();
      return { ok: true, requestSent: true, message: `Connection successful. ${descriptor.name} returned a web search response.` };
    }

    const aiAdapter = registry.listAIAdapters().find((adapter) => adapter.id === id);
    if (aiAdapter) {
      await aiAdapter.testConnection();
      return { ok: true, requestSent: true, message: `Connection successful. ${descriptor.name} returned an AI response.` };
    }

    return { ok: false, requestSent: false, message: `No connection test is available for ${descriptor.name}.` };
  } catch (error) {
    const key = providerApiKey(descriptor);
    let message = error instanceof Error ? error.message : "Connection test failed.";
    if (key) message = message.replaceAll(key, "[redacted]");
    message = message.replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{20,})\b/g, "[redacted]").slice(0, 300);
    return { ok: false, requestSent: true, message: `${descriptor.name} connection failed: ${message}` };
  }
}


