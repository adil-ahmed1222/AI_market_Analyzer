export type AssetKind = "stock" | "crypto" | "industry";

export interface MarketMetrics {
  price: number | null;
  change: number | null;
  changePercent: number | null;
  marketCap: number | null;
  volume: number | null;
  revenue: number | null;
  peRatio: number | null;
  high52: number | null;
  low52: number | null;
  eps: number | null;
  dividendYield: number | null;
  currency?: string;
}

export interface CompanyOverview {
  name: string;
  symbol: string;
  description: string;
  sector: string;
  industry: string;
  country?: string;
  exchange?: string;
  ceo?: string;
  employees?: number | null;
}

export interface MarketDebugInfo {
  resolvedSymbol: string;
  resolvedName: string;
  providerUsed: string;
  apiStatus: Record<string, "ok" | "missing" | "error" | "skipped">;
  responseStatus: Record<string, string>;
  rateLimitStatus: Record<string, string>;
  errors: string[];
}

export interface PricePoint {
  date: string;
  close: number;
  volume?: number;
}

export interface NewsItem {
  title: string;
  description: string;
  source: string;
  url: string;
  publishedAt: string;
  sentiment?: "positive" | "neutral" | "negative";
  score?: number;
}

export interface SentimentBreakdown {
  positive: number;
  neutral: number;
  negative: number;
  score: number; // -1..1
  confidence: number; // 0..100
}

export interface SwotAnalysis {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface Competitor {
  name: string;
  symbol?: string;
  positioning: string;
  strength: number; // 0..100
}

export interface AiReport {
  executiveSummary: string;
  swot: SwotAnalysis;
  competitors: Competitor[];
  risks: string[];
  industryOutlook: string;
  trendAnalysis: string;
  futureForecast: string;
  recommendation: {
    stance: "Bullish" | "Bearish" | "Neutral";
    rationale: string;
    targetHorizon: string;
  };
}

export interface ResearchReport {
  id: string;
  query: string;
  kind: AssetKind;
  createdAt: string;
  company: CompanyOverview;
  metrics: MarketMetrics;
  priceHistory: PricePoint[];
  news: NewsItem[];
  sentiment: SentimentBreakdown;
  ai: AiReport;
  warnings: string[];
  debug?: MarketDebugInfo;
}

export interface ApiStatus {
  groq: "ok" | "missing" | "error";
  alphaVantage: "ok" | "missing" | "error";
  yahooFinance: "ok" | "missing" | "error";
  finnhub: "ok" | "missing" | "error";
  polygon: "ok" | "missing" | "error";
  newsApi: "ok" | "missing" | "error";
}