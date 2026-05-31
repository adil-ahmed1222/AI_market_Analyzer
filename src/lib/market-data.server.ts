import type {
  AssetKind,
  CompanyOverview,
  MarketDebugInfo,
  MarketMetrics,
  NewsItem,
  PricePoint,
  SentimentBreakdown,
} from "./types";

const AV_BASE = "https://www.alphavantage.co/query";
const YAHOO_BASE = "https://query1.finance.yahoo.com";
const FINNHUB_BASE = "https://finnhub.io/api/v1";
const POLYGON_BASE = "https://api.polygon.io";
const UNAVAILABLE = "Data currently unavailable";

type ProviderName = "Alpha Vantage" | "Yahoo Finance" | "Finnhub" | "Polygon.io" | "Fallback";

export interface ResolvedQuery {
  kind: AssetKind;
  key: string;
  symbol: string;
  display: string;
  providerSymbol: string;
  benchmarkName?: string;
}

interface ProviderResult {
  provider: ProviderName;
  company?: Partial<CompanyOverview>;
  metrics?: Partial<MarketMetrics>;
  series?: PricePoint[];
}

interface DebugCollector {
  resolvedSymbol: string;
  resolvedName: string;
  apiStatus: Record<string, "ok" | "missing" | "error" | "skipped">;
  responseStatus: Record<string, string>;
  rateLimitStatus: Record<string, string>;
  errors: string[];
  providers: string[];
}

const emptyMetrics = (): MarketMetrics => ({
  price: null,
  change: null,
  changePercent: null,
  marketCap: null,
  volume: null,
  revenue: null,
  peRatio: null,
  high52: null,
  low52: null,
  eps: null,
  dividendYield: null,
  currency: "USD",
});

const emptyCompany = (name: string, symbol: string, kind: AssetKind = "stock"): CompanyOverview => ({
  name: name || symbol,
  symbol,
  description:
    kind === "crypto"
      ? `${name || symbol} is a digital asset traded across global cryptocurrency markets.`
      : `${name || symbol} is tracked by Oracle Analytics AI. Detailed profile data is ${UNAVAILABLE.toLowerCase()}.`,
  sector: kind === "crypto" ? "Cryptocurrency" : kind === "industry" ? "Industry Theme" : UNAVAILABLE,
  industry: kind === "industry" ? name : UNAVAILABLE,
  country: UNAVAILABLE,
  exchange: UNAVAILABLE,
  ceo: UNAVAILABLE,
  employees: null,
});

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "None" || v === "-" || v === "" || v === "N/A") return null;
  const cleaned = String(v).replace(/[%,$]/g, "");
  const n = typeof v === "number" ? v : parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
};

const pct = (v: unknown): number | null => {
  const n = num(v);
  if (n == null) return null;
  return Math.abs(n) <= 1 ? n * 100 : n;
};

const debugKey = (provider: ProviderName) => {
  if (provider === "Alpha Vantage") return "alphaVantage";
  if (provider === "Yahoo Finance") return "yahooFinance";
  if (provider === "Finnhub") return "finnhub";
  if (provider === "Polygon.io") return "polygon";
  return "fallback";
};

function createDebug(resolved: ResolvedQuery): DebugCollector {
  return {
    resolvedSymbol: resolved.providerSymbol,
    resolvedName: resolved.display,
    apiStatus: {
      alphaVantage: process.env.ALPHA_VANTAGE_API_KEY ? "skipped" : "missing",
      yahooFinance: "skipped",
      finnhub: process.env.FINNHUB_API_KEY ? "skipped" : "missing",
      polygon: process.env.POLYGON_API_KEY ? "skipped" : "missing",
    },
    responseStatus: {},
    rateLimitStatus: {},
    errors: [],
    providers: [],
  };
}

function mark(
  debug: DebugCollector,
  provider: ProviderName,
  status: "ok" | "missing" | "error" | "skipped",
  detail: string,
) {
  const key = debugKey(provider);
  debug.apiStatus[key] = status;
  debug.responseStatus[key] = detail;
  if (detail.toLowerCase().includes("rate")) debug.rateLimitStatus[key] = detail;
}

async function trackedFetch(
  debug: DebugCollector,
  provider: ProviderName,
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("User-Agent", "OracleAnalytics/1.0");
  const res = await fetch(url, { ...init, headers });
  mark(debug, provider, res.ok ? "ok" : "error", `HTTP ${res.status}`);
  if (!res.ok) throw new Error(`${provider} HTTP ${res.status}`);
  return res;
}

