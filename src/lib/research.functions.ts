import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  analyzeSentiment,
  fetchMarketBundle,
  fetchNews,
  resolveQuery,
} from "./market-data.server";
import { generateAiReport } from "./groq.server";
import type { ApiStatus, ResearchReport } from "./types";

export const getApiStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<ApiStatus> => ({
    groq: process.env.GROQ_API_KEY ? "ok" : "missing",
    alphaVantage: process.env.ALPHA_VANTAGE_API_KEY ? "ok" : "missing",
    yahooFinance: "ok",
    finnhub: process.env.FINNHUB_API_KEY ? "ok" : "missing",
    polygon: process.env.POLYGON_API_KEY ? "ok" : "missing",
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
    const cls = await resolveQuery(data.query);
    if (cls.kind === "industry" && cls.providerSymbol === "SPY" && cls.key === data.query.trim().toLowerCase()) {
      warnings.push(
        `Could not resolve "${data.query}" to a stock ticker — showing S&P 500 (SPY) proxy. Try a ticker symbol (e.g. TSLA, AAPL).`,
      );
    }
    const id = `${cls.kind}-${cls.symbol}-${Date.now()}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const market = await fetchMarketBundle(cls);
    const company = market.company;
    const metrics = market.metrics;
    const priceHistory = market.priceHistory;
    warnings.push(...market.warnings);

    const news = await fetchNews(company.name, cls.providerSymbol);
    if (!news.length) {
      warnings.push(
        process.env.NEWSAPI_KEY || process.env.FINNHUB_API_KEY
          ? "No recent news returned by news provider."
          : "News is unavailable — add NEWSAPI_KEY or FINNHUB_API_KEY to your server environment.",
      );
    }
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
      debug: market.debug,
    };
  });