import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const nextCli = join(root, "node_modules", "next", "dist", "bin", "next");
const fetchMock = join(root, "scripts", "mock-provider-fetch.cjs");
const tempRoot = await mkdtemp(join(tmpdir(), "finsight-provider-check-"));
const providerIds = ["gemini", "aimlapi", "bazaarlink", "alphavantage", "finnhub", "newsapi", "rss-public", "tavily-search"];
let app;
let appOutput = "";
let failures = 0;

function check(label, condition, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!condition) failures += 1;
}

function reservePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") return reject(new Error("Unable to reserve a local port."));
      const { port } = address;
      server.close((error) => error ? reject(error) : resolvePort(port));
    });
  });
}

async function requestJson(base, path, init) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function waitForApp(base) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (app.exitCode !== null) throw new Error(`FinSight server exited early. ${appOutput.slice(-3500)}`);
    try {
      const response = await fetch(`${base}/api/status`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return;
    } catch {
      // The first dev-server request compiles the status route.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 500));
  }
  throw new Error(`FinSight did not start in time. ${appOutput.slice(-3500)}`);
}

async function stopApp() {
  if (!app) return;
  if (app.exitCode === null) {
    app.kill("SIGTERM");
    await Promise.race([
      once(app, "exit").then(() => true),
      new Promise((resolveDelay) => setTimeout(() => resolveDelay(false), 7_000)),
    ]);
  }
  // Next may leave worker processes alive after its parent exits; stop only
  // the isolated server process tree before removing its temporary database.
  if (process.platform === "win32" && app.pid) {
    spawnSync("taskkill.exe", ["/PID", String(app.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  } else if (app.exitCode === null && app.pid) {
    try { process.kill(-app.pid, "SIGKILL"); } catch { /* The server may have exited between checks. */ }
  }
}

try {
  const port = await reservePort();
  const base = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    FINSIGHT_DB_PATH: join(tempRoot, "finsight.db"),
    GEMINI_API_KEY: "test-gemini-key",
    GEMINI_MODEL: "gemini-2.5-flash",
    AIMLAPI_API_KEY: "test-aimlapi-key",
    AIMLAPI_BASE_URL: "https://api.aimlapi.com/v1",
    AIMLAPI_MODEL: "google/gemini-2.5-flash",
    BAZAARLINK_API_KEY: "test-bazaarlink-key",
    BAZAARLINK_BASE_URL: "https://api.bazaarlink.ai/v1",
    BAZAARLINK_MODEL: "google/gemini-2.5-flash",
    ALPHA_VANTAGE_API_KEY: "test-alphavantage-key",
    FINNHUB_API_KEY: "test-finnhub-key",
    NEWSAPI_API_KEY: "test-newsapi-key",
    TAVILY_API_KEY: "test-tavily-key",
    // Node's NODE_OPTIONS parser treats backslashes as escapes on Windows.
    // Forward slashes preserve absolute drive paths, including those with spaces.
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require "${fetchMock.replaceAll("\\", "/")}"`].filter(Boolean).join(" "),
  };

  app = spawn(process.execPath, [nextCli, "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [app.stdout, app.stderr]) {
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => { appOutput = `${appOutput}${chunk}`.slice(-10_000); });
  }

  console.log("Starting isolated FinSight test server with mocked provider endpoints…");
  await waitForApp(base);

  const { response: providerResponse, data: providerPayload } = await requestJson(base, "/api/settings/providers");
  const providers = providerPayload.providers ?? [];
  check("provider settings load", providerResponse.ok);
  check("all providers are registered", providerIds.every((id) => providers.some((provider) => provider.id === id && provider.adapterImplemented)));
  check("provider API never returns key values", !providerIds.some((id) => JSON.stringify(providerPayload).includes(`test-${id}-key`)));

  for (const id of providerIds) {
    const { response, data } = await requestJson(base, "/api/settings/providers/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    check(`${id} authenticated connection test`, response.ok && data.ok && data.requestSent, data.message ?? "no response");
  }

  const { data: quotePayload } = await requestJson(base, "/api/market/quotes?symbols=MSFT");
  check("Finnhub serves market quotes", quotePayload.source?.providerId === "finnhub" && quotePayload.quotes?.length > 0);
  const { data: indexPayload } = await requestJson(base, "/api/market/indices");
  check("Finnhub serves supported indices", indexPayload.source?.providerId === "finnhub" && indexPayload.indices?.length > 0);
  const { data: fundamentalsPayload } = await requestJson(base, "/api/market/fundamentals?symbol=MSFT");
  check("Finnhub serves fundamentals", fundamentalsPayload.source?.providerId === "finnhub" && fundamentalsPayload.data?.symbol === "MSFT");
  const { data: historyPayload } = await requestJson(base, "/api/market/history?symbol=MSFT&range=1M");
  check(
    "Finnhub serves price history",
    historyPayload.source?.providerId === "finnhub" && historyPayload.points?.length > 1,
    JSON.stringify({ source: historyPayload.source?.providerId, points: historyPayload.points?.length, error: historyPayload.error }),
  );

  await requestJson(base, "/api/settings/providers", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "finnhub", enabled: false }),
  });
  const { data: alphaQuotePayload } = await requestJson(base, "/api/market/quotes?symbols=ORCL");
  check("Alpha Vantage serves market quotes", alphaQuotePayload.source?.providerId === "alphavantage" && alphaQuotePayload.quotes?.length > 0);
  const { data: alphaFundamentalsPayload } = await requestJson(base, "/api/market/fundamentals?symbol=ORCL");
  check("Alpha Vantage serves fundamentals", alphaFundamentalsPayload.source?.providerId === "alphavantage" && alphaFundamentalsPayload.data?.symbol === "ORCL");
  const { data: alphaHistoryPayload } = await requestJson(base, "/api/market/history?symbol=ORCL&range=1M");
  check(
    "Alpha Vantage serves price history",
    alphaHistoryPayload.source?.providerId === "alphavantage" && alphaHistoryPayload.points?.length > 1,
    JSON.stringify({ source: alphaHistoryPayload.source?.providerId, points: alphaHistoryPayload.points?.length, error: alphaHistoryPayload.error }),
  );

  const { data: newsPayload } = await requestJson(base, "/api/news?category=Markets&limit=3");
  check("NewsAPI serves live headlines", newsPayload.source?.providerId === "newsapi" && newsPayload.stories?.length > 0);
  await requestJson(base, "/api/settings/providers", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "newsapi", enabled: false }),
  });
  const { data: rssPayload } = await requestJson(base, "/api/news?category=India&limit=3");
  check("public RSS serves live headlines", rssPayload.source?.providerId === "rss-public" && rssPayload.stories?.length > 0);

  const { data: webPayload } = await requestJson(base, "/api/search?q=search&web=1");
  check("Tavily serves explicit web search", webPayload.webSource?.providerId === "tavily-search" && webPayload.webResults?.length > 0);
  check("search retains local page results", webPayload.pages?.some((page) => page.href === "/search"));

  await requestJson(base, "/api/settings/providers", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "newsapi", enabled: true }),
  });
  const { data: geminiResearch } = await requestJson(base, "/api/research?q=Why%20is%20NVDA%20down%20today");
  check("Gemini powers grounded research", geminiResearch.ai?.available && geminiResearch.ai?.providerId === "gemini");
  check("AI citations resolve to retrieved sources", geminiResearch.ai?.citations?.length === 1 && geminiResearch.ai.citations[0].url === "https://news.example.test/finsight-market-update");
  const { data: fallbackResearch } = await requestJson(base, "/api/research?q=__fallback__");
  check("AI router falls through after provider failure", fallbackResearch.ai?.available && fallbackResearch.ai?.providerId === "aimlapi");
  await requestJson(base, "/api/settings/providers", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "aimlapi", enabled: false }),
  });
  const { data: bazaarResearch } = await requestJson(base, "/api/research?q=__fallback__%20BazaarLink%20selected");
  check("BazaarLink powers research when selected", bazaarResearch.ai?.available && bazaarResearch.ai?.providerId === "bazaarlink", bazaarResearch.ai?.providerId ?? bazaarResearch.ai?.message);

  // Restore the isolated test providers before browser checks. Their keys are
  // fixture values and every upstream request is intercepted by the mock.
  for (const id of providerIds) {
    await requestJson(base, "/api/settings/providers", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, enabled: true }),
    });
  }

  console.log("Running the browser smoke suite against the isolated database…");
  const smoke = spawnSync(process.execPath, [join(root, "scripts", "smoke.mjs")], {
    cwd: root,
    env: { ...env, BASE_URL: base },
    encoding: "utf8",
    timeout: 300_000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (smoke.stdout) process.stdout.write(smoke.stdout);
  if (smoke.stderr) process.stderr.write(smoke.stderr);
  if (smoke.status !== 0) console.error(`Test server output: ${appOutput.slice(-2_500)}`);
  check("browser smoke suite", smoke.status === 0, smoke.error?.message ?? "");
} catch (error) {
  failures += 1;
  console.error(`FAIL  provider contract suite — ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await stopApp();
  await rm(tempRoot, { recursive: true, force: true });
}

console.log(failures === 0 ? "\nALL PROVIDER AND UI CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
