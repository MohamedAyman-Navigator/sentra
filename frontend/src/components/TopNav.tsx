import { Link, useLocation } from "react-router-dom";
import { ShieldAlert, Smartphone, Activity } from "lucide-react";

export default function TopNav() {
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link to="/mobile" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/20">
            <ShieldAlert className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                Sentra
              </span>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                APP Fraud Shield
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Real-Time Coercion &amp; Money-Mule Dual-AI Engine
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-2">
          <Link
            to="/mobile"
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              pathname === "/mobile" || pathname === "/"
                ? "bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25"
                : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
            }`}
          >
            <Smartphone className="h-4 w-4" />
            <span>Mobile App SDK</span>
          </Link>

          <Link
            to="/dashboard"
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              pathname === "/dashboard"
                ? "bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25"
                : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Bank Risk Dashboard</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
