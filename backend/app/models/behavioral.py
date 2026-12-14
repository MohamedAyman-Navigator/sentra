"""Model 1: Behavioral Anomaly Detection using Isolation Forest + Explainability."""

from __future__ import annotations

from dataclasses import dataclass
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from app.schemas import ExplainabilityFlag, SessionTelemetry


@dataclass
class BehavioralAssessment:
    score: int
    isolation_forest_raw: float
    flags: list[ExplainabilityFlag]


class BehavioralAnomalyDetector:
    """Trains an IsolationForest on Mohamed's 20 normal historical transfers at startup."""

    KNOWN_RECIPIENTS = {
        "EG-FAM-2001",  # Ahmed (Brother)
        "EG-FAM-2002",  # Sara (Sister)
        "EG-UTIL-3010",  # Cairo Electricity
        "EG-MERCH-4012",  # Local Supermarket
        "EG-USER-1002",  # Omar (Colleague)
    }

    def __init__(self, random_state: int = 42) -> None:
        self.random_state = random_state
        self.scaler = StandardScaler()
        self.model = IsolationForest(
            n_estimators=150,
            contamination=0.05,
            random_state=random_state,
        )
        self.history_rows: np.ndarray = np.empty((0, 8))
        self._baseline_min: float = 0.0
        self._baseline_max: float = 0.2
        self._fit_demo_user()

    @staticmethod
    def _to_feature_vector(t: SessionTelemetry) -> np.ndarray:
        return np.array(
            [
                1.0 if t.pasted_recipient else 0.0,
                float(t.avg_keystroke_ms),
                float(t.hesitation_ms),
                float(t.backspace_count),
                1.0 if t.active_call else 0.0,
                1.0 if t.is_new_recipient else 0.0,
                float(t.amount),
                float(t.device_motion_variance),
            ],
            dtype=np.float64,
        )

    def _generate_mohamed_history(self) -> np.ndarray:
        """Pre-seed demo user 'Mohamed' with 20 normal historical transfers.

        Baseline characteristics:
        - Steady typing speed: ~180-250ms/key
        - No paste (0)
        - Low hesitation: <3000ms (800-2600ms)
        - 0-1 backspaces
        - No active call (0)
        - Known recipients (is_new_recipient = 0)
        - Amount: 200-1500 EGP
        - Low device motion variance: 0.06-0.22
        """
        rng = np.random.default_rng(self.random_state)
        rows = []
        for _ in range(20):
            rows.append(
                [
                    0.0,  # pasted_recipient
                    float(rng.uniform(180.0, 250.0)),  # avg_keystroke_ms
                    float(rng.uniform(850.0, 2650.0)),  # hesitation_ms
                    float(rng.integers(0, 2)),  # backspace_count (0 or 1)
                    0.0,  # active_call
                    0.0,  # is_new_recipient
                    float(rng.uniform(200.0, 1500.0)),  # amount (EGP)
                    float(rng.uniform(0.06, 0.22)),  # device_motion_variance
                ]
            )
        return np.array(rows, dtype=np.float64)

    def _fit_demo_user(self) -> None:
        self.history_rows = self._generate_mohamed_history()
        x_scaled = self.scaler.fit_transform(self.history_rows)
        self.model.fit(x_scaled)
        baseline_scores = self.model.decision_function(x_scaled)
        self._baseline_min = float(np.min(baseline_scores))
        self._baseline_max = float(np.max(baseline_scores))

    def evaluate(self, telemetry: SessionTelemetry) -> BehavioralAssessment:
        vec = self._to_feature_vector(telemetry).reshape(1, -1)
        x_scaled = self.scaler.transform(vec)

        # IsolationForest decision_function: >0 is inlier, <0 is outlier.
        raw_df = float(self.model.decision_function(x_scaled)[0])

        # Convert decision_function to an anomaly score in [0, 50]
        # Normal history hovers around +0.02 .. +0.20; strong anomalies drop to -0.15 .. -0.35.
        normalized_if = float(np.clip((0.12 - raw_df) / 0.38, 0.0, 1.0))
        if_component = int(round(normalized_if * 35))

        # Additive explainable coercion signals (transparent to risk officers & mobile users)
        flags: list[ExplainabilityFlag] = []
        signal_points = 0

        if telemetry.active_call:
            pts = 25
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Active Call Detected (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="critical",
                )
            )

        if telemetry.pasted_recipient and telemetry.is_new_recipient:
            pts = 20
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Pasted New Recipient (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="critical",
                )
            )
        elif telemetry.pasted_recipient:
            pts = 10
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Pasted Recipient Account (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="warning",
                )
            )
        elif telemetry.is_new_recipient:
            pts = 10
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"First-Time Recipient (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="warning",
                )
            )

        if telemetry.amount >= 10000:
            pts = 18
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Amount 10x Above Baseline ({telemetry.amount:,.0f} EGP) (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="critical",
                )
            )
        elif telemetry.amount > 3000:
            pts = 10
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Unusually High Amount ({telemetry.amount:,.0f} EGP) (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="warning",
                )
            )

        if telemetry.hesitation_ms >= 6000:
            pts = 12
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"High Pre-Send Hesitation ({telemetry.hesitation_ms / 1000:.1f}s) (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="warning",
                )
            )
        elif telemetry.hesitation_ms >= 3500:
            pts = 6
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Elevated Hesitation ({telemetry.hesitation_ms / 1000:.1f}s) (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="info",
                )
            )

        if telemetry.backspace_count >= 4:
            pts = 8
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Erratic Corrections ({telemetry.backspace_count} backspaces) (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="warning",
                )
            )

        if telemetry.avg_keystroke_ms > 0 and (
            telemetry.avg_keystroke_ms < 110 or telemetry.avg_keystroke_ms > 380
        ):
            pts = 8
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Abnormal Typing Cadence ({telemetry.avg_keystroke_ms:.0f}ms/key) (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="warning",
                )
            )

        if telemetry.device_motion_variance >= 0.65:
            pts = 7
            signal_points += pts
            flags.append(
                ExplainabilityFlag(
                    label=f"Elevated Device Tremor/Motion (+{pts})",
                    points=pts,
                    source="behavioral",
                    severity="info",
                )
            )

        if raw_df < -0.02:
            flags.append(
                ExplainabilityFlag(
                    label=f"Isolation Forest Outlier (score {raw_df:.2f})",
                    points=if_component,
                    source="behavioral",
                    severity="warning" if raw_df > -0.10 else "critical",
                )
            )

        total_score = int(np.clip(if_component + signal_points, 0, 100))

        # Keep clean normal transactions firmly low-risk when no red flags fired
        if not flags and raw_df >= 0.0:
            total_score = min(total_score, 15)
            flags.append(
                ExplainabilityFlag(
                    label="Matches Mohamed's Behavioral Baseline",
                    points=0,
                    source="behavioral",
                    severity="info",
                )
            )

        return BehavioralAssessment(
            score=total_score,
            isolation_forest_raw=round(raw_df, 4),
            flags=flags,
        )