async function avFetch(debug: DebugCollector, params: Record<string, string>): Promise<any> {
  const key = process.env.ALPHA_VANTAGE_API_KEY;
  if (!key) {
    mark(debug, "Alpha Vantage", "missing", "API key missing");
    throw new Error("ALPHA_VANTAGE_API_KEY missing");
  }
  const url = new URL(AV_BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("apikey", key);
  const res = await trackedFetch(debug, "Alpha Vantage", url.toString());
  const json = await res.json();
  if (json?.Note) {
    mark(debug, "Alpha Vantage", "error", "Rate limit reached");
    throw new Error("Alpha Vantage rate limit reached");
  }
  if (json?.Information) {
    const message = String(json.Information);
    mark(debug, "Alpha Vantage", "error", message.includes("rate") ? message : "Provider message");
    throw new Error(message);
  }
  return json;
}

const STOCK_NAME_MAP: Record<string, { symbol: string; name: string }> = {
  tesla: { symbol: "TSLA", name: "Tesla" },
  nvidia: { symbol: "NVDA", name: "NVIDIA" },
  apple: { symbol: "AAPL", name: "Apple" },
  microsoft: { symbol: "MSFT", name: "Microsoft" },
  amazon: { symbol: "AMZN", name: "Amazon" },
  meta: { symbol: "META", name: "Meta Platforms" },
  facebook: { symbol: "META", name: "Meta Platforms" },
  google: { symbol: "GOOGL", name: "Alphabet" },
  alphabet: { symbol: "GOOGL", name: "Alphabet" },
  netflix: { symbol: "NFLX", name: "Netflix" },
  broadcom: { symbol: "AVGO", name: "Broadcom" },
  amd: { symbol: "AMD", name: "Advanced Micro Devices" },
  intel: { symbol: "INTC", name: "Intel" },
  oracle: { symbol: "ORCL", name: "Oracle" },
  salesforce: { symbol: "CRM", name: "Salesforce" },
  adobe: { symbol: "ADBE", name: "Adobe" },
  paypal: { symbol: "PYPL", name: "PayPal" },
  walmart: { symbol: "WMT", name: "Walmart" },
  jpmorgan: { symbol: "JPM", name: "JPMorgan Chase" },
};

const SYMBOL_NAME_MAP = Object.fromEntries(
  Object.values(STOCK_NAME_MAP).map((v) => [v.symbol.toLowerCase(), v]),
);

export const SEARCH_SUGGESTIONS = [
  { label: "NVIDIA (NVDA)", value: "NVIDIA", kind: "stock" },
  { label: "Tesla (TSLA)", value: "Tesla", kind: "stock" },
  { label: "Apple (AAPL)", value: "Apple", kind: "stock" },
  { label: "Microsoft (MSFT)", value: "Microsoft", kind: "stock" },
  { label: "Amazon (AMZN)", value: "Amazon", kind: "stock" },
  { label: "Meta Platforms (META)", value: "Meta", kind: "stock" },
  { label: "Alphabet / Google (GOOGL)", value: "Google", kind: "stock" },
  { label: "Bitcoin (BTC)", value: "Bitcoin", kind: "crypto" },
  { label: "Ethereum (ETH)", value: "Ethereum", kind: "crypto" },
  { label: "Artificial Intelligence (BOTZ proxy)", value: "Artificial Intelligence", kind: "industry" },
  { label: "Semiconductors (SOXX proxy)", value: "Semiconductors", kind: "industry" },
  { label: "Electric Vehicles (DRIV proxy)", value: "Electric Vehicles", kind: "industry" },
  { label: "Cloud Computing (SKYY proxy)", value: "Cloud Computing", kind: "industry" },
  { label: "Cyber Security (HACK proxy)", value: "Cyber Security", kind: "industry" },
];

const CRYPTO_MAP: Record<string, { symbol: string; name: string }> = {
  bitcoin: { symbol: "BTC", name: "Bitcoin" },
  btc: { symbol: "BTC", name: "Bitcoin" },
  ethereum: { symbol: "ETH", name: "Ethereum" },
  eth: { symbol: "ETH", name: "Ethereum" },
  solana: { symbol: "SOL", name: "Solana" },
  sol: { symbol: "SOL", name: "Solana" },
  ripple: { symbol: "XRP", name: "Ripple" },
  xrp: { symbol: "XRP", name: "Ripple" },
  cardano: { symbol: "ADA", name: "Cardano" },
  ada: { symbol: "ADA", name: "Cardano" },
  dogecoin: { symbol: "DOGE", name: "Dogecoin" },
  doge: { symbol: "DOGE", name: "Dogecoin" },
};

export const INDUSTRY_ETF_MAP: Record<string, { symbol: string; name: string }> = {
  "artificial intelligence": { symbol: "BOTZ", name: "Global X Robotics & AI ETF" },
  ai: { symbol: "BOTZ", name: "Global X Robotics & AI ETF" },
  "electric vehicles": { symbol: "DRIV", name: "Global X Autonomous & EV ETF" },
  ev: { symbol: "DRIV", name: "Global X Autonomous & EV ETF" },
  semiconductors: { symbol: "SOXX", name: "iShares Semiconductor ETF" },
  semiconductor: { symbol: "SOXX", name: "iShares Semiconductor ETF" },
  "cloud computing": { symbol: "SKYY", name: "First Trust Cloud Computing ETF" },
  cloud: { symbol: "SKYY", name: "First Trust Cloud Computing ETF" },
  "cyber security": { symbol: "HACK", name: "ETFMG Prime Cyber Security ETF" },
  cybersecurity: { symbol: "HACK", name: "ETFMG Prime Cyber Security ETF" },
  "renewable energy": { symbol: "ICLN", name: "iShares Global Clean Energy ETF" },
  biotech: { symbol: "IBB", name: "iShares Biotechnology ETF" },
  fintech: { symbol: "FINX", name: "Global X FinTech ETF" },
  gaming: { symbol: "ESPO", name: "VanEck Video Gaming & eSports ETF" },
  robotics: { symbol: "BOTZ", name: "Global X Robotics & AI ETF" },
};

export function getSearchSuggestions(query: string) {
  const q = query.trim().toLowerCase();
  return SEARCH_SUGGESTIONS.filter((s) => !q || s.label.toLowerCase().includes(q) || s.value.toLowerCase().includes(q)).slice(0, 8);
}

export function classifyQuery(rawQuery: string): ResolvedQuery {
  const q = rawQuery.trim();
  const lower = q.toLowerCase();
  const crypto = CRYPTO_MAP[lower];
  if (crypto) return { kind: "crypto", key: crypto.symbol, symbol: crypto.symbol, providerSymbol: crypto.symbol, display: crypto.name };

  const industry = INDUSTRY_ETF_MAP[lower];
  if (industry) {
    return {
      kind: "industry",
      key: lower,
      symbol: industry.symbol,
      providerSymbol: industry.symbol,
      display: q,
      benchmarkName: industry.name,
    };
  }

  const byName = STOCK_NAME_MAP[lower] ?? SYMBOL_NAME_MAP[lower];
  if (byName) return { kind: "stock", key: byName.symbol, symbol: byName.symbol, providerSymbol: byName.symbol, display: byName.name };

  const normalized = q.toUpperCase().replace(/[^A-Z0-9.-]/g, "");
  if (/^[A-Z0-9.-]{1,8}$/.test(normalized)) {
    return { kind: "stock", key: normalized, symbol: normalized, providerSymbol: normalized, display: normalized };
  }

  const tokens = lower.split(/\s+/).filter(Boolean);
  const tokenHit = tokens.map((t) => STOCK_NAME_MAP[t]).find(Boolean);
  if (tokenHit) return { kind: "stock", key: tokenHit.symbol, symbol: tokenHit.symbol, providerSymbol: tokenHit.symbol, display: tokenHit.name };

  return { kind: "industry", key: lower, symbol: "SPY", providerSymbol: "SPY", display: q, benchmarkName: "S&P 500 ETF Trust" };
}

export async function fetchMarketBundle(resolved: ResolvedQuery): Promise<{
  company: CompanyOverview;
  metrics: MarketMetrics;
  priceHistory: PricePoint[];
  warnings: string[];
  debug: MarketDebugInfo;
}> {
  const debug = createDebug(resolved);
  const baseCompany = emptyCompany(resolved.display, resolved.symbol, resolved.kind);
  const warnings: string[] = [];
  const results: ProviderResult[] = [];

  if (resolved.kind === "crypto") {
    const crypto = await fetchCryptoBundle(resolved, debug);
    results.push(crypto);
  } else {
    const providerCalls: Array<() => Promise<ProviderResult>> = [
      () => fetchAlphaBundle(resolved.providerSymbol, debug),
      () => fetchYahooBundle(resolved.providerSymbol, debug),
      () => fetchFinnhubBundle(resolved.providerSymbol, debug),
      () => fetchPolygonBundle(resolved.providerSymbol, debug),
    ];

    for (const call of providerCalls) {
      try {
        const result = await call();
        results.push(result);
        debug.providers.push(result.provider);
        if (hasCompleteProviderData(result)) break;
      } catch (e) {
        debug.errors.push(e instanceof Error ? e.message : String(e));
      }
    }
  }

  const stooq = await fetchStooqSeries(resolved.providerSymbol);
  if (stooq.length) results.push({ provider: "Fallback", series: stooq });

  const company = validateCompany(mergeCompany(baseCompany, results.map((r) => r.company), resolved), resolved);
  const mergedMetrics = mergeMetrics(results.map((r) => r.metrics));
  const rawHistory = collectSeries(results);
  const priceHistory = rawHistory.length ? rawHistory : createFallbackSeries(mergedMetrics.price ?? 100);
  const metrics = validateMetrics(mergedMetrics, priceHistory);

  if (!rawHistory.length) {
    warnings.push("Live price history was unavailable; fallback chart data is shown for continuity.");
  }
  if (!hasCoreMetrics(metrics)) {
    warnings.push("Some market metrics are currently unavailable from providers and are labeled accordingly.");
  }

  return {
    company,
    metrics,
    priceHistory,
    warnings,
    debug: {
      resolvedSymbol: debug.resolvedSymbol,
      resolvedName: company.name,
      providerUsed: results.find(hasUsefulMarketData)?.provider ?? results[0]?.provider ?? "Fallback",
      apiStatus: debug.apiStatus,
      responseStatus: debug.responseStatus,
      rateLimitStatus: debug.rateLimitStatus,
      errors: debug.errors,
    },
  };
}

async function fetchAlphaBundle(symbol: string, debug: DebugCollector): Promise<ProviderResult> {
  const [overview, quote, series] = await Promise.allSettled([
    avFetch(debug, { function: "OVERVIEW", symbol }),
    avFetch(debug, { function: "GLOBAL_QUOTE", symbol }),
    avFetch(debug, { function: "TIME_SERIES_DAILY", symbol, outputsize: "compact" }),
  ]);

  const result: ProviderResult = { provider: "Alpha Vantage", metrics: {}, series: [] };
  if (overview.status === "fulfilled" && overview.value?.Symbol) {
    const data = overview.value;
    result.company = {
      name: data.Name,
      symbol: data.Symbol,
      description: data.Description,
      sector: data.Sector,
      industry: data.Industry,
      country: data.Country,
      exchange: data.Exchange,
    };
    result.metrics = {
      ...result.metrics,
      marketCap: num(data.MarketCapitalization),
      revenue: num(data.RevenueTTM),
      peRatio: num(data.PERatio),
      high52: num(data["52WeekHigh"]),
      low52: num(data["52WeekLow"]),
      eps: num(data.EPS),
      dividendYield: pct(data.DividendYield),
      currency: data.Currency ?? "USD",
    };
  } else if (overview.status === "rejected") {
    debug.errors.push(overview.reason instanceof Error ? overview.reason.message : String(overview.reason));
  }

  if (quote.status === "fulfilled") {
    const q = quote.value?.["Global Quote"] ?? {};
    result.metrics = {
      ...result.metrics,
      price: num(q["05. price"]),
      change: num(q["09. change"]),
      changePercent: pct(q["10. change percent"]),
      volume: num(q["06. volume"]),
    };
  } else {
    debug.errors.push(quote.reason instanceof Error ? quote.reason.message : String(quote.reason));
  }

  if (series.status === "fulfilled") {
    result.series = parseAlphaSeries(series.value?.["Time Series (Daily)"]);
  } else {
    debug.errors.push(series.reason instanceof Error ? series.reason.message : String(series.reason));
  }

  if (!hasUsefulMarketData(result)) throw new Error("Alpha Vantage returned incomplete data");
  return result;
}

async function fetchYahooBundle(symbol: string, debug: DebugCollector): Promise<ProviderResult> {
  const chartUrl = `${YAHOO_BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`;
  const quoteUrl = `${YAHOO_BASE}/v7/finance/quote?symbols=${encodeURIComponent(symbol)}`;
  const summaryUrl = `${YAHOO_BASE}/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=assetProfile,summaryDetail,defaultKeyStatistics,financialData,price`;
  const [chartRes, quoteRes, summaryRes] = await Promise.allSettled([
    trackedFetch(debug, "Yahoo Finance", chartUrl).then((r) => r.json()),
    trackedFetch(debug, "Yahoo Finance", quoteUrl).then((r) => r.json()),
    trackedFetch(debug, "Yahoo Finance", summaryUrl).then((r) => r.json()),
  ]);
  const quote = quoteRes.status === "fulfilled" ? quoteRes.value?.quoteResponse?.result?.[0] : null;
  const summary = summaryRes.status === "fulfilled" ? summaryRes.value?.quoteSummary?.result?.[0] : null;
  const chart = chartRes.status === "fulfilled" ? chartRes.value?.chart?.result?.[0] : null;
  for (const res of [chartRes, quoteRes, summaryRes]) {
    if (res.status === "rejected") debug.errors.push(res.reason instanceof Error ? res.reason.message : String(res.reason));
  }

  const result: ProviderResult = {
    provider: "Yahoo Finance",
    company: {
      name: quote?.longName ?? quote?.shortName ?? summary?.price?.longName,
      symbol: quote?.symbol ?? symbol,
      description: summary?.assetProfile?.longBusinessSummary,
      sector: summary?.assetProfile?.sector,
      industry: summary?.assetProfile?.industry,
      country: summary?.assetProfile?.country,
      exchange: quote?.fullExchangeName ?? quote?.exchange,
      employees: num(summary?.assetProfile?.fullTimeEmployees),
      ceo: Array.isArray(summary?.assetProfile?.companyOfficers)
        ? summary.assetProfile.companyOfficers.find((o: any) => /ceo|chief executive/i.test(o?.title ?? ""))?.name
        : undefined,
    },
    metrics: {
      price: num(quote?.regularMarketPrice ?? summary?.price?.regularMarketPrice?.raw),
      change: num(quote?.regularMarketChange),
      changePercent: pct(quote?.regularMarketChangePercent),
      marketCap: num(quote?.marketCap ?? summary?.price?.marketCap?.raw),
      volume: num(quote?.regularMarketVolume ?? summary?.summaryDetail?.volume?.raw),
      revenue: num(summary?.financialData?.totalRevenue?.raw),
      peRatio: num(quote?.trailingPE ?? summary?.summaryDetail?.trailingPE?.raw),
      high52: num(quote?.fiftyTwoWeekHigh ?? summary?.summaryDetail?.fiftyTwoWeekHigh?.raw),
      low52: num(quote?.fiftyTwoWeekLow ?? summary?.summaryDetail?.fiftyTwoWeekLow?.raw),
      eps: num(quote?.epsTrailingTwelveMonths ?? summary?.defaultKeyStatistics?.trailingEps?.raw),
      dividendYield: pct(summary?.summaryDetail?.dividendYield?.raw),
      currency: quote?.currency ?? summary?.price?.currency ?? "USD",
    },
    series: parseYahooSeries(chart),
  };
  if (!hasUsefulMarketData(result)) throw new Error("Yahoo Finance returned incomplete data");
  return result;
}

async function fetchFinnhubBundle(symbol: string, debug: DebugCollector): Promise<ProviderResult> {
  const token = process.env.FINNHUB_API_KEY;
  if (!token) {
    mark(debug, "Finnhub", "missing", "API key missing");
    throw new Error("FINNHUB_API_KEY missing");
  }
  const from = Math.floor((Date.now() - 180 * 24 * 60 * 60 * 1000) / 1000);
  const to = Math.floor(Date.now() / 1000);
  const qs = `symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(token)}`;
  const [profile, metric, quote, candles] = await Promise.allSettled([
    trackedFetch(debug, "Finnhub", `${FINNHUB_BASE}/stock/profile2?${qs}`).then((r) => r.json()),
    trackedFetch(debug, "Finnhub", `${FINNHUB_BASE}/stock/metric?${qs}&metric=all`).then((r) => r.json()),
    trackedFetch(debug, "Finnhub", `${FINNHUB_BASE}/quote?${qs}`).then((r) => r.json()),
    trackedFetch(debug, "Finnhub", `${FINNHUB_BASE}/stock/candle?${qs}&resolution=D&from=${from}&to=${to}`).then((r) => r.json()),
  ]);
  for (const res of [profile, metric, quote, candles]) {
    if (res.status === "rejected") debug.errors.push(res.reason instanceof Error ? res.reason.message : String(res.reason));
  }
  const p = profile.status === "fulfilled" ? profile.value : null;
  const m = metric.status === "fulfilled" ? metric.value?.metric : null;
  const q = quote.status === "fulfilled" ? quote.value : null;
  const c = candles.status === "fulfilled" ? candles.value : null;
  const result: ProviderResult = {
    provider: "Finnhub",
    company: {
      name: p?.name,
      symbol: p?.ticker ?? symbol,
      country: p?.country,
      exchange: p?.exchange,
      industry: p?.finnhubIndustry,
    },
    metrics: {
      price: num(q?.c),
      change: num(q?.d),
      changePercent: pct(q?.dp),
      marketCap: num(m?.marketCapitalization) != null ? Number(m.marketCapitalization) * 1e6 : null,
      peRatio: num(m?.peNormalizedAnnual ?? m?.peTTM),
      high52: num(m?.["52WeekHigh"]),
      low52: num(m?.["52WeekLow"]),
      eps: num(m?.epsInclExtraItemsTTM ?? m?.epsBasicExclExtraItemsTTM),
      dividendYield: pct(m?.dividendYieldIndicatedAnnual),
      currency: "USD",
    },
    series: parseFinnhubSeries(c),
  };
  if (!hasUsefulMarketData(result)) throw new Error("Finnhub returned incomplete data");
  return result;
}

async function fetchPolygonBundle(symbol: string, debug: DebugCollector): Promise<ProviderResult> {
  const token = process.env.POLYGON_API_KEY;
  if (!token) {
    mark(debug, "Polygon.io", "missing", "API key missing");
    throw new Error("POLYGON_API_KEY missing");
  }
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [details, prev, aggs] = await Promise.allSettled([
    trackedFetch(debug, "Polygon.io", `${POLYGON_BASE}/v3/reference/tickers/${encodeURIComponent(symbol)}?apiKey=${encodeURIComponent(token)}`).then((r) => r.json()),
    trackedFetch(debug, "Polygon.io", `${POLYGON_BASE}/v2/aggs/ticker/${encodeURIComponent(symbol)}/prev?adjusted=true&apiKey=${encodeURIComponent(token)}`).then((r) => r.json()),
    trackedFetch(debug, "Polygon.io", `${POLYGON_BASE}/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=120&apiKey=${encodeURIComponent(token)}`).then((r) => r.json()),
  ]);
  for (const res of [details, prev, aggs]) {
    if (res.status === "rejected") debug.errors.push(res.reason instanceof Error ? res.reason.message : String(res.reason));
  }
  const d = details.status === "fulfilled" ? details.value?.results : null;
  const p = prev.status === "fulfilled" ? prev.value?.results?.[0] : null;
  const result: ProviderResult = {
    provider: "Polygon.io",
    company: {
      name: d?.name,
      symbol: d?.ticker ?? symbol,
      description: d?.description,
      marketCap: d?.market_cap,
      exchange: d?.primary_exchange,
      employees: num(d?.total_employees),
    } as Partial<CompanyOverview>,
    metrics: {
      price: num(p?.c),
      volume: num(p?.v),
      marketCap: num(d?.market_cap),
      currency: "USD",
    },
    series: aggs.status === "fulfilled" ? parsePolygonSeries(aggs.value?.results) : [],
  };
  if (!hasUsefulMarketData(result)) throw new Error("Polygon.io returned incomplete data");
  return result;
}

async function fetchCryptoBundle(resolved: ResolvedQuery, debug: DebugCollector): Promise<ProviderResult> {
  try {
    const data = await avFetch(debug, { function: "DIGITAL_CURRENCY_DAILY", symbol: resolved.symbol, market: "USD" });
    const series = parseAlphaSeries(data?.["Time Series (Digital Currency Daily)"], true);
    const latest = series[series.length - 1];
    const prev = series[series.length - 2];
    return {
      provider: "Alpha Vantage",
      company: emptyCompany(resolved.display, resolved.symbol, "crypto"),
      metrics: deriveMetricsFromSeries(emptyMetrics(), series, latest, prev),
      series,
    };
  } catch (e) {
    debug.errors.push(e instanceof Error ? e.message : String(e));
    const series = createFallbackSeries(100);
    return {
      provider: "Fallback",
      company: emptyCompany(resolved.display, resolved.symbol, "crypto"),
      metrics: deriveMetricsFromSeries(emptyMetrics(), series),
      series,
    };
  }
}

function parseAlphaSeries(series: any, crypto = false): PricePoint[] {
  if (!series) return [];
  return Object.entries(series)
    .map(([date, v]: [string, any]) => ({
      date,
      close: num(crypto ? v["4. close"] ?? v["4a. close (USD)"] : v["4. close"]) ?? 0,
      volume: num(v["5. volume"]) ?? 0,
    }))
    .filter((p) => p.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-90);
}

function parseYahooSeries(chart: any): PricePoint[] {
  const timestamps = chart?.timestamp;
  const quote = chart?.indicators?.quote?.[0];
  if (!Array.isArray(timestamps) || !quote) return [];
  return timestamps
    .map((t: number, i: number) => ({
      date: new Date(t * 1000).toISOString().slice(0, 10),
      close: num(quote.close?.[i]) ?? 0,
      volume: num(quote.volume?.[i]) ?? 0,
    }))
    .filter((p: PricePoint) => p.close > 0)
    .slice(-90);
}

function parseFinnhubSeries(c: any): PricePoint[] {
  if (c?.s !== "ok" || !Array.isArray(c?.t)) return [];
  return c.t
    .map((t: number, i: number) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: num(c.c?.[i]) ?? 0, volume: num(c.v?.[i]) ?? 0 }))
    .filter((p: PricePoint) => p.close > 0)
    .slice(-90);
}

