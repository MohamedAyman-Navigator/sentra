"""Pydantic schemas for Sentra API requests and responses."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class SessionTelemetry(BaseModel):
    pasted_recipient: bool = Field(default=False, description="Whether recipient account was pasted")
    avg_keystroke_ms: float = Field(default=210.0, ge=0, description="Average inter-keystroke latency in ms")
    hesitation_ms: float = Field(default=1800.0, ge=0, description="Time spent hesitating before tapping Send (ms)")
    backspace_count: int = Field(default=0, ge=0, description="Number of backspaces during entry")
    active_call: bool = Field(default=False, description="Whether an active phone/VoIP call was detected")
    is_new_recipient: bool = Field(default=False, description="Whether recipient is unseen in sender's history")
    amount: float = Field(..., gt=0, description="Transfer amount in EGP")
    device_motion_variance: float = Field(
        default=0.12, ge=0, description="Accelerometer/gyro variance indicating trembling or hurried movement"
    )


class TransferEvaluateRequest(BaseModel):
    sender_name: str = Field(default="Mohamed")
    sender_account: str = Field(default="EG-USER-1001")
    recipient_account: str = Field(..., min_length=2, description="Target account ID or IBAN alias")
    recipient_name: str = Field(default="Unknown Recipient")
    amount: float = Field(..., gt=0, description="Transfer amount in EGP")
    note: str = Field(default="")
    telemetry: SessionTelemetry


class ExplainabilityFlag(BaseModel):
    label: str
    points: int
    source: Literal["behavioral", "gnn"]
    severity: Literal["info", "warning", "critical"]


class GraphNode(BaseModel):
    id: str
    label: str
    role: Literal["normal", "mule_feeder", "mule_hub", "sender", "unknown"]
    risk_score: int
    is_flagged: bool
    is_target: bool = False
    account_age_days: int
    in_degree: int
    out_degree: int
    total_inflow_egp: float
    total_outflow_egp: float


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    amount_egp: float
    velocity_mins: int
    is_suspicious: bool


class SubgraphResponse(BaseModel):
    center_account: str
    engine_mode: str
    gnn_score: int
    summary: str
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class ModelMetricsResponse(BaseModel):
    model_name: str
    engine_mode: str
    artifacts_loaded: bool
    roc_auc: float
    pr_auc: float
    precision: float
    recall: float
    f1_score: float


class TrustedContactAlert(BaseModel):
    alert_id: str
    transaction_id: str
    timestamp: str
    contact_name: str
    contact_phone: str
    channel: Literal["telegram", "simulated_dashboard"]
    delivered: bool
    message: str


class InterventionAction(BaseModel):
    status: Literal["APPROVED", "WARNING", "FROZEN"]
    risk_tier: Literal["LOW", "MEDIUM", "HIGH"]
    title: str
    message: str
    cooldown_seconds: int = 0
    friction_seconds: int = 0
    trusted_contact_alert: TrustedContactAlert | None = None


class TransferEvaluationResponse(BaseModel):
    transaction_id: str
    timestamp: str
    sender_name: str
    sender_account: str
    recipient_account: str
    recipient_name: str
    amount: float
    note: str
    behavioral_score: int = Field(..., ge=0, le=100)
    gnn_score: int = Field(..., ge=0, le=100)
    final_score: int = Field(..., ge=0, le=100)
    risk_tier: Literal["LOW", "MEDIUM", "HIGH"]
    status: Literal["APPROVED", "WARNING", "FROZEN"]
    isolation_forest_raw: float
    explainability_flags: list[ExplainabilityFlag]
    intervention: InterventionAction
    telemetry: SessionTelemetry
    subgraph: SubgraphResponse
