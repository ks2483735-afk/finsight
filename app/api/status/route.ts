import { ok, routeError } from "@/lib/api";
import { getDbStatus } from "@/lib/database/sqlite";
import { getKeyStatus, isProviderEnabled } from "@/lib/providers/config";
import { getRegistry } from "@/lib/providers/registry";
import { initializeProviders } from "@/providers";
import { APP_VERSION } from "@/lib/nav";

export const dynamic = "force-dynamic";

/** App health: database + provider configuration (no secrets exposed). */
export async function GET() {
  try {
    initializeProviders();
    const registry = getRegistry();
    const providers = registry.listDescriptors().map((descriptor) => ({
      id: descriptor.id,
      name: descriptor.name,
      kind: descriptor.kind,
      configured: getKeyStatus(descriptor).configured,
      enabled: isProviderEnabled(descriptor.id),
      adapterImplemented: descriptor.adapterImplemented,
    }));

    const liveMarketData = providers.some(
      (provider) => provider.kind === "market-data" && provider.adapterImplemented && provider.configured && provider.enabled,
    );
    const liveNews = providers.some(
      (provider) => provider.kind === "news" && provider.adapterImplemented && provider.configured && provider.enabled,
    );
    const liveAI = providers.some(
      (provider) => provider.kind === "ai" && provider.adapterImplemented && provider.configured && provider.enabled,
    );
    const liveSearch = providers.some(
      (provider) => provider.kind === "search" && provider.adapterImplemented && provider.configured && provider.enabled,
    );
    const mode = liveMarketData && liveNews ? "live" : liveMarketData || liveNews ? "mixed" : "demo";

    return ok({
      version: APP_VERSION,
      mode,
      database: getDbStatus(),
      providers,
      liveMarketData,
      liveNews,
      liveAI,
      liveSearch,
      asOf: new Date().toISOString(),
    });
  } catch (err) {
    return routeError(err);
  }
}