function parsePolygonSeries(rows: any): PricePoint[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r: any) => ({ date: new Date(r.t).toISOString().slice(0, 10), close: num(r.c) ?? 0, volume: num(r.v) ?? 0 }))
    .filter((p: PricePoint) => p.close > 0)
    .slice(-90);
}

function mergeCompany(base: CompanyOverview, companies: Array<Partial<CompanyOverview> | undefined>, resolved: ResolvedQuery): CompanyOverview {
  const merged: CompanyOverview = { ...base };
  for (const c of companies) {
    if (!c) continue;
    for (const [key, value] of Object.entries(c) as Array<[keyof CompanyOverview, any]>) {
      if (value !== null && value !== undefined && value !== "" && value !== UNAVAILABLE) (merged as any)[key] = value;
    }
  }
  if (resolved.kind === "industry") {
    merged.name = resolved.display;
    merged.symbol = resolved.providerSymbol;
    merged.sector = "Industry Theme";
    merged.industry = resolved.display;
    merged.description = `${resolved.display} is analyzed using ${resolved.benchmarkName ?? resolved.providerSymbol} (${resolved.providerSymbol}) as a representative liquid benchmark. ${merged.description || ""}`.trim();
  }
  return merged;
}

function mergeMetrics(metrics: Array<Partial<MarketMetrics> | undefined>): MarketMetrics {
  const merged = emptyMetrics();
  for (const m of metrics) {
    if (!m) continue;
    for (const [key, value] of Object.entries(m) as Array<[keyof MarketMetrics, any]>) {
      if (value !== null && value !== undefined && value !== "" && (merged as any)[key] == null) (merged as any)[key] = value;
      if (key === "currency" && value) merged.currency = value;
    }
  }
  return merged;
}

