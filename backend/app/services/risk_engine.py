"""Dual-AI Risk Fusion Engine & In-Memory Transaction Store."""

from __future__ import annotations

from datetime import datetime, timezone
import uuid

from app.models.behavioral import BehavioralAnomalyDetector
from app.models.gnn_mule import MoneyMuleGNN
from app.schemas import (
    InterventionAction,
    ModelMetricsResponse,
    SessionTelemetry,
    SubgraphResponse,
    TransferEvaluateRequest,
    TransferEvaluationResponse,
    TrustedContactAlert,
)
from app.services.alerts import TrustedContactAlertService


class AegisRiskEngine:
    """Combines Model 1 (Isolation Forest) and Model 2 (GraphSAGE) into tiered APP-fraud interventions."""

    def __init__(self) -> None:
        self.behavioral_model = BehavioralAnomalyDetector(random_state=42)
        self.gnn_model = MoneyMuleGNN()
        self.alert_service = TrustedContactAlertService()
        self.transactions: list[TransferEvaluationResponse] = []
        self._seed_initial_feed()

    def _seed_initial_feed(self) -> None:
        """Seed one benign historical transfer so the Bank Dashboard has an immediate baseline entry."""
        seed_req = TransferEvaluateRequest(
            sender_name="Mohamed",
            sender_account="EG-USER-1001",
            recipient_account="EG-FAM-2001",
            recipient_name="Ahmed (Brother)",
            amount=500.0,
            note="Monthly family share",
            telemetry=SessionTelemetry(
                pasted_recipient=False,
                avg_keystroke_ms=215.0,
                hesitation_ms=1450.0,
                backspace_count=0,
                active_call=False,
                is_new_recipient=False,
                amount=500.0,
                device_motion_variance=0.11,
            ),
        )
        self.evaluate_transfer(seed_req)

    def evaluate_transfer(self, req: TransferEvaluateRequest) -> TransferEvaluationResponse:
        # Ensure telemetry amount stays synced with request amount
        telemetry = req.telemetry.model_copy(update={"amount": req.amount})

        # Run Model 1: Behavioral Anomaly Detection (Isolation Forest)
        behavioral_res = self.behavioral_model.evaluate(telemetry)

        # Run Model 2: Money-Mule Detection (GraphSAGE GNN)
        gnn_res = self.gnn_model.evaluate(
            recipient_account=req.recipient_account,
            sender_account=req.sender_account,
        )

        # Risk Fusion Formula: final_score = round(0.55 * behavioral_score + 0.45 * gnn_score)
        final_score = int(round(0.55 * behavioral_res.score + 0.45 * gnn_res.score))
        final_score = max(0, min(100, final_score))

        tx_id = f"TX-{uuid.uuid4().hex[:8].upper()}"
        timestamp = datetime.now(timezone.utc).isoformat()

        # Tiered Intervention
        if final_score <= 39:
            risk_tier = "LOW"
            status = "APPROVED"
            intervention = InterventionAction(
                status="APPROVED",
                risk_tier="LOW",
                title="Transfer Approved Instantly",
                message=(
                    f"{req.amount:,.0f} EGP has been sent to {req.recipient_name} "
                    f"({req.recipient_account}). Behavioral & network signals are clean."
                ),
                cooldown_seconds=0,
                friction_seconds=0,
                trusted_contact_alert=None,
            )
        elif final_score <= 69:
            risk_tier = "MEDIUM"
            status = "WARNING"
            intervention = InterventionAction(
                status="WARNING",
                risk_tier="MEDIUM",
                title="Pause & Verify — Unusual Activity Detected",
                message=(
                    "Sentra detected elevated coercion or recipient risk signals. "
                    "If someone on the phone is instructing you to make this transfer, hang up now. "
                    "Please review the recipient details during the 30-second safety pause."
                ),
                cooldown_seconds=0,
                friction_seconds=30,
                trusted_contact_alert=None,
            )
        else:
            risk_tier = "HIGH"
            status = "FROZEN"
            alert = self.alert_service.trigger_alert(
                transaction_id=tx_id,
                sender_name=req.sender_name,
                recipient_account=req.recipient_account,
                amount=req.amount,
                final_score=final_score,
            )
            intervention = InterventionAction(
                status="FROZEN",
                risk_tier="HIGH",
                title="15-Minute Cool-Off Shield Activated",
                message=(
                    "This transfer was automatically frozen due to high-confidence APP scam & money-mule indicators. "
                    f"Your Trusted Contact ({alert.contact_name}) has been alerted to verify your safety."
                ),
                cooldown_seconds=900,
                friction_seconds=0,
                trusted_contact_alert=alert,
            )

        all_flags = behavioral_res.flags + gnn_res.flags
        response = TransferEvaluationResponse(
            transaction_id=tx_id,
            timestamp=timestamp,
            sender_name=req.sender_name,
            sender_account=req.sender_account,
            recipient_account=req.recipient_account.strip().upper(),
            recipient_name=req.recipient_name,
            amount=req.amount,
            note=req.note,
            behavioral_score=behavioral_res.score,
            gnn_score=gnn_res.score,
            final_score=final_score,
            risk_tier=risk_tier,
            status=status,
            isolation_forest_raw=behavioral_res.isolation_forest_raw,
            explainability_flags=all_flags,
            intervention=intervention,
            telemetry=telemetry,
            subgraph=gnn_res.subgraph,
        )
        self.transactions.insert(0, response)
        # Keep recent 100 transactions in memory
        if len(self.transactions) > 100:
            self.transactions = self.transactions[:100]
        return response

    def list_transactions(self) -> list[TransferEvaluationResponse]:
        return list(self.transactions)

    def get_graph(self, account_id: str) -> SubgraphResponse:
        return self.gnn_model.get_subgraph(account_id)

    def list_alerts(self) -> list[TrustedContactAlert]:
        return self.alert_service.list_alerts()

    def get_model_metrics(self) -> ModelMetricsResponse:
        return self.gnn_model.get_metrics()
