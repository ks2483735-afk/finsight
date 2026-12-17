import { fail, ok, routeError } from "@/lib/api";
import { runResearch } from "@/lib/ai/router";

export const dynamic = "force-dynamic";

/**
 * GET /api/research?q=why%20is%20nvda%20up
 *
 * Returns evidence collected through internal services and a separate AI
 * interpretation when an enabled provider is configured.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 300);
    if (!q) return fail("Missing query parameter: q", 400);

    const result = await runResearch(q);
    return ok(result);
  } catch (err) {
    return routeError(err);
  }
}