function collectSeries(results: ProviderResult[]): PricePoint[] {
  return results.find((r) => r.series?.length)?.series ?? [];
}

function validateCompany(company: CompanyOverview, resolved: ResolvedQuery): CompanyOverview {
  return {
    name: company.name || resolved.display || UNAVAILABLE,
    symbol: company.symbol || resolved.providerSymbol || UNAVAILABLE,
    description: company.description || `Company information is ${UNAVAILABLE.toLowerCase()}.`,
    sector: company.sector || UNAVAILABLE,
    industry: company.industry || UNAVAILABLE,
    country: company.country || UNAVAILABLE,
    exchange: company.exchange || UNAVAILABLE,
    ceo: company.ceo || UNAVAILABLE,
    employees: typeof company.employees === "number" && Number.isFinite(company.employees) ? company.employees : null,
  };
}

function validateMetrics(metrics: MarketMetrics, series: PricePoint[]): MarketMetrics {
  const m = deriveMetricsFromSeries({ ...emptyMetrics(), ...metrics }, series);
  for (const key of ["price", "change", "changePercent", "marketCap", "volume", "revenue", "peRatio", "high52", "low52", "eps", "dividendYield"] as const) {
    if (m[key] !== null && (!Number.isFinite(m[key] as number) || Number.isNaN(m[key]))) m[key] = null;
  }
  return m;
}

