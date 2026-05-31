import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Bug,
  Download,
  FileSpreadsheet,
  FileText,
  FileType2,
  Newspaper,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { formatCurrency, formatDate, formatNumber, formatPercent } from "@/lib/format";
import { getReport, subscribe } from "@/lib/storage";
import type { ResearchReport } from "@/lib/types";

const PriceChart = lazy(() => import("@/components/charts/ReportCharts").then((m) => ({ default: m.PriceChart })));
const VolumeChart = lazy(() => import("@/components/charts/ReportCharts").then((m) => ({ default: m.VolumeChart })));
const SentimentChart = lazy(() => import("@/components/charts/ReportCharts").then((m) => ({ default: m.SentimentChart })));
const RevenueChart = lazy(() => import("@/components/charts/ReportCharts").then((m) => ({ default: m.RevenueChart })));
const CompetitorChart = lazy(() => import("@/components/charts/ReportCharts").then((m) => ({ default: m.CompetitorChart })));

export const Route = createFileRoute("/report/$id")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Research Report — Oracle Analytics AI" },
      {
        name: "description",
        content:
          "Full AI-generated research report with market metrics, news sentiment, SWOT, competitor analysis, and investment recommendation.",
      },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const { id } = Route.useParams();
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const sync = () => {
      setReport(getReport(id));
      setLoaded(true);
    };
    sync();
    return subscribe(sync);
  }, [id]);

  if (!loaded) {
    return (
      <AppShell>
        <div className="space-y-4">
          <div className="h-10 w-1/3 animate-pulse rounded bg-muted" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
        </div>
      </AppShell>
    );
  }

  if (!report) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold">Report not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Reports are stored in your browser. This one may have been cleared.
          </p>
          <Link
            to="/research"
            className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" /> Generate a new report
          </Link>
        </div>
      </AppShell>
    );
  }

  const r = report;
  const stanceBadge =
    r.ai.recommendation.stance === "Bullish"
      ? "bg-[oklch(0.94_0.06_150)] text-[oklch(0.32_0.12_150)] border-[oklch(0.7_0.15_150)]"
      : r.ai.recommendation.stance === "Bearish"
        ? "bg-[oklch(0.94_0.06_27)] text-[oklch(0.38_0.18_27)] border-[oklch(0.7_0.2_27)]"
        : "bg-secondary text-secondary-foreground border-border";

  const changePositive = (r.metrics.changePercent ?? 0) >= 0;

  return (
    <AppShell>
      <div className="mb-6 flex items-center justify-between gap-4">
        <Link
          to="/research"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> New research
        </Link>
        <div className="flex flex-wrap gap-2">
          <ExportBtn icon={<FileText className="h-4 w-4" />} label="PDF" onClick={() => void exportReport("pdf", r)} />
          <ExportBtn
            icon={<FileSpreadsheet className="h-4 w-4" />}
            label="Excel"
            onClick={() => void exportReport("excel", r)}
          />
          <ExportBtn icon={<FileType2 className="h-4 w-4" />} label="Word" onClick={() => void exportReport("word", r)} />
        </div>
      </div>

      <header className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
              <Building2 className="h-3.5 w-3.5" /> {r.kind === "crypto" ? "Cryptocurrency" : r.kind === "industry" ? "Industry" : "Equity"}
              <span>•</span>
              <span>{r.company.sector}</span>
            </div>
            <h1 className="mt-1 truncate text-3xl font-semibold tracking-tight">
              {r.company.name}{" "}
              <span className="text-muted-foreground">({r.company.symbol})</span>
            </h1>
            <div className="mt-1 text-xs text-muted-foreground">
              Generated {formatDate(r.createdAt)}
            </div>
          </div>
          <div className="flex flex-col items-start gap-3 sm:items-end">
            <div className="text-3xl font-semibold tracking-tight">
              {formatCurrency(r.metrics.price, r.metrics.currency)}
            </div>
            <div
              className={`inline-flex items-center gap-1 text-sm font-semibold ${
                changePositive ? "text-[color:var(--success)]" : "text-destructive"
              }`}
            >
              {changePositive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
              {formatPercent(r.metrics.changePercent)}
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${stanceBadge}`}
            >
              {r.ai.recommendation.stance}
            </span>
          </div>
        </div>
        {r.warnings.length > 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-[oklch(0.85_0.1_75)] bg-[oklch(0.97_0.05_75)] px-3 py-2 text-xs text-[oklch(0.4_0.12_60)]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5" />
            <div>{r.warnings.join(" · ")}</div>
          </div>
        )}
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Price" value={formatCurrency(r.metrics.price, r.metrics.currency)} />
        <Metric label="Market Cap" value={formatCurrency(r.metrics.marketCap)} />
        <Metric label="Revenue (TTM)" value={formatCurrency(r.metrics.revenue)} />
        <Metric label="P/E Ratio" value={formatNumber(r.metrics.peRatio, { maximumFractionDigits: 2 })} />
        <Metric label="Volume" value={formatNumber(r.metrics.volume)} />
        <Metric label="52W High" value={formatCurrency(r.metrics.high52)} />
        <Metric label="52W Low" value={formatCurrency(r.metrics.low52)} />
        <Metric label="EPS" value={formatCurrency(r.metrics.eps, r.metrics.currency)} />
        <Metric label="Dividend Yield" value={formatPercent(r.metrics.dividendYield)} />
        <Metric label="Sentiment Score" value={r.sentiment.score.toFixed(2)} />
        <Metric label="News Confidence" value={`${r.sentiment.confidence}%`} />
      </section>

      <Section title="Executive Summary">
        <p className="text-sm leading-relaxed text-foreground/90">{r.ai.executiveSummary}</p>
      </Section>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Price Performance">
            <ChartFrame className="h-[280px]">
              <PriceChart data={r.priceHistory} />
            </ChartFrame>
            <div className="mt-4">
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Volume
              </h4>
              <ChartFrame className="h-[200px]">
                <VolumeChart data={r.priceHistory} />
              </ChartFrame>
            </div>
          </Section>
        </div>
        <Section title="News Sentiment">
          <ChartFrame className="h-[220px]">
            <SentimentChart report={r} />
          </ChartFrame>
          <p className="mt-2 text-xs text-muted-foreground">
            {r.sentiment.positive} positive · {r.sentiment.neutral} neutral · {r.sentiment.negative} negative
          </p>
        </Section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Financial Scale">
          <ChartFrame className="h-[200px]">
            <RevenueChart report={r} />
          </ChartFrame>
        </Section>
        <Section title="Competitive Landscape">
          <ChartFrame className="h-[220px]">
            <CompetitorChart report={r} />
          </ChartFrame>
        </Section>
      </div>

      <Section title="Company Overview">
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MiniFact label="Country" value={r.company.country} />
          <MiniFact label="Exchange" value={r.company.exchange} />
          <MiniFact label="CEO" value={r.company.ceo} />
          <MiniFact label="Employees" value={formatNumber(r.company.employees)} />
        </div>
        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
          {r.company.description || "Data currently unavailable"}
        </p>
      </Section>

      <Section title="SWOT Analysis">
        <div className="grid gap-4 sm:grid-cols-2">
          <SwotBlock title="Strengths" items={r.ai.swot.strengths} tone="positive" />
          <SwotBlock title="Weaknesses" items={r.ai.swot.weaknesses} tone="negative" />
          <SwotBlock title="Opportunities" items={r.ai.swot.opportunities} tone="positive" />
          <SwotBlock title="Threats" items={r.ai.swot.threats} tone="negative" />
        </div>
      </Section>

      {r.ai.competitors.length > 0 && (
        <Section title="Competitor Analysis">
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left">Competitor</th>
                  <th className="px-4 py-2 text-left">Symbol</th>
                  <th className="px-4 py-2 text-left">Positioning</th>
                  <th className="px-4 py-2 text-right">Strength</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {r.ai.competitors.map((c) => (
                  <tr key={c.name}>
                    <td className="px-4 py-2 font-medium">{c.name}</td>
                    <td className="px-4 py-2 text-muted-foreground">{c.symbol ?? "—"}</td>
                    <td className="px-4 py-2 text-muted-foreground">{c.positioning}</td>
                    <td className="px-4 py-2 text-right font-semibold">{c.strength}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Risk Assessment">
          <ul className="space-y-2 text-sm">
            {r.ai.risks.map((risk, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" />
                <span>{risk}</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Industry Outlook">
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {r.ai.industryOutlook}
          </p>
        </Section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Trend Analysis">
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {r.ai.trendAnalysis}
          </p>
        </Section>
        <Section title="Future Forecast">
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {r.ai.futureForecast}
          </p>
        </Section>
      </div>

      <Section title={`Investment Recommendation — ${r.ai.recommendation.stance}`}>
        <p className="text-sm leading-relaxed text-foreground/90">{r.ai.recommendation.rationale}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          Horizon: {r.ai.recommendation.targetHorizon}
        </p>
      </Section>

      <Section title="Top Headlines" icon={<Newspaper className="h-4 w-4" />}>
        {r.news.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recent headlines available.</p>
        ) : (
          <ul className="space-y-3">
            {r.news.slice(0, 10).map((n, i) => (
              <li key={i} className="rounded-lg border border-border bg-secondary/40 p-3">
                <div className="flex items-start justify-between gap-3">
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold hover:text-primary"
                  >
                    {n.title}
                  </a>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      n.sentiment === "positive"
                        ? "bg-[oklch(0.94_0.06_150)] text-[oklch(0.32_0.12_150)]"
                        : n.sentiment === "negative"
                          ? "bg-[oklch(0.94_0.06_27)] text-[oklch(0.38_0.18_27)]"
                          : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {n.sentiment}
                  </span>
                </div>
                {n.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.description}</p>
                )}
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {n.source} · {formatDate(n.publishedAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="mt-10 rounded-xl border border-dashed border-border bg-card/60 p-5 text-center text-xs text-muted-foreground">
        <Download className="mx-auto mb-2 h-4 w-4" />
        This report was generated by Oracle Analytics AI for informational purposes only and is not investment advice.
      </div>

      <DebugPanel report={r} />
    </AppShell>
  );
}

async function exportReport(format: "pdf" | "excel" | "word", report: ResearchReport) {
  const exports = await import("@/lib/exports");
  if (format === "pdf") return exports.exportPdf(report);
  if (format === "excel") return exports.exportExcel(report);
  return exports.exportWord(report);
}

function ChartFrame({ children, className }: { children: ReactNode; className: string }) {
  return (
    <ClientOnly fallback={<div className={`${className} rounded-lg bg-muted/40`} />}>
      <Suspense fallback={<div className={`${className} rounded-lg bg-muted/40`} />}>
        {children}
      </Suspense>
    </ClientOnly>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-6 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 min-h-7 break-words text-lg font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function MiniFact({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 break-words text-sm font-medium">{value || "Data currently unavailable"}</div>
    </div>
  );
}

function DebugPanel({ report }: { report: ResearchReport }) {
  const debug = report.debug;
  if (!debug) return null;
  return (
    <details className="mt-6 rounded-xl border border-dashed border-border bg-card p-4 text-xs">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-muted-foreground">
        <Bug className="h-4 w-4" /> Developer data diagnostics
      </summary>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <MiniFact label="Resolved Symbol" value={debug.resolvedSymbol} />
        <MiniFact label="Provider Used" value={debug.providerUsed} />
        <MiniFact label="API Status" value={Object.entries(debug.apiStatus).map(([k, v]) => `${k}: ${v}`).join(" · ")} />
        <MiniFact label="Response Status" value={Object.entries(debug.responseStatus).map(([k, v]) => `${k}: ${v}`).join(" · ") || "Data currently unavailable"} />
        <MiniFact label="Rate Limit Status" value={Object.entries(debug.rateLimitStatus).map(([k, v]) => `${k}: ${v}`).join(" · ") || "No active rate limit detected"} />
        <MiniFact label="Errors" value={debug.errors.length ? debug.errors.join(" · ") : "No blocking provider errors"} />
      </div>
    </details>
  );
}

function SwotBlock({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "positive" | "negative";
}) {
  const tint =
    tone === "positive"
      ? "border-[oklch(0.85_0.08_150)] bg-[oklch(0.97_0.04_150)]"
      : "border-[oklch(0.85_0.08_27)] bg-[oklch(0.97_0.04_27)]";
  return (
    <div className={`rounded-lg border p-4 ${tint}`}>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider">{title}</h3>
      <ul className="space-y-1.5 text-sm">
        {items.length === 0 ? (
          <li className="text-muted-foreground">No items</li>
        ) : (
          items.map((i, idx) => (
            <li key={idx} className="flex gap-2">
              <span className="text-muted-foreground">•</span>
              <span>{i}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function ExportBtn({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold transition hover:border-primary hover:text-primary"
    >
      {icon}
      {label}
    </button>
  );
}