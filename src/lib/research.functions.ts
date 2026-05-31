import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  analyzeSentiment,
  classifyQuery,
  fetchMarketBundle,
  fetchNews,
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
    const cls = classifyQuery(data.query);
    const id = `${cls.kind}-${cls.symbol}-${Date.now()}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const market = await fetchMarketBundle(cls);
    const company = market.company;
    const metrics = market.metrics;
    const priceHistory = market.priceHistory;
    warnings.push(...market.warnings);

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
      debug: market.debug,
    };
  });