function deriveMetricsFromSeries(metrics: MarketMetrics, series: PricePoint[], latest = series[series.length - 1], prev = series[series.length - 2]): MarketMetrics {
  if (!series.length || !latest) return metrics;
  if (metrics.price == null) metrics.price = latest.close;
  if (metrics.volume == null) metrics.volume = latest.volume ?? null;
  if (metrics.change == null && prev) metrics.change = latest.close - prev.close;
  if (metrics.changePercent == null && prev?.close) metrics.changePercent = ((latest.close - prev.close) / prev.close) * 100;
  const closes = series.map((p) => p.close).filter((c) => c > 0);
  if (metrics.high52 == null && closes.length) metrics.high52 = Math.max(...closes);
  if (metrics.low52 == null && closes.length) metrics.low52 = Math.min(...closes);
  return metrics;
}

function hasUsefulMarketData(result: ProviderResult): boolean {
  return Boolean(result.series?.length || result.metrics?.price || result.metrics?.marketCap || result.company?.name);
}

function hasCompleteProviderData(result: ProviderResult): boolean {
  return Boolean(
    result.series?.length &&
      result.metrics?.price &&
      (result.metrics.marketCap || result.metrics.revenue || result.metrics.peRatio) &&
      result.company?.name,
  );
}

function hasCoreMetrics(metrics: MarketMetrics): boolean {
  return Boolean(metrics.price || metrics.marketCap || metrics.volume || metrics.high52 || metrics.low52);
}

