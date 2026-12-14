"""Pytest suite verifying Sentra Dual-AI Risk Engine endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)


def test_health_endpoint():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["artifacts_loaded"] is True
    assert data["graph_accounts"] >= 20
    assert data["baseline_history_rows"] == 20


def test_model_metrics_endpoint():
    resp = client.get("/api/model/metrics")
    assert resp.status_code == 200
    data = resp.json()
    assert data["artifacts_loaded"] is True
    assert 0.7 <= data["roc_auc"] <= 1.0
    assert 0.3 <= data["f1_score"] <= 1.0
    assert data["precision"] > 0.0


def test_low_risk_normal_transfer():
    payload = {
        "sender_name": "Mohamed",
        "sender_account": "EG-USER-1001",
        "recipient_account": "EG-FAM-2001",
        "recipient_name": "Ahmed (Brother)",
        "amount": 500,
        "note": "Lunch split",
        "telemetry": {
            "pasted_recipient": False,
            "avg_keystroke_ms": 210,
            "hesitation_ms": 1500,
            "backspace_count": 0,
            "active_call": False,
            "is_new_recipient": False,
            "amount": 500,
            "device_motion_variance": 0.12,
        },
    }
    resp = client.post("/api/transfer/evaluate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["risk_tier"] == "LOW"
    assert data["status"] == "APPROVED"
    assert 0 <= data["final_score"] <= 39
    assert data["intervention"]["trusted_contact_alert"] is None


def test_medium_risk_warning_transfer():
    payload = {
        "sender_name": "Mohamed",
        "sender_account": "EG-USER-1001",
        "recipient_account": "EG-EXT-5555",
        "recipient_name": "New Contractor",
        "amount": 4500,
        "note": "Deposit",
        "telemetry": {
            "pasted_recipient": True,
            "avg_keystroke_ms": 240,
            "hesitation_ms": 5000,
            "backspace_count": 2,
            "active_call": True,
            "is_new_recipient": True,
            "amount": 4500,
            "device_motion_variance": 0.45,
        },
    }
    resp = client.post("/api/transfer/evaluate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["risk_tier"] == "MEDIUM"
    assert data["status"] == "WARNING"
    assert 40 <= data["final_score"] <= 69
    assert data["intervention"]["friction_seconds"] == 30


def test_high_risk_scam_transfer_and_mule_graph():
    payload = {
        "sender_name": "Mohamed",
        "sender_account": "EG-USER-1001",
        "recipient_account": "EG-MULE-9988",
        "recipient_name": "Bank Security Desk",
        "amount": 15000,
        "note": "Account verification transfer",
        "telemetry": {
            "pasted_recipient": True,
            "avg_keystroke_ms": 420,
            "hesitation_ms": 8500,
            "backspace_count": 5,
            "active_call": True,
            "is_new_recipient": True,
            "amount": 15000,
            "device_motion_variance": 0.85,
        },
    }
    resp = client.post("/api/transfer/evaluate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["risk_tier"] == "HIGH"
    assert data["status"] == "FROZEN"
    assert data["final_score"] >= 70
    assert data["gnn_score"] >= 75
    assert data["behavioral_score"] >= 70
    assert data["intervention"]["cooldown_seconds"] == 900
    assert data["intervention"]["trusted_contact_alert"] is not None

    # Verify /api/graph/{account_id} returns the money-mule ring
    graph_resp = client.get("/api/graph/EG-MULE-9988")
    assert graph_resp.status_code == 200
    graph_data = graph_resp.json()
    flagged_nodes = [n for n in graph_data["nodes"] if n["is_flagged"]]
    assert len(flagged_nodes) >= 6  # 5 feeders + 1 hub

    # Verify /api/transactions returns recent transfers
    tx_resp = client.get("/api/transactions")
    assert tx_resp.status_code == 200
    assert len(tx_resp.json()) >= 3
