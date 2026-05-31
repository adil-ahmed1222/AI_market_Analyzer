import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

import type { ResearchReport } from "./types";
import { formatCurrency, formatNumber, formatPercent } from "./format";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeName(r: ResearchReport) {
  return `oracle-${r.company.symbol || r.query}-${r.createdAt.slice(0, 10)}`
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");
}

export function exportPdf(r: ResearchReport) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 48;
  let y = margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(30, 50, 110);
  doc.text("Oracle Analytics AI", margin, y);
  y += 22;
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text(`${r.company.name} (${r.company.symbol})`, margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  doc.text(`${r.company.sector} • ${r.company.industry}`, margin, y);
  y += 14;
  doc.text(`Generated ${new Date(r.createdAt).toLocaleString()}`, margin, y);
  y += 20;

  const section = (title: string, body: string) => {
    if (y > 720) { doc.addPage(); y = margin; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 50, 110);
    doc.text(title, margin, y);
    y += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    const lines = doc.splitTextToSize(body, 520) as string[];
    for (const line of lines) {
      if (y > 760) { doc.addPage(); y = margin; }
      doc.text(line, margin, y);
      y += 13;
    }
    y += 8;
  };

  section("Executive Summary", r.ai.executiveSummary);

  autoTable(doc, {
    startY: y,
    head: [["Metric", "Value"]],
    body: [
      ["Price", formatCurrency(r.metrics.price, r.metrics.currency)],
      ["Change %", formatPercent(r.metrics.changePercent)],
      ["Market Cap", formatCurrency(r.metrics.marketCap)],
      ["Revenue (TTM)", formatCurrency(r.metrics.revenue)],
      ["P/E Ratio", formatNumber(r.metrics.peRatio, { maximumFractionDigits: 2 })],
      ["EPS", formatCurrency(r.metrics.eps, r.metrics.currency)],
      ["Dividend Yield", formatPercent(r.metrics.dividendYield)],
      ["52W High", formatCurrency(r.metrics.high52)],
      ["52W Low", formatCurrency(r.metrics.low52)],
      ["Volume", formatNumber(r.metrics.volume)],
    ],
    headStyles: { fillColor: [30, 50, 110] },
    styles: { fontSize: 10 },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 20;

  const swotText = `Strengths: ${r.ai.swot.strengths.join("; ")}\n\nWeaknesses: ${r.ai.swot.weaknesses.join("; ")}\n\nOpportunities: ${r.ai.swot.opportunities.join("; ")}\n\nThreats: ${r.ai.swot.threats.join("; ")}`;
  section("SWOT Analysis", swotText);

  if (r.ai.competitors.length) {
    if (y > 660) { doc.addPage(); y = margin; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 50, 110);
    doc.text("Competitor Analysis", margin, y);
    y += 8;
    autoTable(doc, {
      startY: y + 4,
      head: [["Competitor", "Symbol", "Positioning", "Strength"]],
      body: r.ai.competitors.map((c) => [c.name, c.symbol ?? "—", c.positioning, `${c.strength}/100`]),
      headStyles: { fillColor: [30, 50, 110] },
      styles: { fontSize: 9 },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 16;
  }

  section("Risk Assessment", r.ai.risks.map((x, i) => `${i + 1}. ${x}`).join("\n"));
  section("Industry Outlook", r.ai.industryOutlook);
  section("Trend Analysis", r.ai.trendAnalysis);
  section("Future Forecast", r.ai.futureForecast);
  section(
    `Investment Recommendation — ${r.ai.recommendation.stance}`,
    `${r.ai.recommendation.rationale}\n\nHorizon: ${r.ai.recommendation.targetHorizon}`,
  );

  doc.save(`${safeName(r)}.pdf`);
}

export async function exportExcel(r: ResearchReport) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Oracle Analytics AI";
  wb.created = new Date();

  const overview = wb.addWorksheet("Overview");
  overview.columns = [{ header: "Field", width: 24 }, { header: "Value", width: 60 }];
  overview.addRows([
    ["Company", r.company.name],
    ["Symbol", r.company.symbol],
    ["Sector", r.company.sector],
    ["Industry", r.company.industry],
    ["Country", r.company.country ?? "Data currently unavailable"],
    ["Exchange", r.company.exchange ?? "Data currently unavailable"],
    ["CEO", r.company.ceo ?? "Data currently unavailable"],
    ["Employees", r.company.employees ?? "Data currently unavailable"],
    ["Generated", r.createdAt],
    ["Recommendation", r.ai.recommendation.stance],
    ["Rationale", r.ai.recommendation.rationale],
    ["Executive Summary", r.ai.executiveSummary],
  ]);
  overview.getRow(1).font = { bold: true };

  const metrics = wb.addWorksheet("Financial Metrics");
  metrics.columns = [{ header: "Metric", width: 24 }, { header: "Value", width: 24 }];
  metrics.addRows([
    ["Price", r.metrics.price],
    ["Change %", r.metrics.changePercent],
    ["Market Cap", r.metrics.marketCap],
    ["Revenue (TTM)", r.metrics.revenue],
    ["P/E Ratio", r.metrics.peRatio],
    ["EPS", r.metrics.eps],
    ["Dividend Yield", r.metrics.dividendYield],
    ["52W High", r.metrics.high52],
    ["52W Low", r.metrics.low52],
    ["Volume", r.metrics.volume],
  ]);
  metrics.getRow(1).font = { bold: true };

  const price = wb.addWorksheet("Price History");
  price.columns = [
    { header: "Date", width: 14 },
    { header: "Close", width: 14 },
    { header: "Volume", width: 18 },
  ];
  for (const p of r.priceHistory) price.addRow([p.date, p.close, p.volume ?? 0]);
  price.getRow(1).font = { bold: true };

  const news = wb.addWorksheet("News");
  news.columns = [
    { header: "Date", width: 22 },
    { header: "Source", width: 22 },
    { header: "Sentiment", width: 14 },
    { header: "Title", width: 70 },
    { header: "URL", width: 50 },
  ];
  for (const n of r.news) news.addRow([n.publishedAt, n.source, n.sentiment, n.title, n.url]);
  news.getRow(1).font = { bold: true };

  const sentiment = wb.addWorksheet("Sentiment");
  sentiment.columns = [{ header: "Label", width: 18 }, { header: "Count/Score", width: 18 }];
  sentiment.addRows([
    ["Positive", r.sentiment.positive],
    ["Neutral", r.sentiment.neutral],
    ["Negative", r.sentiment.negative],
    ["Score", r.sentiment.score],
    ["Confidence %", r.sentiment.confidence],
  ]);
  sentiment.getRow(1).font = { bold: true };

  const swot = wb.addWorksheet("SWOT");
  swot.columns = [{ header: "Category", width: 18 }, { header: "Item", width: 80 }];
  const addSwot = (cat: string, items: string[]) => items.forEach((i) => swot.addRow([cat, i]));
  addSwot("Strengths", r.ai.swot.strengths);
  addSwot("Weaknesses", r.ai.swot.weaknesses);
  addSwot("Opportunities", r.ai.swot.opportunities);
  addSwot("Threats", r.ai.swot.threats);
  swot.getRow(1).font = { bold: true };

  if (r.ai.competitors.length) {
    const comp = wb.addWorksheet("Competitors");
    comp.columns = [
      { header: "Name", width: 24 },
      { header: "Symbol", width: 12 },
      { header: "Positioning", width: 60 },
      { header: "Strength", width: 12 },
    ];
    for (const c of r.ai.competitors)
      comp.addRow([c.name, c.symbol ?? "", c.positioning, c.strength]);
    comp.getRow(1).font = { bold: true };
  }

  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${safeName(r)}.xlsx`);
}

function p(text: string, opts: { bold?: boolean; size?: number } = {}) {
  return new Paragraph({
    children: [new TextRun({ text, bold: opts.bold, size: opts.size ?? 22 })],
    spacing: { after: 120 },
  });
}

function h(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) {
  return new Paragraph({
    heading: level,
    children: [new TextRun({ text, bold: true })],
    spacing: { before: 200, after: 120 },
  });
}

function row(cells: string[], header = false) {
  return new TableRow({
    children: cells.map(
      (c) =>
        new TableCell({
          children: [new Paragraph({ children: [new TextRun({ text: c, bold: header })] })],
        }),
    ),
  });
}

export async function exportWord(r: ResearchReport) {
  const metricsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      row(["Metric", "Value"], true),
      row(["Price", formatCurrency(r.metrics.price, r.metrics.currency)]),
      row(["Change %", formatPercent(r.metrics.changePercent)]),
      row(["Market Cap", formatCurrency(r.metrics.marketCap)]),
      row(["Revenue (TTM)", formatCurrency(r.metrics.revenue)]),
      row(["P/E Ratio", formatNumber(r.metrics.peRatio, { maximumFractionDigits: 2 })]),
      row(["EPS", formatCurrency(r.metrics.eps, r.metrics.currency)]),
      row(["Dividend Yield", formatPercent(r.metrics.dividendYield)]),
      row(["52W High", formatCurrency(r.metrics.high52)]),
      row(["52W Low", formatCurrency(r.metrics.low52)]),
      row(["Volume", formatNumber(r.metrics.volume)]),
    ],
  });

  const compTable = r.ai.competitors.length
    ? new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          row(["Competitor", "Symbol", "Positioning", "Strength"], true),
          ...r.ai.competitors.map((c) =>
            row([c.name, c.symbol ?? "—", c.positioning, `${c.strength}/100`]),
          ),
        ],
      })
    : null;

  const children: (Paragraph | Table)[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: "Oracle Analytics AI — Research Report", bold: true })],
    }),
    p(`${r.company.name} (${r.company.symbol})`, { bold: true, size: 28 }),
    p(`${r.company.sector} • ${r.company.industry}`),
    p(`Generated ${new Date(r.createdAt).toLocaleString()}`),
    h("Executive Summary"),
    p(r.ai.executiveSummary),
    h("Market Metrics"),
    metricsTable,
    h("Company Overview"),
    p(r.company.description || "No description available."),
    h("SWOT Analysis"),
    p("Strengths", { bold: true }),
    ...r.ai.swot.strengths.map((s) => p(`• ${s}`)),
    p("Weaknesses", { bold: true }),
    ...r.ai.swot.weaknesses.map((s) => p(`• ${s}`)),
    p("Opportunities", { bold: true }),
    ...r.ai.swot.opportunities.map((s) => p(`• ${s}`)),
    p("Threats", { bold: true }),
    ...r.ai.swot.threats.map((s) => p(`• ${s}`)),
  ];

  if (compTable) {
    children.push(h("Competitor Analysis"), compTable);
  }

  children.push(
    h("Risk Assessment"),
    ...r.ai.risks.map((s, i) => p(`${i + 1}. ${s}`)),
    h("Industry Outlook"),
    p(r.ai.industryOutlook),
    h("Trend Analysis"),
    p(r.ai.trendAnalysis),
    h("Future Forecast"),
    p(r.ai.futureForecast),
    h(`Investment Recommendation — ${r.ai.recommendation.stance}`),
    p(r.ai.recommendation.rationale),
    p(`Horizon: ${r.ai.recommendation.targetHorizon}`),
    h("Sentiment Snapshot"),
    p(
      `Positive: ${r.sentiment.positive} • Neutral: ${r.sentiment.neutral} • Negative: ${r.sentiment.negative} • Score: ${r.sentiment.score.toFixed(2)} • Confidence: ${r.sentiment.confidence}%`,
    ),
  );

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  download(blob, `${safeName(r)}.docx`);
}