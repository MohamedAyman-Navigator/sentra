import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wifi,
} from "lucide-react";
import { evaluateTransfer, formatAlertChannel, TransferEvaluationResponse } from "../lib/api";

const KNOWN_RECIPIENTS = new Set([
  "EG-FAM-2001",
  "EG-FAM-2002",
  "EG-UTIL-3010",
  "EG-MERCH-4012",
  "EG-USER-1002",
]);

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function MobileBankPage() {
  // Transfer form state
  const [recipientAccount, setRecipientAccount] = useState("EG-FAM-2001");
  const [recipientName, setRecipientName] = useState("Ahmed (Brother)");
  const [amount, setAmount] = useState("500");
  const [note, setNote] = useState("Monthly family share");

  // Silent SDK Telemetry state
  const [activeCall, setActiveCall] = useState(false);
  const [pastedRecipient, setPastedRecipient] = useState(false);
  const [backspaceCount, setBackspaceCount] = useState(0);
  const [avgKeystrokeMs, setAvgKeystrokeMs] = useState(210);
  const [hesitationMs, setHesitationMs] = useState(1450);
  const [deviceMotionVar, setDeviceMotionVar] = useState(0.12);
  const [presetOverrideTelemetry, setPresetOverrideTelemetry] = useState(false);

  const lastKeyTimeRef = useRef<number | null>(null);
  const keystrokeSamplesRef = useRef<number[]>([]);
  const interactionStartRef = useRef<number>(Date.now());

  // Submission & intervention state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TransferEvaluationResponse | null>(null);
  const [frictionCountdown, setFrictionCountdown] = useState(0);
  const [cooldownCountdown, setCooldownCountdown] = useState(0);
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);

  const normalizedAcc = recipientAccount.trim().toUpperCase();
  const isNewRecipient = normalizedAcc.length > 0 && !KNOWN_RECIPIENTS.has(normalizedAcc);

  // Live countdown for Medium-Risk 30s friction & High-Risk 15m cool-off
  useEffect(() => {
    if (frictionCountdown <= 0 && cooldownCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setFrictionCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldownCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [frictionCountdown, cooldownCountdown]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    setPresetOverrideTelemetry(false);
    const now = performance.now();
    if (e.key === "Backspace") {
      setBackspaceCount((c) => c + 1);
    } else if (e.key.length === 1) {
      if (lastKeyTimeRef.current !== null) {
        const delta = now - lastKeyTimeRef.current;
        if (delta > 20 && delta < 2500) {
          keystrokeSamplesRef.current.push(delta);
          const avg =
            keystrokeSamplesRef.current.reduce((a, b) => a + b, 0) /
            keystrokeSamplesRef.current.length;
          setAvgKeystrokeMs(Math.round(avg));
        }
      }
      lastKeyTimeRef.current = now;
    }
  };

  const handleRecipientPaste = () => {
    setPresetOverrideTelemetry(false);
    setPastedRecipient(true);
    setDeviceMotionVar((v) => Math.max(v, 0.35));
  };

  const applyNormalPreset = () => {
    setResult(null);
    setError(null);
    setOverrideConfirmed(false);
    setRecipientAccount("EG-FAM-2001");
    setRecipientName("Ahmed (Brother)");
    setAmount("500");
    setNote("Family transfer");
    setActiveCall(false);
    setPastedRecipient(false);
    setBackspaceCount(0);
    setAvgKeystrokeMs(212);
    setHesitationMs(1400);
    setDeviceMotionVar(0.11);
    setPresetOverrideTelemetry(true);
    keystrokeSamplesRef.current = [];
    lastKeyTimeRef.current = null;
    interactionStartRef.current = Date.now();
  };

  const applyScamPreset = () => {
    setResult(null);
    setError(null);
    setOverrideConfirmed(false);
    setRecipientAccount("EG-MULE-9988");
    setRecipientName("Bank Fraud Desk (Caller)");
    setAmount("15000");
    setNote("Urgent account protection transfer");
    setActiveCall(true);
    setPastedRecipient(true);
    setBackspaceCount(5);
    setAvgKeystrokeMs(430);
    setHesitationMs(8600);
    setDeviceMotionVar(0.84);
    setPresetOverrideTelemetry(true);
    keystrokeSamplesRef.current = [];
    lastKeyTimeRef.current = null;
    interactionStartRef.current = Date.now();
  };

  const resetForm = () => {
    setResult(null);
    setError(null);
    setOverrideConfirmed(false);
    setFrictionCountdown(0);
    setCooldownCountdown(0);
    interactionStartRef.current = Date.now();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!normalizedAcc || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Please enter a valid recipient account and EGP amount.");
      return;
    }

    setLoading(true);
    setError(null);

    const measuredHesitation = presetOverrideTelemetry
      ? hesitationMs
      : Math.min(25000, Math.max(900, Date.now() - interactionStartRef.current));

    try {
      const response = await evaluateTransfer({
        sender_name: "Mohamed",
        sender_account: "EG-USER-1001",
        recipient_account: normalizedAcc,
        recipient_name: recipientName.trim() || "Unknown Recipient",
        amount: numericAmount,
        note: note.trim(),
        telemetry: {
          pasted_recipient: pastedRecipient,
          avg_keystroke_ms: avgKeystrokeMs,
          hesitation_ms: measuredHesitation,
          backspace_count: backspaceCount,
          active_call: activeCall,
          is_new_recipient: isNewRecipient,
          amount: numericAmount,
          device_motion_variance: activeCall ? Math.max(deviceMotionVar, 0.55) : deviceMotionVar,
        },
      });
      setResult(response);
      if (response.status === "WARNING") {
        setFrictionCountdown(response.intervention.friction_seconds || 30);
      } else if (response.status === "FROZEN") {
        setCooldownCountdown(response.intervention.cooldown_seconds || 900);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to Sentra Risk Engine on http://127.0.0.1:8000"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-8 px-4 py-8 lg:flex-row lg:items-start">
      {/* Centered Mobile Phone Viewport Frame */}
      <div className="relative w-full max-w-[390px] rounded-[44px] border-[8px] border-slate-800 bg-slate-950 p-3 shadow-2xl shadow-cyan-950/50">
        {/* Phone Dynamic Notch */}
        <div className="mx-auto mb-2 h-5 w-28 rounded-full bg-slate-900" />

        {/* Subtle Top Status Bar + Pitch Toggle ("Simulate Active Call") */}
        <div className="mb-3 flex items-center justify-between px-2 text-[11px] text-slate-400">
          <span className="font-semibold text-slate-200">9:41</span>
          <button
            type="button"
            onClick={() => setActiveCall((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
              activeCall
                ? "animate-pulse bg-red-500/20 text-red-300 ring-1 ring-red-500/60"
                : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`}
            title="Toggle simulated active phone call for live pitching"
          >
            {activeCall ? (
              <>
                <PhoneCall className="h-3 w-3 text-red-400" />
                <span>Active Call: ON</span>
              </>
            ) : (
              <>
                <PhoneOff className="h-3 w-3" />
                <span>Simulate Active Call</span>
              </>
            )}
          </button>
          <div className="flex items-center gap-1">
            <Wifi className="h-3.5 w-3.5 text-slate-300" />
            <span className="text-[10px]">5G</span>
          </div>
        </div>

        {/* Phone Screen Content */}
        <div className="min-h-[640px] rounded-[30px] border border-slate-800/90 bg-gradient-to-b from-slate-900 to-slate-950 p-4">
          {/* App Header */}
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-400">NileBank Mobile</p>
              <h1 className="text-base font-bold text-white">Welcome, Mohamed</h1>
            </div>
            <div className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
              <Shield className="h-3 w-3" />
              <span>Sentra SDK</span>
            </div>
          </div>

          {/* Balance Card */}
          <div className="mb-4 rounded-2xl bg-gradient-to-br from-cyan-600 via-blue-700 to-indigo-900 p-4 shadow-lg">
            <div className="flex items-center justify-between text-[11px] text-cyan-100/80">
              <span>Main Checking · EG-USER-1001</span>
              <span>EGP</span>
            </div>
            <div className="mt-1 text-2xl font-bold tracking-tight text-white">
              48,750.00 <span className="text-sm font-normal text-cyan-100">EGP</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-cyan-100/85">
              <Lock className="h-3 w-3" />
              <span>Protected by Real-Time APP Fraud Shield</span>
            </div>
          </div>

          {/* === RESULT STATE 1: INSTANT APPROVAL === */}
          {result && (result.status === "APPROVED" || overrideConfirmed) && (
            <div className="flex flex-col items-center rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-5 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                {overrideConfirmed ? "Confirmed After Review" : "Instant Approval · Low Risk"}
              </span>
              <h2 className="mt-2 text-lg font-bold text-white">
                {result.amount.toLocaleString()} EGP Sent
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                To <span className="font-semibold text-white">{result.recipient_name}</span> (
                {result.recipient_account})
              </p>

              <div className="mt-4 grid w-full grid-cols-3 gap-2 rounded-xl bg-slate-900/80 p-2.5 text-center">
                <div>
                  <div className="text-[10px] text-slate-400">Behavioral</div>
                  <div className="text-sm font-bold text-emerald-400">{result.behavioral_score}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">GNN Mule</div>
                  <div className="text-sm font-bold text-emerald-400">{result.gnn_score}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Final Risk</div>
                  <div className="text-sm font-bold text-white">{result.final_score}/100</div>
                </div>
              </div>

              <div className="mt-4 flex w-full flex-col gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Make Another Transfer
                </button>
                <Link
                  to="/dashboard"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  View in Bank Dashboard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* === RESULT STATE 2: MEDIUM-RISK WARNING MODAL (30s FRICTION) === */}
          {result && result.status === "WARNING" && !overrideConfirmed && (
            <div className="flex flex-col rounded-2xl border border-amber-500/40 bg-amber-950/30 p-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Medium Risk · Score {result.final_score}/100
                  </span>
                  <h2 className="text-sm font-bold text-white">{result.intervention.title}</h2>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-amber-100/90">
                {result.intervention.message}
              </p>

              {/* Explainability Badges */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {result.explainability_flags.slice(0, 4).map((f, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200"
                  >
                    {f.label}
                  </span>
                ))}
              </div>

              {/* 30-second Friction Timer */}
              <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-900/80 px-3 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Clock className="h-4 w-4 text-amber-400" />
                  <span>Safety Pause</span>
                </div>
                <span className="font-mono text-sm font-bold text-amber-300">
                  {frictionCountdown > 0 ? `${frictionCountdown}s remaining` : "Ready to decide"}
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  Cancel Transfer &amp; Stay Safe
                </button>
                <button
                  type="button"
                  disabled={frictionCountdown > 0}
                  onClick={() => setOverrideConfirmed(true)}
                  className="w-full rounded-xl border border-slate-700 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {frictionCountdown > 0
                    ? `Proceed Anyway (${frictionCountdown}s)`
                    : "I Verified Independently — Proceed"}
                </button>
              </div>
            </div>
          )}

          {/* === RESULT STATE 3: HIGH-RISK 15-MINUTE COOL-OFF SHIELD === */}
          {result && result.status === "FROZEN" && (
            <div className="flex flex-col rounded-2xl border border-red-500/50 bg-gradient-to-b from-red-950/60 to-slate-950 p-4 shadow-lg shadow-red-950/40">
              <div className="flex items-center gap-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-red-400 ring-2 ring-red-500/40">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
                    FROZEN · HIGH RISK ({result.final_score}/100)
                  </span>
                  <h2 className="mt-0.5 text-sm font-bold text-white">
                    15-Minute Cool-Off Shield
                  </h2>
                </div>
              </div>

              {/* Ticking 15:00 Cool-Off Countdown */}
              <div className="mt-3 flex items-center justify-between rounded-xl border border-red-500/30 bg-red-950/50 px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-red-300">
                    Cool-Off Lock Active
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {result.amount.toLocaleString()} EGP → {result.recipient_account}
                  </div>
                </div>
                <div className="font-mono text-xl font-black text-red-300">
                  {formatTimer(cooldownCountdown)}
                </div>
              </div>

              {/* Trusted Contact Alert Card */}
              {result.intervention.trusted_contact_alert && (
                <div className="mt-3 rounded-xl border border-cyan-500/30 bg-cyan-950/30 p-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                    <UserCheck className="h-4 w-4" />
                    <span>Trusted Contact Alerted</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                    Notified{" "}
                    <span className="font-semibold text-white">
                      {result.intervention.trusted_contact_alert.contact_name}
                    </span>{" "}
                    ({result.intervention.trusted_contact_alert.contact_phone}) via{" "}
                    <span className="font-semibold text-cyan-300">
                      {formatAlertChannel(result.intervention.trusted_contact_alert.channel)}
                    </span>{" "}
                    to call and verify your safety.
                  </p>
                </div>
              )}

              {/* Dual-AI Score Breakdown */}
              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-slate-900/90 p-2">
                  <div className="text-[10px] text-slate-400">Behavioral AI (55%)</div>
                  <div className="text-base font-bold text-red-400">
                    {result.behavioral_score}/100
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/90 p-2">
                  <div className="text-[10px] text-slate-400">GNN Money-Mule (45%)</div>
                  <div className="text-base font-bold text-red-400">{result.gnn_score}/100</div>
                </div>
              </div>

              {/* Flags */}
              <div className="mt-3 flex flex-wrap gap-1">
                {result.explainability_flags.slice(0, 4).map((f, idx) => (
                  <span
                    key={idx}
                    className="rounded border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 text-[10px] text-red-200"
                  >
                    {f.label}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <Link
                  to="/dashboard"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-red-500 py-2.5 text-xs font-bold text-white hover:bg-red-400"
                >
                  Inspect Mule Ring in Dashboard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full rounded-xl border border-slate-700 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Dismiss &amp; Return to Transfer
                </button>
              </div>
            </div>
          )}

          {/* === TRANSFER FORM === */}
          {!result && (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Recipient Account / IBAN Alias
                </label>
                <input
                  type="text"
                  value={recipientAccount}
                  onChange={(e) => {
                    setPresetOverrideTelemetry(false);
                    setRecipientAccount(e.target.value);
                  }}
                  onKeyDown={handleKeyDown}
                  onPaste={handleRecipientPaste}
                  placeholder="e.g. EG-FAM-2001 or EG-MULE-9988"
                  className="w-full rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2.5 font-mono text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ahmed"
                    className="w-full rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Amount (EGP)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="w-full rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2.5 text-xs font-bold text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Transfer Note
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Optional reference"
                  className="w-full rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-[11px] text-red-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 transition hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{loading ? "Analyzing with Dual-AI..." : "Send Transfer"}</span>
              </button>

              {/* Quick-Fill Demo Presets */}
              <div className="pt-2 border-t border-slate-800/80">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Live Pitch Quick-Fill Presets
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={applyNormalPreset}
                    className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-left text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                  >
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      Normal Transfer (Ahmed - 500 EGP)
                    </span>
                    <span className="text-[10px] text-emerald-400">LOW</span>
                  </button>

                  <button
                    type="button"
                    onClick={applyScamPreset}
                    className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-left text-[11px] font-semibold text-red-200 transition hover:bg-red-500/20"
                  >
                    <span className="flex items-center gap-1.5">
                      <ShieldAlert className="h-4 w-4 text-red-400" />
                      Scam Scenario (EG-MULE-9988 - 15,000 EGP)
                    </span>
                    <span className="text-[10px] text-red-400">HIGH</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Side Panel: Live Silent SDK Telemetry Monitor (visible alongside phone on desktop) */}
      <div className="w-full max-w-md space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Silent SDK Telemetry Stream</h2>
            <span className="flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300">
              <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" />
              Capturing Live
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Embedded inside the banking app, Sentra silently captures behavioral coercion cues
            without adding friction to normal users.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[10px] uppercase text-slate-400">Active Phone Call</div>
              <div className={`mt-1 font-bold ${activeCall ? "text-red-400" : "text-emerald-400"}`}>
                {activeCall ? "DETECTED (Coercion Risk)" : "None"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[10px] uppercase text-slate-400">Recipient Pasted</div>
              <div
                className={`mt-1 font-bold ${pastedRecipient ? "text-amber-400" : "text-emerald-400"}`}
              >
                {pastedRecipient ? "Yes (onPaste)" : "No (Typed)"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[10px] uppercase text-slate-400">Keystroke Cadence</div>
              <div className="mt-1 font-mono font-bold text-slate-100">{avgKeystrokeMs} ms/key</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[10px] uppercase text-slate-400">Backspaces</div>
              <div className="mt-1 font-mono font-bold text-slate-100">{backspaceCount}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[10px] uppercase text-slate-400">Recipient Familiarity</div>
              <div
                className={`mt-1 font-bold ${isNewRecipient ? "text-amber-400" : "text-emerald-400"}`}
              >
                {isNewRecipient ? "First-Time Account" : "Known Contact"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[10px] uppercase text-slate-400">Device Motion Var.</div>
              <div className="mt-1 font-mono font-bold text-slate-100">
                {deviceMotionVar.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 text-xs text-slate-300">
          <h3 className="font-bold text-white">Try All 3 Intervention Tiers</h3>
          <ul className="mt-2 space-y-1.5 text-slate-400">
            <li>
              <span className="font-semibold text-emerald-400">LOW (0–39):</span> Click{" "}
              <em>Normal Transfer</em> and Send → Instant Approval.
            </li>
            <li>
              <span className="font-semibold text-amber-400">MEDIUM (40–69):</span> Type a new
              account (e.g. <code className="text-slate-200">EG-EXT-5555</code>), amount{" "}
              <code className="text-slate-200">4500</code>, toggle Active Call ON → 30s Safety Pause.
            </li>
            <li>
              <span className="font-semibold text-red-400">HIGH (70–100):</span> Click{" "}
              <em>Scam Scenario</em> and Send → 15-Minute Cool-Off Shield + Trusted Contact Alert.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