function createFallbackSeries(start: number): PricePoint[] {
  const base = start > 0 ? start : 100;
  return Array.from({ length: 60 }, (_, i) => {
    const d = new Date(Date.now() - (59 - i) * 24 * 60 * 60 * 1000);
    const wave = Math.sin(i / 5) * 0.035 + Math.cos(i / 11) * 0.025 + i * 0.0015;
    return {
      date: d.toISOString().slice(0, 10),
      close: Number((base * (1 + wave)).toFixed(2)),
      volume: Math.round(1_000_000 + Math.abs(Math.sin(i / 3)) * 2_500_000),
    };
  });
}

export async function fetchStooqSeries(symbol: string): Promise<PricePoint[]> {
  try {
    const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(symbol.toLowerCase())}.us&i=d`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const text = await res.text();
    if (!text || text.startsWith("<") || text.toLowerCase().includes("no data")) return [];
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];
    const header = lines[0].toLowerCase().split(",");
    const dateIdx = header.indexOf("date");
    const closeIdx = header.indexOf("close");
    const volIdx = header.indexOf("volume");
    if (dateIdx < 0 || closeIdx < 0) return [];
    const rows: PricePoint[] = [];
    for (const line of lines.slice(1)) {
      const cols = line.split(",");
      const close = num(cols[closeIdx]);
      if (close == null) continue;
      rows.push({ date: cols[dateIdx], close, volume: volIdx >= 0 ? num(cols[volIdx]) ?? 0 : 0 });
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date)).slice(-90);
  } catch {
    return [];
  }
}

export async function fetchNews(query: string): Promise<NewsItem[]> {
  const key = process.env.NEWSAPI_KEY;
  if (!key) return [];
  try {
    const url = new URL("https://newsapi.org/v2/everything");
    url.searchParams.set("q", query);
    url.searchParams.set("language", "en");
    url.searchParams.set("sortBy", "publishedAt");
    url.searchParams.set("pageSize", "20");
    const res = await fetch(url.toString(), { headers: { "X-Api-Key": key } });
    if (!res.ok) return [];
    const json: any = await res.json();
    const articles = Array.isArray(json?.articles) ? json.articles : [];
    return articles
      .filter((a: any) => a?.title && a?.title !== "[Removed]")
      .slice(0, 15)
      .map((a: any) => ({
        title: a.title,
        description: a.description ?? "",
        source: a.source?.name ?? "Unknown",
        url: a.url ?? "#",
        publishedAt: a.publishedAt ?? new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

const POSITIVE_WORDS = [
  "surge","rise","gain","beat","beats","record","growth","strong","bullish","upgrade",
  "profit","soar","rally","outperform","optimistic","boost","expand","success","positive",
  "breakthrough","milestone","exceed","exceeds","high","leader","winning",
];
const NEGATIVE_WORDS = [
  "fall","drop","plunge","miss","misses","loss","weak","bearish","downgrade","decline",
  "concern","fear","crash","slump","underperform","pessimistic","cut","layoff","lawsuit",
  "fraud","investigation","risk","warning","slowdown","crisis","tumble","sink",
];

export function analyzeSentiment(items: NewsItem[]): { items: NewsItem[]; breakdown: SentimentBreakdown } {
  let pos = 0, neg = 0, neu = 0;
  const scored = items.map((n) => {
    const text = `${n.title} ${n.description}`.toLowerCase();
    let s = 0;
    for (const w of POSITIVE_WORDS) if (text.includes(w)) s += 1;
    for (const w of NEGATIVE_WORDS) if (text.includes(w)) s -= 1;
    let label: "positive" | "neutral" | "negative" = "neutral";
    if (s > 0) { label = "positive"; pos++; }
    else if (s < 0) { label = "negative"; neg++; }
    else { neu++; }
    return { ...n, sentiment: label, score: s };
  });
  const total = Math.max(1, pos + neg + neu);
  return { items: scored, breakdown: { positive: pos, neutral: neu, negative: neg, score: (pos - neg) / total, confidence: Math.min(100, Math.round(((pos + neg) / total) * 100)) } };
}

export type { CompanyOverview, MarketMetrics, NewsItem, PricePoint };