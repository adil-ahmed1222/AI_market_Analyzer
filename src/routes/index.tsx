import { ClientOnly, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Clock, Flame, LineChart, Sparkles, TrendingUp } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { listReports, subscribe } from "@/lib/storage";
import type { ResearchReport } from "@/lib/types";
import { formatDate } from "@/lib/format";

const TrendlineChart = lazy(() => import("@/components/charts/ReportCharts").then((m) => ({ default: m.TrendlineChart })));

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Dashboard — Oracle Analytics AI" },
      {
        name: "description",
        content:
          "AI-powered market dashboard with live trending stocks, sectors, sentiment, and one-click research reports.",
      },
      { property: "og:title", content: "Oracle Analytics AI — Dashboard" },
      {
        property: "og:description",
        content: "Trending stocks, sectors, and instant AI research reports.",
      },
    ],
  }),
  component: Dashboard,
});

const TRENDING_STOCKS = [
  { symbol: "NVDA", name: "NVIDIA", change: 2.4 },
  { symbol: "TSLA", name: "Tesla", change: -1.1 },
  { symbol: "AAPL", name: "Apple", change: 0.8 },
  { symbol: "MSFT", name: "Microsoft", change: 1.3 },
  { symbol: "GOOGL", name: "Alphabet", change: 0.5 },
  { symbol: "META", name: "Meta Platforms", change: -0.3 },
];

const TRENDING_INDUSTRIES = [
  "Artificial Intelligence",
  "Semiconductors",
  "Electric Vehicles",
  "Cloud Computing",
  "Cyber Security",
  "Renewable Energy",
];

const TRENDING_CRYPTO = ["Bitcoin", "Ethereum", "Solana"];

function spark(seed: number) {
  const out: { name: string; value: number }[] = [];
  let v = 50;
  for (let i = 0; i < 24; i++) {
    v += (Math.sin(seed + i / 2) + Math.cos(seed * 1.7 + i) * 0.35) * 4;
    out.push({ name: String(i), value: Math.max(10, v) });
  }
  return out;
}

function Dashboard() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [reports, setReports] = useState<ResearchReport[]>([]);

  useEffect(() => {
    const sync = () => setReports(listReports());
    sync();
    return subscribe(sync);
  }, []);

  const submit = (q?: string) => {
    const value = (q ?? query).trim();
    if (!value) return;
    navigate({ to: "/research", search: { q: value } });
  };

  const mostSearched = reports[0]?.company.name ?? "—";

  return (
    <AppShell>
      <section className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-primary via-primary to-[oklch(0.32_0.16_265)] p-8 text-primary-foreground shadow-lg sm:p-10">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium uppercase tracking-wider">
            <Sparkles className="h-3.5 w-3.5" /> AI Market Intelligence
          </span>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Consulting-grade research on any company, stock, crypto or industry — in seconds.
          </h1>
          <p className="text-base text-primary-foreground/80">
            Oracle Analytics AI fuses live market data, real-time news sentiment, and frontier LLM reasoning into institutional reports you can download as PDF, Excel, or Word.
          </p>
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try NVDA, Bitcoin, or Artificial Intelligence…"
              className="h-12 flex-1 rounded-lg border border-white/20 bg-white/95 px-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-white/60"
              aria-label="Search a stock, crypto or industry"
            />
            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-primary shadow-sm transition hover:bg-white/90"
            >
              Generate Report
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>

      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Market Cap (S&P sample)" value="$48.2T" trend="+0.6%" tone="up" />
        <StatCard label="Trending Stock" value="NVDA" trend="+2.4%" tone="up" />
        <StatCard label="Trending Sector" value="AI / Semis" trend="Hot" tone="up" />
        <StatCard label="Most Searched" value={mostSearched} trend="Local" tone="neutral" />
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-3">
        <Card title="Trending Stocks" icon={<TrendingUp className="h-4 w-4" />}>
          <ul className="divide-y divide-border">
            {TRENDING_STOCKS.map((s, i) => (
              <li key={s.symbol}>
                <button
                  className="flex w-full items-center justify-between gap-3 py-3 text-left hover:opacity-90"
                  onClick={() => submit(s.symbol)}
                >
                  <div>
                    <div className="text-sm font-semibold">{s.symbol}</div>
                    <div className="text-xs text-muted-foreground">{s.name}</div>
                  </div>
                  <div className="flex w-28 items-center">
                    <div className="flex-1">
                      <ChartFrame>
                        <TrendlineChart data={spark(i + 1)} />
                      </ChartFrame>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      s.change >= 0 ? "text-[color:var(--success)]" : "text-destructive"
                    }`}
                  >
                    {s.change >= 0 ? "+" : ""}
                    {s.change.toFixed(2)}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Trending Industries" icon={<Flame className="h-4 w-4" />}>
          <div className="flex flex-wrap gap-2">
            {TRENDING_INDUSTRIES.map((ind) => (
              <button
                key={ind}
                onClick={() => submit(ind)}
                className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground transition hover:border-primary hover:text-primary"
              >
                {ind}
              </button>
            ))}
          </div>
          <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Crypto
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {TRENDING_CRYPTO.map((c) => (
              <button
                key={c}
                onClick={() => submit(c)}
                className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground transition hover:border-primary hover:text-primary"
              >
                {c}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Recent Reports" icon={<Clock className="h-4 w-4" />}>
          {reports.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 py-8 text-center">
              <LineChart className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm text-muted-foreground">
                Your generated reports will appear here.
              </p>
              <Link
                to="/research"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Generate your first report →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {reports.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link
                    to="/report/$id"
                    params={{ id: r.id }}
                    className="flex items-center justify-between gap-3 py-3 hover:opacity-90"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{r.company.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {r.company.symbol} • {formatDate(r.createdAt)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        r.ai.recommendation.stance === "Bullish"
                          ? "bg-[oklch(0.94_0.06_150)] text-[oklch(0.35_0.12_150)]"
                          : r.ai.recommendation.stance === "Bearish"
                            ? "bg-[oklch(0.94_0.06_27)] text-[oklch(0.4_0.15_27)]"
                            : "bg-secondary text-secondary-foreground"
                      }`}
                    >
                      {r.ai.recommendation.stance}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </AppShell>
  );
}

function Card({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-secondary text-primary">
          {icon}
        </span>
        {title}
      </div>
      {children}
    </div>
  );
}

function ChartFrame({ children }: { children: ReactNode }) {
  return (
    <ClientOnly fallback={<div className="h-20 rounded bg-muted/40" />}>
      <Suspense fallback={<div className="h-20 rounded bg-muted/40" />}>
        {children}
      </Suspense>
    </ClientOnly>
  );
}

function StatCard({
  label,
  value,
  trend,
  tone,
}: {
  label: string;
  value: string;
  trend: string;
  tone: "up" | "down" | "neutral";
}) {
  const toneClass =
    tone === "up"
      ? "text-[color:var(--success)]"
      : tone === "down"
        ? "text-destructive"
        : "text-muted-foreground";
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-2 truncate text-2xl font-semibold tracking-tight">{value}</div>
      <div className={`mt-1 text-xs font-semibold ${toneClass}`}>{trend}</div>
    </div>
  );
}
