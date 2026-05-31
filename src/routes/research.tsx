import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AlertCircle, ArrowRight, Loader2, Search, Sparkles } from "lucide-react";

import { ApiKeysBanner } from "@/components/ApiKeysBanner";
import { AppShell } from "@/components/AppShell";
import { generateResearchReport } from "@/lib/research.functions";
import { saveReport } from "@/lib/storage";

export const Route = createFileRoute("/research")({
  ssr: false,
  validateSearch: z.object({ q: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "New Research — Oracle Analytics AI" },
      {
        name: "description",
        content:
          "Generate an AI market research report on any stock, cryptocurrency, or industry — complete with sentiment, SWOT, competitors, and forecasts.",
      },
      { property: "og:title", content: "Generate Market Research — Oracle Analytics AI" },
      {
        property: "og:description",
        content: "AI-powered research on any ticker, crypto, or industry theme.",
      },
    ],
  }),
  component: ResearchPage,
});

const SUGGESTIONS = [
  { label: "NVIDIA (NVDA)", value: "NVIDIA" },
  { label: "Tesla (TSLA)", value: "Tesla" },
  { label: "Apple (AAPL)", value: "Apple" },
  { label: "Microsoft (MSFT)", value: "Microsoft" },
  { label: "Amazon (AMZN)", value: "Amazon" },
  { label: "Meta Platforms (META)", value: "Meta" },
  { label: "Alphabet / Google (GOOGL)", value: "Google" },
  { label: "Bitcoin (BTC)", value: "Bitcoin" },
  { label: "Artificial Intelligence (BOTZ proxy)", value: "Artificial Intelligence" },
  { label: "Semiconductors (SOXX proxy)", value: "Semiconductors" },
  { label: "Electric Vehicles (DRIV proxy)", value: "Electric Vehicles" },
  { label: "Cloud Computing (SKYY proxy)", value: "Cloud Computing" },
];

const STEPS = [
  "Resolving Company...",
  "Fetching Market Data...",
  "Collecting Financial Metrics...",
  "Generating AI Analysis...",
  "Compiling your research report",
];

function ResearchPage() {
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const runReport = useServerFn(generateResearchReport);
  const [query, setQuery] = useState(q ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const filteredSuggestions = SUGGESTIONS.filter((s) => {
    const q = query.trim().toLowerCase();
    return q && (s.label.toLowerCase().includes(q) || s.value.toLowerCase().includes(q));
  }).slice(0, 6);

  useEffect(() => {
    if (q && !loading) {
      void run(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => {
      setStep((s) => (s < STEPS.length - 1 ? s + 1 : s));
    }, 1400);
    return () => clearInterval(id);
  }, [loading]);

  async function run(value: string) {
    setError(null);
    setLoading(true);
    setStep(0);
    try {
      const report = await runReport({ data: { query: value } });
      saveReport(report);
      navigate({ to: "/report/$id", params: { id: report.id } });
    } catch (e) {
      console.error(e);
      setError(
        "We couldn't complete the research right now. Please verify the symbol or try again in a moment.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" /> AI Market Research
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">What would you like to research?</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter a ticker, company, industry, or cryptocurrency. Oracle Analytics will fetch live data and generate a full research report.
        </p>

        <ApiKeysBanner />

        <form
          className="mt-6 flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const v = query.trim();
            if (v) void run(v);
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. NVIDIA, TSLA, Bitcoin, Artificial Intelligence"
              disabled={loading}
              className="h-12 w-full rounded-lg border border-input bg-background pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              aria-label="Research subject"
            />
            {filteredSuggestions.length > 0 && !loading && (
              <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
                {filteredSuggestions.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setQuery(s.value);
                      void run(s.value);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-secondary"
                  >
                    <span className="font-medium">{s.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {loading ? "Generating…" : "Generate Report"}
          </button>
        </form>

        <div className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Try a suggestion
          </h3>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.slice(0, 9).map((s) => (
              <button
                key={s.label}
                disabled={loading}
                onClick={() => {
                  setQuery(s.value);
                  void run(s.value);
                }}
                className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium transition hover:border-primary hover:text-primary disabled:opacity-60"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-8 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4" />
            <div>{error}</div>
          </div>
        )}

        {loading && (
          <div className="mt-10 rounded-xl border border-border bg-card p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary text-primary-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
              <div>
                <div className="text-sm font-semibold">Researching {query}…</div>
                <div className="text-xs text-muted-foreground">
                  This usually takes 8–20 seconds depending on data sources.
                </div>
              </div>
            </div>
            <ol className="space-y-2">
              {STEPS.map((label, i) => (
                <li
                  key={label}
                  className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${
                    i < step
                      ? "text-muted-foreground"
                      : i === step
                        ? "bg-secondary font-medium text-foreground"
                        : "text-muted-foreground/70"
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold ${
                      i < step
                        ? "bg-[color:var(--success)] text-white"
                        : i === step
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {i < step ? "✓" : i + 1}
                  </span>
                  {label}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </AppShell>
  );
}