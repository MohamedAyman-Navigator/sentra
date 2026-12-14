export interface SessionTelemetry {
  pasted_recipient: boolean;
  avg_keystroke_ms: number;
  hesitation_ms: number;
  backspace_count: number;
  active_call: boolean;
  is_new_recipient: boolean;
  amount: number;
  device_motion_variance: number;
}

export interface TransferEvaluateRequest {
  sender_name: string;
  sender_account: string;
  recipient_account: string;
  recipient_name: string;
  amount: number;
  note: string;
  telemetry: SessionTelemetry;
}

export interface ExplainabilityFlag {
  label: string;
  points: number;
  source: "behavioral" | "gnn";
  severity: "info" | "warning" | "critical";
}

export interface GraphNode {
  id: string;
  label: string;
  role: "normal" | "mule_feeder" | "mule_hub" | "sender" | "unknown";
  risk_score: number;
  is_flagged: boolean;
  is_target: boolean;
  account_age_days: number;
  in_degree: number;
  out_degree: number;
  total_inflow_egp: number;
  total_outflow_egp: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  amount_egp: number;
  velocity_mins: number;
  is_suspicious: boolean;
}

export interface SubgraphResponse {
  center_account: string;
  engine_mode: string;
  gnn_score: number;
  summary: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ModelMetrics {
  model_name: string;
  engine_mode: string;
  artifacts_loaded: boolean;
  roc_auc: number;
  pr_auc: number;
  precision: number;
  recall: number;
  f1_score: number;
}

export interface TrustedContactAlert {
  alert_id: string;
  transaction_id: string;
  timestamp: string;
  contact_name: string;
  contact_phone: string;
  channel: "telegram" | "simulated_dashboard";
  delivered: boolean;
  message: string;
}

export function formatAlertChannel(channel: TrustedContactAlert["channel"]): string {
  if (channel === "telegram") return "Telegram Bot Alert";
  return "SMS & WhatsApp Alert (Demo)";
}

export interface InterventionAction {
  status: "APPROVED" | "WARNING" | "FROZEN";
  risk_tier: "LOW" | "MEDIUM" | "HIGH";
  title: string;
  message: string;
  cooldown_seconds: number;
  friction_seconds: number;
  trusted_contact_alert: TrustedContactAlert | null;
}

export interface TransferEvaluationResponse {
  transaction_id: string;
  timestamp: string;
  sender_name: string;
  sender_account: string;
  recipient_account: string;
  recipient_name: string;
  amount: number;
  note: string;
  behavioral_score: number;
  gnn_score: number;
  final_score: number;
  risk_tier: "LOW" | "MEDIUM" | "HIGH";
  status: "APPROVED" | "WARNING" | "FROZEN";
  isolation_forest_raw: number;
  explainability_flags: ExplainabilityFlag[];
  intervention: InterventionAction;
  telemetry: SessionTelemetry;
  subgraph: SubgraphResponse;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

export async function evaluateTransfer(
  payload: TransferEvaluateRequest
): Promise<TransferEvaluationResponse> {
  const res = await fetch(`${API_BASE}/api/transfer/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Evaluation failed (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function fetchTransactions(): Promise<TransferEvaluationResponse[]> {
  const res = await fetch(`${API_BASE}/api/transactions`);
  if (!res.ok) throw new Error(`Failed to fetch transactions (${res.status})`);
  return res.json();
}

export async function fetchGraph(accountId: string): Promise<SubgraphResponse> {
  const res = await fetch(`${API_BASE}/api/graph/${encodeURIComponent(accountId)}`);
  if (!res.ok) throw new Error(`Failed to fetch graph (${res.status})`);
  return res.json();
}

export async function fetchAlerts(): Promise<TrustedContactAlert[]> {
  const res = await fetch(`${API_BASE}/api/alerts`);
  if (!res.ok) throw new Error(`Failed to fetch alerts (${res.status})`);
  return res.json();
}

export async function fetchModelMetrics(): Promise<ModelMetrics> {
  const res = await fetch(`${API_BASE}/api/model/metrics`);
  if (!res.ok) throw new Error(`Failed to fetch model metrics (${res.status})`);
  return res.json();
}
