import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Cpu,
  Network,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import MuleGraph from "../components/MuleGraph";
import {
  fetchAlerts,
  fetchGraph,
  fetchModelMetrics,
  fetchTransactions,
  formatAlertChannel,
  ModelMetrics,
  SubgraphResponse,
  TransferEvaluationResponse,
  TrustedContactAlert,
} from "../lib/api";

function statusStyles(status: TransferEvaluationResponse["status"]) {
  if (status === "FROZEN") {
    return "border-red-500/40 bg-red-500/15 text-red-300";
  }
  if (status === "WARNING") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
}

function scoreColor(score: number) {
  if (score >= 70) return "text-red-400";
  if (score >= 40) return "text-amber-400";
  return "text-emerald-400";
}

function barColor(score: number) {
  if (score >= 70) return "bg-red-500";
  if (score >= 40) return "bg-amber-400";
  return "bg-emerald-500";
}

export default function DashboardPage() {
  const [transactions, setTransactions] = useState<TransferEvaluationResponse[]>([]);
  const [alerts, setAlerts] = useState<TrustedContactAlert[]>([]);
  const [modelMetrics, setModelMetrics] = useState<ModelMetrics | null>(null);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [overrideGraph, setOverrideGraph] = useState<SubgraphResponse | null>(null);
  const [polling, setPolling] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const loadData = useCallback(async () => {
    try {
      const [txList, alertList] = await Promise.all([fetchTransactions(), fetchAlerts()]);
      setTransactions(txList);
      setAlerts(alertList);
      setError(null);
      setLastUpdated(new Date().toLocaleTimeString());
      setSelectedTxId((prev) => {
        if (prev && txList.some((t) => t.transaction_id === prev)) return prev;
        return txList[0]?.transaction_id ?? null;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Cannot reach Sentra Backend (http://127.0.0.1:8000)"
      );
    }
  }, []);

  useEffect(() => {
    fetchModelMetrics().then(setModelMetrics).catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
    if (!polling) return;
    const id = window.setInterval(loadData, 2500);
    return () => window.clearInterval(id);
  }, [loadData, polling]);

  const selectedTx =
    transactions.find((t) => t.transaction_id === selectedTxId) ?? transactions[0] ?? null;

  const activeSubgraph = overrideGraph ?? selectedTx?.subgraph ?? null;

  const inspectMuleHub = async () => {
    try {
      const g = await fetchGraph("EG-MULE-9988");
      setOverrideGraph(g);
    } catch {
      // ignore
    }
  };

  const frozenCount = transactions.filter((t) => t.status === "FROZEN").length;
  const warningCount = transactions.filter((t) => t.status === "WARNING").length;
  const approvedCount = transactions.filter((t) => t.status === "APPROVED").length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6">
      {/* Header & Live Polling Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white">
              Bank Risk Officer Command Center
            </h1>
            {modelMetrics && (
              <div
                className="inline-flex items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-[11px] font-medium text-indigo-200"
                title={`${modelMetrics.model_name} | Precision: ${(modelMetrics.precision * 100).toFixed(1)}% | Recall: ${(modelMetrics.recall * 100).toFixed(1)}% | PR-AUC: ${modelMetrics.pr_auc.toFixed(3)}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                <span className="font-semibold text-indigo-300">Live GNN Model Performance:</span>
                <span className="font-mono font-bold text-white">
                  ROC-AUC {modelMetrics.roc_auc.toFixed(3)}
                </span>
                <span className="text-indigo-400/70">·</span>
                <span className="font-mono font-bold text-white">
                  F1 {modelMetrics.f1_score.toFixed(3)}
                </span>
              </div>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Real-time APP fraud telemetry, Dual-AI risk scoring, and live IBM AML GraphSAGE topology
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={inspectMuleHub}
            className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
          >
            <Network className="h-3.5 w-3.5" />
            Inspect EG-MULE-9988 Ring
          </button>

          <button
            type="button"
            onClick={() => setPolling((p) => !p)}
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              polling
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                polling ? "animate-pulse bg-emerald-400" : "bg-slate-500"
              }`}
            />
            {polling ? "Live Polling (2.5s)" : "Polling Paused"}
          </button>

          <button
            type="button"
            onClick={loadData}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-[11px] font-medium text-slate-400">Monitored Transfers</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-white">{transactions.length}</span>
            <span className="text-[10px] text-slate-500">Updated {lastUpdated || "—"}</span>
          </div>
        </div>

        <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Frozen (High Risk)
          </div>
          <div className="mt-1 text-2xl font-bold text-red-400">{frozenCount}</div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            30s Friction Warnings
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-400">{warningCount}</div>
        </div>

        <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-cyan-300">
            <BellRing className="h-3.5 w-3.5" />
            Trusted Contact Alerts
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-cyan-300">{alerts.length}</span>
            <span className="text-[10px] text-emerald-400">{approvedCount} approved</span>
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Live Transfer Feed + Trusted Contact Alerts */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Live Transfer Stream</h2>
              <span className="text-[11px] text-slate-400">Click any row to inspect</span>
            </div>

            <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
              {transactions.map((tx) => {
                const isSelected = selectedTx?.transaction_id === tx.transaction_id;
                return (
                  <button
                    key={tx.transaction_id}
                    type="button"
                    onClick={() => {
                      setSelectedTxId(tx.transaction_id);
                      setOverrideGraph(null);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-cyan-500 bg-cyan-950/25 shadow-md shadow-cyan-950/40"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${statusStyles(
                            tx.status
                          )}`}
                        >
                          {tx.status}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {tx.transaction_id}
                        </span>
                      </div>
                      <span className={`font-mono text-sm font-black ${scoreColor(tx.final_score)}`}>
                        {tx.final_score}/100
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between">
                      <div className="text-xs font-semibold text-white">
                        {tx.sender_name} →{" "}
                        <span className="font-mono text-cyan-300">{tx.recipient_account}</span>
                      </div>
                      <div className="text-xs font-bold text-slate-100">
                        {tx.amount.toLocaleString()} EGP
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        Behav: <strong className="text-slate-200">{tx.behavioral_score}</strong> ·
                        GNN: <strong className="text-slate-200">{tx.gnn_score}</strong>
                      </span>
                      <span>{new Date(tx.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </button>
                );
              })}

              {transactions.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-500">
                  Waiting for incoming transfers from /mobile...
                </div>
              )}
            </div>
          </div>

          {/* Trusted Contact Alerts Log */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-3 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-white">Trusted Contact Alert Log</h2>
            </div>

            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No High-Risk alerts triggered yet. Run the Scam Scenario in{" "}
                <span className="font-mono text-slate-300">/mobile</span> to trigger a 15-minute
                freeze + Trusted Contact alert.
              </p>
            ) : (
              <div className="max-h-[220px] space-y-2.5 overflow-y-auto pr-1">
                {alerts.map((alert) => (
                  <div
                    key={alert.alert_id}
                    className="rounded-xl border border-red-500/30 bg-red-950/20 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-red-300">
                        {alert.contact_name} ({alert.contact_phone})
                      </span>
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
                        {formatAlertChannel(alert.channel)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      {alert.message}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span>TX: {alert.transaction_id}</span>
                      <span>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Dual-AI Breakdown + Explainability + Cytoscape Money-Mule Graph */}
        <div className="space-y-6 lg:col-span-7">
          {selectedTx && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-bold text-white">
                    Dual-AI Risk Breakdown · {selectedTx.transaction_id}
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusStyles(
                    selectedTx.status
                  )}`}
                >
                  {selectedTx.status === "APPROVED" && <CheckCircle2 className="h-3 w-3" />}
                  {selectedTx.status === "WARNING" && <AlertTriangle className="h-3 w-3" />}
                  {selectedTx.status === "FROZEN" && <ShieldAlert className="h-3 w-3" />}
                  {selectedTx.status} ({selectedTx.risk_tier})
                </span>
              </div>

              {/* 3 Score Cards */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Model 1: Behavioral</span>
                    <span className="font-mono text-[10px]">55% wt</span>
                  </div>
                  <div
                    className={`mt-1 text-2xl font-black ${scoreColor(selectedTx.behavioral_score)}`}
                  >
                    {selectedTx.behavioral_score}
                    <span className="text-xs font-normal text-slate-500">/100</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${barColor(selectedTx.behavioral_score)}`}
                      style={{ width: `${selectedTx.behavioral_score}%` }}
                    />
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                    IsoForest raw: {selectedTx.isolation_forest_raw}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Model 2: GNN Mule</span>
                    <span className="font-mono text-[10px]">45% wt</span>
                  </div>
                  <div className={`mt-1 text-2xl font-black ${scoreColor(selectedTx.gnn_score)}`}>
                    {selectedTx.gnn_score}
                    <span className="text-xs font-normal text-slate-500">/100</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${barColor(selectedTx.gnn_score)}`}
                      style={{ width: `${selectedTx.gnn_score}%` }}
                    />
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                    Target: {selectedTx.recipient_account}
                  </div>
                </div>

                <div className="rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-cyan-300">
                    <span>Fused Final Score</span>
                    <span className="font-mono text-[10px]">0.55B + 0.45G</span>
                  </div>
                  <div className={`mt-1 text-2xl font-black ${scoreColor(selectedTx.final_score)}`}>
                    {selectedTx.final_score}
                    <span className="text-xs font-normal text-slate-500">/100</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${barColor(selectedTx.final_score)}`}
                      style={{ width: `${selectedTx.final_score}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[10px] text-slate-400">
                    Amount: {selectedTx.amount.toLocaleString()} EGP
                  </div>
                </div>
              </div>

              {/* Explainability Breakdown Badges */}
              <div className="mt-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Explainability Breakdown
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedTx.explainability_flags.map((flag, idx) => {
                    const cls =
                      flag.severity === "critical"
                        ? "border-red-500/40 bg-red-500/15 text-red-200"
                        : flag.severity === "warning"
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
                    return (
                      <span
                        key={idx}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${cls}`}
                      >
                        <span className="rounded bg-slate-950/60 px-1 py-0.5 font-mono text-[9px] uppercase text-slate-300">
                          {flag.source}
                        </span>
                        {flag.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Interactive Money-Mule Graph Panel */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <MuleGraph subgraph={activeSubgraph} />
          </div>
        </div>
      </div>
    </div>
  );
}
