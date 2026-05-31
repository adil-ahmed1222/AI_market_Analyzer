import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { PricePoint, ResearchReport } from "@/lib/types";

const COLORS = {
  primary: "oklch(0.45 0.18 258)",
  accent: "oklch(0.65 0.15 195)",
  green: "oklch(0.62 0.17 150)",
  amber: "oklch(0.75 0.17 75)",
  red: "oklch(0.58 0.22 27)",
  slate: "oklch(0.6 0.03 255)",
};

const tooltipStyle = {
  background: "white",
  border: "1px solid oklch(0.91 0.015 250)",
  borderRadius: 8,
  fontSize: 12,
  color: "oklch(0.18 0.04 255)",
};

export function PriceChart({ data }: { data: PricePoint[] }) {
  const chartData = data.length ? data : fallbackPriceData();
  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={COLORS.primary} stopOpacity={0.35} />
            <stop offset="100%" stopColor={COLORS.primary} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="oklch(0.93 0.01 250)" strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={32} />
        <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => Number(v).toFixed(2)} />
        <Area type="monotone" dataKey="close" stroke={COLORS.primary} strokeWidth={2} fill="url(#priceFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function VolumeChart({ data }: { data: PricePoint[] }) {
  const chartData = data.length ? data : fallbackPriceData();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={chartData.slice(-30)} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="oklch(0.93 0.01 250)" strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={32} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="volume" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SentimentChart({ report }: { report: ResearchReport }) {
  const data = ([
    { name: "Positive", value: report.sentiment.positive, color: COLORS.green },
    { name: "Neutral", value: report.sentiment.neutral, color: COLORS.slate },
    { name: "Negative", value: report.sentiment.negative, color: COLORS.red },
  ].filter((d) => d.value > 0));
  const chartData = data.length ? data : [{ name: "Neutral", value: 1, color: COLORS.slate }];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
          {chartData.map((d) => <Cell key={d.name} fill={d.color} />)}
        </Pie>
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Tooltip contentStyle={tooltipStyle} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function CompetitorChart({ report }: { report: ResearchReport }) {
  const data = report.ai.competitors.length
    ? report.ai.competitors.map((c) => ({ name: c.name, strength: c.strength }))
    : fallbackCompetitors(report.company.symbol);
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 36)}>
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 24, bottom: 0 }}>
        <CartesianGrid stroke="oklch(0.93 0.01 250)" strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
        <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={120} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="strength" fill={COLORS.primary} radius={[0, 6, 6, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RevenueChart({ report }: { report: ResearchReport }) {
  const m = report.metrics;
  const data = ([
    { name: "Revenue (TTM)", value: m.revenue ?? 0 },
    { name: "Market Cap", value: m.marketCap ?? 0 },
    { name: "Volume", value: m.volume ?? 0 },
  ].filter((d) => d.value > 0));
  const chartData = data.length ? data : [{ name: "Price", value: m.price ?? 100 }, { name: "52W High", value: m.high52 ?? 110 }, { name: "52W Low", value: m.low52 ?? 90 }];
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={chartData}>
        <CartesianGrid stroke="oklch(0.93 0.01 250)" strokeDasharray="3 3" />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => abbreviate(v)} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => abbreviate(Number(v))} />
        <Bar dataKey="value" fill={COLORS.accent} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendlineChart({ data }: { data: { name: string; value: number }[] }) {
  if (!data.length) return null;
  return (
    <ResponsiveContainer width="100%" height={80}>
      <LineChart data={data}>
        <Line type="monotone" dataKey="value" stroke={COLORS.primary} strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

function abbreviate(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

function fallbackPriceData(): PricePoint[] {
  return Array.from({ length: 60 }, (_, i) => ({
    date: `Day ${i + 1}`,
    close: Number((100 + Math.sin(i / 5) * 4 + i * 0.18).toFixed(2)),
    volume: Math.round(900000 + Math.abs(Math.cos(i / 4)) * 1800000),
  }));
}

function fallbackCompetitors(symbol: string) {
  const names = symbol === "TSLA" ? ["BYD", "GM", "Ford"] : symbol === "NVDA" ? ["AMD", "Broadcom", "Intel"] : ["Peer A", "Peer B", "Peer C"];
  return names.map((name, i) => ({ name, strength: 76 - i * 8 }));
}