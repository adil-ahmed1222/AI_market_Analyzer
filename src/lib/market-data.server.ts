import type {
  CompanyOverview,
  MarketMetrics,
  NewsItem,
  PricePoint,
  SentimentBreakdown,
  AssetKind,
} from "./types";

const AV_BASE = "https://www.alphavantage.co/query";

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "None" || v === "-" || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};

async function avFetch(params: Record<string, string>): Promise<any> {
  const key = process.env.ALPHA_VANTAGE_API_KEY;
  if (!key) throw new Error("ALPHA_VANTAGE_API_KEY missing");
  const url = new URL(AV_BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("apikey", key);
  const res = await fetch(url.toString(), { headers: { "User-Agent": "OracleAnalytics/1.0" } });
  if (!res.ok) throw new Error(`Alpha Vantage HTTP ${res.status}`);
  const json = await res.json();
  if (json?.Note) throw new Error("Alpha Vantage rate limit reached");
  if (json?.Information) throw new Error(String(json.Information));
  return json;
}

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
};

const INDUSTRY_KEYWORDS = [
  "artificial intelligence",
  "ai",
  "electric vehicles",
  "ev",
  "semiconductors",
  "cloud computing",
  "cyber security",
  "cybersecurity",
  "renewable energy",
  "biotech",
  "fintech",
  "gaming",
  "robotics",
];

// Map industry themes to representative sector/thematic ETFs so we can pull
// real market metrics for "industry" queries the same way we do for stocks.
export const INDUSTRY_ETF_MAP: Record<string, { symbol: string; name: string }> = {
  "artificial intelligence": { symbol: "BOTZ", name: "Global X Robotics & AI ETF" },
  "ai": { symbol: "BOTZ", name: "Global X Robotics & AI ETF" },
  "electric vehicles": { symbol: "DRIV", name: "Global X Autonomous & EV ETF" },
  "ev": { symbol: "DRIV", name: "Global X Autonomous & EV ETF" },
  "semiconductors": { symbol: "SOXX", name: "iShares Semiconductor ETF" },
  "cloud computing": { symbol: "SKYY", name: "First Trust Cloud Computing ETF" },
  "cyber security": { symbol: "HACK", name: "ETFMG Prime Cyber Security ETF" },
  "cybersecurity": { symbol: "HACK", name: "ETFMG Prime Cyber Security ETF" },
  "renewable energy": { symbol: "ICLN", name: "iShares Global Clean Energy ETF" },
  "biotech": { symbol: "IBB", name: "iShares Biotechnology ETF" },
  "fintech": { symbol: "FINX", name: "Global X FinTech ETF" },
  "gaming": { symbol: "ESPO", name: "VanEck Video Gaming & eSports ETF" },
  "robotics": { symbol: "BOTZ", name: "Global X Robotics & AI ETF" },
};

export function classifyQuery(rawQuery: string): { kind: AssetKind; key: string; display: string } {
  const q = rawQuery.trim();
  const lower = q.toLowerCase();
  const crypto = CRYPTO_MAP[lower];
  if (crypto) return { kind: "crypto", key: crypto.symbol, display: crypto.name };
  if (INDUSTRY_KEYWORDS.includes(lower) || lower.split(/\s+/).length >= 2) {
    return { kind: "industry", key: lower, display: q };
  }
  return { kind: "stock", key: q.toUpperCase(), display: q.toUpperCase() };
}

export async function fetchCompanyOverview(symbol: string): Promise<{
  company: CompanyOverview;
  metrics: Partial<MarketMetrics>;
}> {
  try {
    const data = await avFetch({ function: "OVERVIEW", symbol });
    if (!data || !data.Symbol) {
      return {
        company: { name: symbol, symbol, description: "", sector: "Unknown", industry: "Unknown" },
        metrics: {},
      };
    }
    return {
      company: {
        name: data.Name ?? symbol,
        symbol: data.Symbol ?? symbol,
        description: data.Description ?? "",
        sector: data.Sector ?? "Unknown",
        industry: data.Industry ?? "Unknown",
        country: data.Country,
        exchange: data.Exchange,
      },
      metrics: {
        marketCap: num(data.MarketCapitalization),
        revenue: num(data.RevenueTTM),
        peRatio: num(data.PERatio),
        high52: num(data["52WeekHigh"]),
        low52: num(data["52WeekLow"]),
        currency: data.Currency,
      },
    };
  } catch (e) {
    return {
      company: { name: symbol, symbol, description: "", sector: "Unknown", industry: "Unknown" },
      metrics: {},
    };
  }
}

export async function fetchStockQuote(symbol: string): Promise<Partial<MarketMetrics>> {
  try {
    const data = await avFetch({ function: "GLOBAL_QUOTE", symbol });
    const q = data?.["Global Quote"] ?? {};
    return {
      price: num(q["05. price"]),
      change: num(q["09. change"]),
      changePercent: num((q["10. change percent"] ?? "").replace("%", "")),
      volume: num(q["06. volume"]),
    };
  } catch {
    return {};
  }
}

export async function fetchDailySeries(symbol: string): Promise<PricePoint[]> {
  try {
    const data = await avFetch({ function: "TIME_SERIES_DAILY", symbol, outputsize: "compact" });
    const series = data?.["Time Series (Daily)"];
    if (!series) return fetchStooqSeries(symbol);
    return Object.entries(series)
      .map(([date, v]: [string, any]) => ({
        date,
        close: num(v["4. close"]) ?? 0,
        volume: num(v["5. volume"]) ?? 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-60);
  } catch {
    return fetchStooqSeries(symbol);
  }
}

// Free, unlimited fallback (CSV). Used when Alpha Vantage is rate-limited.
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
      rows.push({
        date: cols[dateIdx],
        close,
        volume: volIdx >= 0 ? num(cols[volIdx]) ?? 0 : 0,
      });
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date)).slice(-60);
  } catch {
    return [];
  }
}

export async function fetchCryptoSeries(symbol: string): Promise<{
  metrics: Partial<MarketMetrics>;
  series: PricePoint[];
}> {
  try {
    const data = await avFetch({
      function: "DIGITAL_CURRENCY_DAILY",
      symbol,
      market: "USD",
    });
    const series = data?.["Time Series (Digital Currency Daily)"];
    if (!series) return { metrics: {}, series: [] };
    const points: PricePoint[] = Object.entries(series)
      .map(([date, v]: [string, any]) => ({
        date,
        close: num(v["4. close"] ?? v["4a. close (USD)"]) ?? 0,
        volume: num(v["5. volume"]) ?? 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-90);
    const latest = points[points.length - 1];
    const prev = points[points.length - 2];
    const high52 = Math.max(...points.map((p) => p.close));
    const low52 = Math.min(...points.map((p) => p.close));
    return {
      series: points,
      metrics: {
        price: latest?.close ?? null,
        change: latest && prev ? latest.close - prev.close : null,
        changePercent:
          latest && prev ? ((latest.close - prev.close) / prev.close) * 100 : null,
        volume: latest?.volume ?? null,
        high52,
        low52,
        currency: "USD",
      },
    };
  } catch {
    return { metrics: {}, series: [] };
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

export function analyzeSentiment(items: NewsItem[]): {
  items: NewsItem[];
  breakdown: SentimentBreakdown;
} {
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
  const score = (pos - neg) / total;
  const confidence = Math.min(100, Math.round(((pos + neg) / total) * 100));
  return {
    items: scored,
    breakdown: { positive: pos, neutral: neu, negative: neg, score, confidence },
  };
}

export type { CompanyOverview, MarketMetrics, NewsItem, PricePoint };