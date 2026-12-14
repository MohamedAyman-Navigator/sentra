"""FastAPI entrypoint for Sentra Real-Time Coercion & Money-Mule Fraud Shield."""

from __future__ import annotations

from contextlib import asynccontextmanager
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.schemas import (
    ModelMetricsResponse,
    SubgraphResponse,
    TransferEvaluateRequest,
    TransferEvaluationResponse,
    TrustedContactAlert,
)
from app.services.risk_engine import AegisRiskEngine

load_dotenv()

risk_engine: AegisRiskEngine | None = None


def get_engine() -> AegisRiskEngine:
    global risk_engine
    if risk_engine is None:
        risk_engine = AegisRiskEngine()
    return risk_engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Train IsolationForest on Mohamed's 20 normal transfers + build/score 50-account GNN graph
    get_engine()
    yield


app = FastAPI(
    title="Sentra — Real-Time Coercion & Money-Mule Fraud Shield",
    version="1.0.0",
    description="Dual-AI Risk Engine targeting Authorized Push Payment (APP) fraud.",
    lifespan=lifespan,
)

cors_origins_env = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
)
allowed_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "service": "Sentra Dual-AI Risk Engine",
        "status": "running",
        "docs": "http://127.0.0.1:8000/docs",
        "health": "http://127.0.0.1:8000/api/health",
        "frontend_mobile": "http://localhost:5173/mobile",
        "frontend_dashboard": "http://localhost:5173/dashboard",
    }


@app.get("/api/health")
def health_check() -> dict[str, object]:
    engine = get_engine()
    return {
        "status": "ok",
        "service": "Sentra Dual-AI Risk Engine",
        "gnn_engine": engine.gnn_model.engine_mode,
        "artifacts_loaded": engine.gnn_model.artifacts_loaded,
        "graph_accounts": engine.gnn_model.total_loaded_accounts,
        "graph_edges": engine.gnn_model.total_loaded_edges,
        "baseline_history_rows": int(engine.behavioral_model.history_rows.shape[0]),
    }


@app.get("/api/model/metrics", response_model=ModelMetricsResponse)
def get_model_metrics() -> ModelMetricsResponse:
    """Return real test-set evaluation metrics (ROC-AUC, F1, Precision, Recall, PR-AUC) for the trained GraphSAGE model."""
    return get_engine().get_model_metrics()


@app.post("/api/transfer/evaluate", response_model=TransferEvaluationResponse)
def evaluate_transfer(payload: TransferEvaluateRequest) -> TransferEvaluationResponse:
    """Run Behavioral Isolation Forest + Money-Mule GNN, store transaction, and return full risk breakdown."""
    return get_engine().evaluate_transfer(payload)


@app.get("/api/transactions", response_model=list[TransferEvaluationResponse])
def list_transactions() -> list[TransferEvaluationResponse]:
    """Return recent evaluated transfers for the Bank Risk Officer Dashboard."""
    return get_engine().list_transactions()


@app.get("/api/graph/{account_id}", response_model=SubgraphResponse)
def get_account_graph(account_id: str) -> SubgraphResponse:
    """Return the recipient's local network subgraph for interactive visualization."""
    return get_engine().get_graph(account_id)


@app.get("/api/alerts", response_model=list[TrustedContactAlert])
def list_alerts() -> list[TrustedContactAlert]:
    """Return triggered Trusted Contact alerts for High-Risk frozen transfers."""
    return get_engine().list_alerts()
