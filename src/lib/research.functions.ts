import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  analyzeSentiment,
  classifyQuery,
  fetchCompanyOverview,
  fetchCryptoSeries,
  fetchDailySeries,
  fetchNews,
  fetchStockQuote,
  INDUSTRY_ETF_MAP,
} from "./market-data.server";
import { generateAiReport } from "./groq.server";
import type { ApiStatus, MarketMetrics, ResearchReport } from "./types";

export const getApiStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<ApiStatus> => ({
    groq: process.env.GROQ_API_KEY ? "ok" : "missing",
    alphaVantage: process.env.ALPHA_VANTAGE_API_KEY ? "ok" : "missing",
    newsApi: process.env.NEWSAPI_KEY ? "ok" : "missing",
  }),
);

export const generateResearchReport = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      query: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data }): Promise<ResearchReport> => {
    const warnings: string[] = [];
    const cls = classifyQuery(data.query);
    const id = `${cls.kind}-${cls.key}-${Date.now()}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");

    let company = {
      name: cls.display,
      symbol: cls.key,
      description: "",
      sector: cls.kind === "crypto" ? "Cryptocurrency" : cls.kind === "industry" ? "Industry Theme" : "Unknown",
      industry: cls.kind === "industry" ? cls.display : "Unknown",
    };
    let metrics: MarketMetrics = {
      price: null, change: null, changePercent: null,
      marketCap: null, volume: null, revenue: null,
      peRatio: null, high52: null, low52: null,
    };
    let priceHistory: ResearchReport["priceHistory"] = [];

    if (cls.kind === "stock") {
      const [overview, quote, series] = await Promise.all([
        fetchCompanyOverview(cls.key),
        fetchStockQuote(cls.key),
        fetchDailySeries(cls.key),
      ]);
      company = overview.company;
      metrics = { ...metrics, ...overview.metrics, ...quote };
      priceHistory = series;
      if (!series.length) warnings.push("Price history unavailable (rate limit or unknown symbol).");
    } else if (cls.kind === "crypto") {
      const { metrics: cm, series } = await fetchCryptoSeries(cls.key);
      metrics = { ...metrics, ...cm };
      priceHistory = series;
      company.description = `${cls.display} (${cls.key}) is a leading digital asset traded across global cryptocurrency exchanges.`;
    } else {
      // Industry: pull real metrics from a representative thematic ETF.
      const etf = INDUSTRY_ETF_MAP[cls.key] ?? { symbol: "SPY", name: "S&P 500 (proxy)" };
      const [overview, quote, series] = await Promise.all([
        fetchCompanyOverview(etf.symbol),
        fetchStockQuote(etf.symbol),
        fetchDailySeries(etf.symbol),
      ]);
      metrics = { ...metrics, ...overview.metrics, ...quote };
      priceHistory = series;
      company = {
        name: cls.display,
        symbol: etf.symbol,
        description:
          (overview.company.description ? overview.company.description + "\n\n" : "") +
          `${cls.display} is a fast-evolving market theme. Metrics shown are derived from ${etf.name} (${etf.symbol}) as a representative benchmark for this industry.`,
        sector: "Industry Theme",
        industry: cls.display,
      };
      if (!series.length) warnings.push("Industry benchmark data unavailable (rate limit).");
    }

    // Fallback: derive missing price/volume/52w metrics from price history.
    if (priceHistory.length) {
      const latest = priceHistory[priceHistory.length - 1];
      const prev = priceHistory[priceHistory.length - 2];
      if (metrics.price == null) metrics.price = latest.close;
      if (metrics.volume == null) metrics.volume = latest.volume ?? null;
      if (metrics.change == null && prev) metrics.change = latest.close - prev.close;
      if (metrics.changePercent == null && prev && prev.close)
        metrics.changePercent = ((latest.close - prev.close) / prev.close) * 100;
      const closes = priceHistory.map((p) => p.close).filter((c) => c > 0);
      if (metrics.high52 == null && closes.length) metrics.high52 = Math.max(...closes);
      if (metrics.low52 == null && closes.length) metrics.low52 = Math.min(...closes);
    }

    const news = await fetchNews(cls.display);
    if (!news.length) warnings.push("No recent news returned by news provider.");
    const { items: scoredNews, breakdown: sentiment } = analyzeSentiment(news);

    const { report: ai, warning } = await generateAiReport({
      kind: cls.kind,
      query: cls.display,
      company,
      metrics,
      sentiment,
      news: scoredNews,
    });
    if (warning) warnings.push(warning);

    return {
      id,
      query: cls.display,
      kind: cls.kind,
      createdAt: new Date().toISOString(),
      company,
      metrics,
      priceHistory,
      news: scoredNews,
      sentiment,
      ai,
      warnings,
    };
  });