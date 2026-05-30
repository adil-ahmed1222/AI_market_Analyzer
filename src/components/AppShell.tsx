import { Link } from "@tanstack/react-router";
import { Activity, BarChart3, Search } from "lucide-react";
import type { ReactNode } from "react";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Activity className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight">Oracle Analytics AI</div>
              <div className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                Market Intelligence
              </div>
            </div>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/" icon={<BarChart3 className="h-4 w-4" />}>Dashboard</NavLink>
            <NavLink to="/research" icon={<Search className="h-4 w-4" />}>Research</NavLink>
          </nav>
          <Link
            to="/research"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90"
          >
            <Search className="h-3.5 w-3.5" />
            New Report
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
      <footer className="border-t border-border/70 bg-background/60">
        <div className="mx-auto max-w-7xl px-6 py-6 text-xs text-muted-foreground">
          Oracle Analytics AI · Institutional-grade market research powered by Groq, Alpha Vantage & NewsAPI.
        </div>
      </footer>
    </div>
  );
}

function NavLink({ to, icon, children }: { to: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-accent-foreground"
      activeProps={{ className: "bg-accent text-accent-foreground" }}
    >
      {icon}
      {children}
    </Link>
  );
}