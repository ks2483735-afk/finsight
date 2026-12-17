import { getSecret } from "@/lib/database/repos/settings";
import type { Company, Fundamentals, HistoryRange, MarketDataProvider, PricePoint, Quote, QuoteBatch } from "@/lib/market-data/types";
import { envKey } from "@/lib/providers/config";
import { fetchWithTimeout } from "@/lib/providers/fetch-with-timeout";

const BASE_URL = "https://www.alphavantage.co/query";

const INDIAN_SYMBOLS = new Set([
  "RELIANCE","TCS","INFY","HDFCBANK","ICICIBANK","ITC","SBIN",
  "TATAMOTORS","HINDUNILVR","BAJFINANCE","NIFTYBEES",
]);

type AlphaQuote = Record<string, string>;

function apiKey(): string {
  const key = envKey({
    id: "alphavantage", name: "Alpha Vantage", kind: "market-data",
    envVar: "ALPHA_VANTAGE_API_KEY", docsUrl: "", keyUrl: "",
    adapterImplemented: true, plannedIn: "v0.2", description: "",
  }) ?? getSecret("ALPHA_VANTAGE_API_KEY");
  if (!key) throw new Error("Alpha Vantage API key is not configured.");
  return key;
}

async function request(symbol: string): Promise<AlphaQuote> {
  const url = new URL(BASE_URL);
  url.searchParams.set("function", "GLOBAL_QUOTE");
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("apikey", apiKey());

  const response = await fetchWithTimeout(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Alpha Vantage HTTP ${response.status}`);
  const json = (await response.json()) as {
    "Global Quote"?: AlphaQuote;
    Note?: string;
    Information?: string;
    "Error Message"?: string;
  };

  if (json["Error Message"] || json.Note || json.Information) {
    throw new Error(json["Error Message"] || json.Note || json.Information);
  }

  const quote = json["Global Quote"];
  if (!quote || !quote["05. price"]) {
    throw new Error(`Alpha Vantage returned no quote for ${symbol}`);
  }
  return quote;
}

function alphaSymbol(symbol: string): string {
  return INDIAN_SYMBOLS.has(symbol) ? `${symbol}.BSE` : symbol;
}

function normalize(input: string, quote: AlphaQuote): Quote {
  const symbol = input.toUpperCase();
  const price = Number(quote["05. price"]);
  const change = Number(quote["09. change"] ?? 0);
  const changePercent = Number(String(quote["10. change percent"] ?? "0").replace("%", ""));
  const tradingDay = quote["07. latest trading day"];
  const timestamp = tradingDay
    ? new Date(`${tradingDay}T00:00:00Z`).toISOString()
    : new Date().toISOString();
  const isIndia = INDIAN_SYMBOLS.has(symbol);

  return {
    symbol,
    name: symbol,
    exchange: isIndia ? "BSE" : "US",
    region: isIndia ? "IN" : "US",
    price,
    currency: isIndia ? "INR" : "USD",
    change,
    changePercent,
    timestamp,
    source: "alphavantage",
    isMock: false,
  };
}


async function history(symbol: string, _range: HistoryRange): Promise<PricePoint[]> {
  const url = new URL(BASE_URL);
  url.searchParams.set("function", "TIME_SERIES_DAILY");
  url.searchParams.set("symbol", alphaSymbol(symbol.toUpperCase()));
  url.searchParams.set("outputsize", "compact");
  url.searchParams.set("apikey", apiKey());

  const response = await fetchWithTimeout(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Alpha Vantage HTTP ${response.status}`);
  const json = (await response.json()) as Record<string, unknown>;
  if (json["Error Message"] || json.Note || json.Information) {
    throw new Error(String(json["Error Message"] || json.Note || json.Information));
  }
  const series = json["Time Series (Daily)"] as Record<string, Record<string, string>> | undefined;
  if (!series) throw new Error(`Alpha Vantage returned no history for ${symbol}`);
  const points = Object.entries(series)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({
      timestamp: new Date(`${date}T00:00:00Z`).toISOString(),
      price: Number(values["4. close"]),
    }))
    .filter((point) => Number.isFinite(point.price));
  const count = _range === "1D" ? 2 : _range === "1W" ? 5 : _range === "1M" ? 22 : 100;
  return points.slice(-count);
}

async function fundamentals(symbol: string): Promise<Fundamentals> {
  const normalized = symbol.trim().toUpperCase();
  const url = new URL(BASE_URL);
  url.searchParams.set("function", "OVERVIEW");
  url.searchParams.set("symbol", alphaSymbol(normalized));
  url.searchParams.set("apikey", apiKey());

  const response = await fetchWithTimeout(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Alpha Vantage HTTP ${response.status}`);
  const json = (await response.json()) as Record<string, string>;
  if (!json.Symbol || json.Note || json.Information || json["Error Message"]) {
    throw new Error(String(json["Error Message"] || json.Note || json.Information || `No fundamentals for ${normalized}`));
  }

  const number = (key: string) => {
    const value = Number(json[key]);
    return Number.isFinite(value) ? value : 0;
  };

  return {
    symbol: normalized,
    name: json.Name || normalized,
    marketCap: number("MarketCapitalization"),
    pe: number("PERatio"),
    ps: number("PriceToSalesRatioTTM"),
    pb: number("PriceToBookRatio"),
    eps: number("EPS"),
    revenue: number("RevenueTTM"),
    revenueGrowth: number("QuarterlyRevenueGrowthYOY"),
    epsGrowth: number("QuarterlyEarningsGrowthYOY"),
    roe: number("ReturnOnEquityTTM"),
    dividendYield: number("DividendYield"),
    debtToEquity: number("DebtToEquity"),
    week52High: number("52WeekHigh"),
    week52Low: number("52WeekLow"),
    currency: INDIAN_SYMBOLS.has(normalized) ? "INR" : "USD",
    source: "alphavantage",
    isMock: false,
  };
}

export const alphaVantageProvider: MarketDataProvider = {
  id: "alphavantage",
  label: "Alpha Vantage",
  isMock: false,

  async getQuotes(symbols: string[]): Promise<QuoteBatch> {
    if (!symbols.length) return { quotes: [], missing: [] };
    const normalized = symbols.map((s) => s.trim().toUpperCase()).filter(Boolean);
    const quotes: Quote[] = [];
    const missing: string[] = [];

    // A small concurrency of two reduces latency for mixed-provider lookups
    // without launching a large burst against a quota-limited free API.
    for (let i = 0; i < normalized.length; i += 2) {
      const batch = normalized.slice(i, i + 2);
      const results = await Promise.all(
        batch.map(async (symbol) => {
          try {
            return { symbol, quote: normalize(symbol, await request(alphaSymbol(symbol))) };
          } catch {
            return { symbol, quote: null };
          }
        }),
      );
      for (const result of results) {
        if (result.quote) quotes.push(result.quote);
        else missing.push(result.symbol);
      }
    }

    if (!quotes.length) throw new Error("Alpha Vantage returned no usable quotes.");
    return { quotes, missing };
  },

  async getAllQuotes(): Promise<Quote[]> {
    // Bulk universe support is intentionally deferred until we have a
    // provider endpoint that can serve it without exhausting BYOK quotas.
    throw new Error("Alpha Vantage bulk universe is not enabled yet.");
  },

  async getIndices(): Promise<Quote[]> {
    throw new Error("Alpha Vantage index adapter is not enabled yet.");
  },

  async getCompanies(): Promise<Company[]> {
    throw new Error("Alpha Vantage company adapter is not enabled yet.");
  },

  getFundamentals: fundamentals,
  getHistory: history,
};
