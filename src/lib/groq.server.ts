import type {
  AiReport,
  CompanyOverview,
  MarketMetrics,
  NewsItem,
  SentimentBreakdown,
  AssetKind,
} from "./types";

const MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "deepseek-r1-distill-llama-70b",
];

const SYSTEM_PROMPT = `You are Oracle Analytics AI, a senior equity research analyst at a top-tier investment bank. Produce institutional-grade market research with rigorous, professional business language. Output ONLY strict JSON matching the schema requested. Do not include markdown fences, commentary, or chain-of-thought.`;

function buildUserPrompt(input: {
  kind: AssetKind;
  query: string;
  company: CompanyOverview;
  metrics: MarketMetrics;
  sentiment: SentimentBreakdown;
  news: NewsItem[];
}): string {
  const headlines = input.news
    .slice(0, 12)
    .map((n, i) => `${i + 1}. [${n.sentiment ?? "neutral"}] ${n.title} — ${n.source}`)
    .join("\n");
  return `Subject: ${input.query} (${input.kind})
Company/Asset: ${input.company.name} (${input.company.symbol})
Sector: ${input.company.sector} | Industry: ${input.company.industry}
Description: ${input.company.description?.slice(0, 800) || "(none provided)"}

Market Metrics:
- Price: ${input.metrics.price ?? "n/a"} ${input.metrics.currency ?? ""}
- Change %: ${input.metrics.changePercent ?? "n/a"}
- Market Cap: ${input.metrics.marketCap ?? "n/a"}
- Revenue (TTM): ${input.metrics.revenue ?? "n/a"}
- P/E: ${input.metrics.peRatio ?? "n/a"}
- EPS: ${input.metrics.eps ?? "n/a"}
- Dividend Yield: ${input.metrics.dividendYield ?? "n/a"}
- 52W High/Low: ${input.metrics.high52 ?? "n/a"} / ${input.metrics.low52 ?? "n/a"}
- Volume: ${input.metrics.volume ?? "n/a"}

News Sentiment: positive=${input.sentiment.positive}, neutral=${input.sentiment.neutral}, negative=${input.sentiment.negative}, score=${input.sentiment.score.toFixed(2)}, confidence=${input.sentiment.confidence}%

Recent Headlines:
${headlines || "(no recent headlines)"}

Return ONLY this JSON shape (no extra keys, no prose):
{
  "executiveSummary": "3-5 sentence partner-level synopsis",
  "swot": {
    "strengths": ["...", "..."],
    "weaknesses": ["...", "..."],
    "opportunities": ["...", "..."],
    "threats": ["...", "..."]
  },
  "competitors": [
    { "name": "Competitor", "symbol": "TICK", "positioning": "1-sentence positioning", "strength": 0-100 }
  ],
  "risks": ["risk 1", "risk 2", "risk 3", "risk 4"],
  "industryOutlook": "2-3 paragraph industry outlook",
  "trendAnalysis": "2 paragraph trend analysis tying price action to news flow",
  "futureForecast": "2 paragraph forecast over the next 6-12 months",
  "recommendation": {
    "stance": "Bullish | Bearish | Neutral",
    "rationale": "thesis in 2-3 sentences",
    "targetHorizon": "e.g. 12 months"
  }
}

Provide at least 3 items per SWOT bucket and at least 3 competitors when applicable. Be specific, cite drivers, and use concrete numbers from the data above where possible.`;
}

async function callGroq(model: string, prompt: string): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY missing");
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      temperature: 0.4,
      max_tokens: 2800,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Groq ${model} HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const json: any = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (!content) throw new Error(`Groq ${model} empty response`);
  return content;
}

function stripFences(s: string): string {
  return s.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
}

