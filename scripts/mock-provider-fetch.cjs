/* Test-only upstream fixtures. Loaded only by test:providers through NODE_OPTIONS. */
const originalFetch = globalThis.fetch.bind(globalThis);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function bodyOf(init) {
  try {
    return typeof init?.body === "string" ? JSON.parse(init.body) : {};
  } catch {
    return {};
  }
}

function hasFallbackMarker(value) {
  return JSON.stringify(value).includes("__fallback__");
}

globalThis.fetch = async (input, init = {}) => {
  let url;
  try {
    url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  } catch {
    return originalFetch(input, init);
  }

  if (url.hostname === "finnhub.io") {
    if (url.pathname.endsWith("/quote")) {
      return json({ c: 192.75, d: 2.25, dp: 1.18, t: 1797510000 });
    }
    if (url.pathname.endsWith("/stock/metric")) {
      return json({ metric: { marketCapitalization: 1250000, peBasicExclExtraTTM: 25, roeTTM: 18, "52WeekHigh": 220, "52WeekLow": 140 } });
    }
    if (url.pathname.endsWith("/stock/candle")) {
      return json({ s: "ok", c: [180, 184, 187], t: [1796900000, 1797000000, 1797100000], o: [178, 181, 185], h: [182, 186, 190], l: [176, 180, 183], v: [100, 120, 110] });
    }
    return json({});
  }

  if (url.hostname === "www.alphavantage.co") {
    const fn = url.searchParams.get("function");
    if (fn === "GLOBAL_QUOTE") {
      return json({ "Global Quote": { "01. symbol": url.searchParams.get("symbol"), "05. price": "192.75", "09. change": "2.25", "10. change percent": "1.18%", "07. latest trading day": "2026-12-16" } });
    }
    if (fn === "OVERVIEW") {
      return json({ Symbol: url.searchParams.get("symbol"), Name: "Mock Company", MarketCapitalization: "1250000000", PERatio: "25", EPS: "7.71" });
    }
    if (fn === "TIME_SERIES_DAILY") {
      return json({ "Time Series (Daily)": { "2026-12-16": { "1. open": "191", "2. high": "194", "3. low": "190", "4. close": "192.75", "5. volume": "100000" }, "2026-12-15": { "1. open": "188", "2. high": "192", "3. low": "187", "4. close": "190.5", "5. volume": "90000" } } });
    }
    return json({});
  }

  if (url.hostname === "newsapi.org") {
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    if (url.searchParams.has("apiKey") || !headers.get("X-Api-Key")) {
      return json({ status: "error", code: "missingApiKey", message: "Use the X-Api-Key header." }, 401);
    }
    return json({ status: "ok", articles: [{ title: "FinSight market provider integration update", description: "A test fixture headline used only by provider contract checks.", url: "https://news.example.test/finsight-market-update", source: { name: "FinSight Test Wire" }, publishedAt: "2026-12-16T12:00:00Z" }] });
  }

  if (url.hostname === "news.google.com") {
    const xml = "<rss><channel><item><title>FinSight public RSS integration check</title><description>Test fixture feed item.</description><link>https://rss.example.test/finsight-story</link><pubDate>Wed, 16 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>";
    return new Response(xml, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
  }

  if (url.hostname === "generativelanguage.googleapis.com") {
    const payload = bodyOf(init);
    if (hasFallbackMarker(payload)) return json({ error: { message: "Mock Gemini fallback check." } }, 503);
    const text = JSON.stringify({ answer: "Mock Gemini analysis based only on the supplied FinSight evidence.", citations: ["news-ref-0-0", "untrusted-reference"] });
    return json({ candidates: [{ content: { parts: [{ text }] } }] });
  }

  if (url.hostname === "api.aimlapi.com" || url.hostname === "api.bazaarlink.ai") {
    const payload = bodyOf(init);
    const text = JSON.stringify({ answer: `Mock analysis from ${url.hostname === "api.aimlapi.com" ? "AIMLAPI" : "BazaarLink"}.`, citations: ["news-ref-0-0", "untrusted-reference"] });
    return json({ choices: [{ message: { content: text } }] });
  }

  if (url.hostname === "api.tavily.com" && url.pathname === "/search") {
    return json({ results: [{ title: "FinSight test web result", url: "https://web.example.test/market-research", content: "Mocked Tavily search content for the submitted query.", score: 0.93, published_date: "2026-12-16" }] });
  }

  return originalFetch(input, init);
};
