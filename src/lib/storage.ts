import type { ResearchReport } from "./types";

const KEY = "oracle:reports:v1";

function read(): ResearchReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function write(list: ResearchReport[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
    window.dispatchEvent(new Event("oracle:reports:changed"));
  } catch {
    /* ignore */
  }
}

export function listReports(): ResearchReport[] {
  return read().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getReport(id: string): ResearchReport | null {
  return read().find((r) => r.id === id) ?? null;
}

export function saveReport(report: ResearchReport) {
  const existing = read().filter((r) => r.id !== report.id);
  write([report, ...existing]);
}

export function deleteReport(id: string) {
  write(read().filter((r) => r.id !== id));
}

export function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener("oracle:reports:changed", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("oracle:reports:changed", handler);
    window.removeEventListener("storage", handler);
  };
}