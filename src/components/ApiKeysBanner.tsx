import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { getApiStatus } from "@/lib/research.functions";
import type { ApiStatus } from "@/lib/types";

const LABELS: Record<keyof ApiStatus, { label: string; hint: string }> = {
  groq: { label: "Groq (AI reports)", hint: "GROQ_API_KEY" },
  alphaVantage: { label: "Alpha Vantage (fundamentals)", hint: "ALPHA_VANTAGE_API_KEY" },
  yahooFinance: { label: "Yahoo Finance (price chart)", hint: "no key — quote API often blocked" },
  finnhub: { label: "Finnhub (fundamentals + news)", hint: "FINNHUB_API_KEY" },
  polygon: { label: "Polygon.io (fundamentals)", hint: "POLYGON_API_KEY" },
  newsApi: { label: "NewsAPI (headlines)", hint: "NEWSAPI_KEY" },
};

export function ApiKeysBanner() {
  const loadStatus = useServerFn(getApiStatus);
  const [status, setStatus] = useState<ApiStatus | null>(null);

  useEffect(() => {
    void loadStatus().then(setStatus).catch(() => setStatus(null));
  }, [loadStatus]);

  if (!status) return null;

  const missing = (Object.keys(LABELS) as Array<keyof ApiStatus>).filter((k) => {
    if (k === "yahooFinance") return false;
    return status[k] === "missing";
  });

  const hasFundamentals =
    status.alphaVantage === "ok" || status.finnhub === "ok" || status.polygon === "ok";
  const hasNews = status.newsApi === "ok" || status.finnhub === "ok";
  const allReady = status.groq === "ok" && hasFundamentals && hasNews;

  if (allReady) {
    return (
      <div className="mb-6 flex items-start gap-2 rounded-lg border border-[oklch(0.85_0.08_150)] bg-[oklch(0.97_0.04_150)] px-4 py-3 text-sm text-[oklch(0.32_0.1_150)]">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>All data providers are configured. Reports should include full metrics, news, and AI analysis.</span>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-lg border border-[oklch(0.85_0.1_75)] bg-[oklch(0.97_0.05_75)] px-4 py-3 text-sm text-[oklch(0.38_0.12_60)]">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">Some report data will show as unavailable until API keys are set.</p>
          <p className="mt-1 text-xs opacity-90">
            Copy <code className="rounded bg-white/60 px-1">.env.example</code> to{" "}
            <code className="rounded bg-white/60 px-1">.env.local</code> for local dev, or add the same variables in
            Vercel → Settings → Environment Variables, then redeploy.
          </p>
          <ul className="mt-2 space-y-1 text-xs">
            {missing.map((key) => (
              <li key={key}>
                <span className="font-semibold">{LABELS[key].label}</span> — set{" "}
                <code className="rounded bg-white/60 px-1">{LABELS[key].hint}</code>
              </li>
            ))}
            {!hasFundamentals && status.alphaVantage === "missing" && status.finnhub === "missing" && status.polygon === "missing" && (
              <li>At least one fundamentals provider (Alpha Vantage, Finnhub, or Polygon) is required for market cap, P/E, revenue, etc.</li>
            )}
            {!hasNews && (
              <li>News & sentiment need NEWSAPI_KEY or FINNHUB_API_KEY.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