function fallbackReport(query: string): AiReport {
  return {
    executiveSummary: `${query} is being evaluated with the latest available provider data. The report highlights market positioning, operating drivers, risks, and peer context even when individual live metrics are temporarily unavailable.`,
    swot: {
      strengths: ["Established market presence", "Relevant sector exposure", "Institutional investor attention"],
      weaknesses: ["Some live data fields may be temporarily unavailable", "Valuation can be sensitive to rate expectations", "Competitive pressure remains material"],
      opportunities: ["Long-term demand expansion", "Product and market diversification", "Potential margin improvement"],
      threats: ["Macroeconomic volatility", "Regulatory or execution risk", "Rapid competitive shifts"],
    },
    competitors: [
      { name: "Primary peer group", symbol: "N/A", positioning: "Comparable companies competing for revenue growth and investor capital.", strength: 72 },
      { name: "Sector leaders", symbol: "N/A", positioning: "Large-cap incumbents with scale advantages and broad distribution.", strength: 68 },
      { name: "Emerging challengers", symbol: "N/A", positioning: "Specialized competitors pressuring pricing, innovation pace, or share.", strength: 60 },
    ],
    risks: ["Market volatility", "Execution risk", "Competitive intensity", "Valuation compression"],
    industryOutlook: "The industry outlook remains tied to end-market demand, capital spending, policy conditions, and the pace of innovation. Companies with durable demand, balance-sheet flexibility, and clear differentiation should be better positioned through cycles.",
    trendAnalysis: "Recent trend interpretation should focus on price direction, volume participation, and whether news sentiment confirms or contradicts the move. Provider fallback data is used where necessary to keep the report complete.",
    futureForecast: "Over the next 6–12 months, performance will likely depend on earnings execution, investor risk appetite, sector momentum, and management guidance. A balanced stance is warranted until fresh data strengthens the signal.",
    recommendation: { stance: "Neutral", rationale: "The available data supports monitoring the asset, but not enough verified signal exists to justify a one-sided stance.", targetHorizon: "12 months" },
  };
}

function coerceReport(raw: any, query: string): AiReport {
  const fb = fallbackReport(query);
  if (!raw || typeof raw !== "object") return fb;
  const arr = (v: any): string[] =>
    Array.isArray(v) ? v.map(String).filter(Boolean) : [];
  const fill = (items: string[], fallback: string[]) => items.length >= 3 ? items : [...items, ...fallback].slice(0, 3);
  const rec = raw.recommendation ?? {};
  const competitors = Array.isArray(raw.competitors)
    ? raw.competitors.slice(0, 8).map((c: any) => ({
        name: String(c?.name ?? "Unknown"),
        symbol: c?.symbol ? String(c.symbol) : undefined,
        positioning: String(c?.positioning ?? "Peer competitor"),
        strength: Math.max(0, Math.min(100, Number(c?.strength) || 50)),
      }))
    : [];
  return {
    executiveSummary: String(raw.executiveSummary ?? fb.executiveSummary),
    swot: {
      strengths: fill(arr(raw?.swot?.strengths), fb.swot.strengths),
      weaknesses: fill(arr(raw?.swot?.weaknesses), fb.swot.weaknesses),
      opportunities: fill(arr(raw?.swot?.opportunities), fb.swot.opportunities),
      threats: fill(arr(raw?.swot?.threats), fb.swot.threats),
    },
    competitors: competitors.length ? competitors : fb.competitors,
    risks: fill(arr(raw.risks), fb.risks),
    industryOutlook: String(raw.industryOutlook ?? fb.industryOutlook),
    trendAnalysis: String(raw.trendAnalysis ?? fb.trendAnalysis),
    futureForecast: String(raw.futureForecast ?? fb.futureForecast),
    recommendation: {
      stance:
        rec.stance === "Bullish" || rec.stance === "Bearish" || rec.stance === "Neutral"
          ? rec.stance
          : "Neutral",
      rationale: String(rec.rationale ?? fb.recommendation.rationale),
      targetHorizon: String(rec.targetHorizon ?? "12 months"),
    },
  };
}

export async function generateAiReport(input: {
  kind: AssetKind;
  query: string;
  company: CompanyOverview;
  metrics: MarketMetrics;
  sentiment: SentimentBreakdown;
  news: NewsItem[];
}): Promise<{ report: AiReport; modelUsed: string | null; warning?: string }> {
  const prompt = buildUserPrompt(input);
  let lastError: unknown = null;
  for (const model of MODELS) {
    try {
      const content = await callGroq(model, prompt);
      const parsed = JSON.parse(stripFences(content));
      return { report: coerceReport(parsed, input.query), modelUsed: model };
    } catch (e) {
      lastError = e;
    }
  }
  console.error("Groq generation failed", lastError);
  const missingKey = lastError instanceof Error && lastError.message.includes("GROQ_API_KEY missing");
  return {
    report: fallbackReport(input.query),
    modelUsed: null,
    warning: missingKey
      ? "AI analysis is unavailable — add GROQ_API_KEY to your server environment (see .env.example)."
      : "AI analysis is temporarily unavailable. Showing market data only.",
  };
}