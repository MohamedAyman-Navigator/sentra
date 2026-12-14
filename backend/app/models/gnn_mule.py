"""Model 2: Money-Mule Detection via Trained PyTorch Geometric GraphSAGE (IBM AML)."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import pickle
import sys
import numpy as np
import torch
from torch_geometric.utils import to_undirected

from app.schemas import (
    ExplainabilityFlag,
    GraphEdge,
    GraphNode,
    ModelMetricsResponse,
    SubgraphResponse,
)

# Ensure backend/ root is importable for gnn_model.py
BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from gnn_model import GraphSAGE  # noqa: E402


@dataclass
class GNNAssessment:
    score: int
    engine_mode: str
    flags: list[ExplainabilityFlag]
    subgraph: SubgraphResponse


class MoneyMuleGNN:
    """Loads trained GraphSAGE weights + StandardScaler and runs live PyG inference on IBM AML subgraphs."""

    MODELS_DIR = BACKEND_ROOT / "models"
    MULE_DEMO_ALIASES = {
        "EG-MULE-9988",
        "EG-MULE-7701",
        "EG-MULE-7702",
        "EG-MULE-7703",
        "EG-MULE-7704",
        "EG-MULE-7705",
    }
    NORMAL_DEMO_ALIASES = {
        "EG-FAM-2001",
        "EG-FAM-2002",
        "EG-UTIL-3010",
        "EG-MERCH-4012",
        "EG-USER-1002",
        "EG-USER-1001",
    }

    def __init__(self) -> None:
        self.device = torch.device("cpu")
        self.engine_mode = "PyTorch Geometric GraphSAGE (graphsage_aml.pt)"
        self.model = GraphSAGE().to(self.device)
        self.scaler = None
        self.metrics: dict[str, float] = {
            "roc_auc": 0.0,
            "pr_auc": 0.0,
            "precision": 0.0,
            "recall": 0.0,
            "f1_score": 0.0,
        }
        self.demo_subgraphs: dict[str, dict] = {}
        self.artifacts_loaded = False
        self._load_artifacts()

    def _load_artifacts(self) -> None:
        model_path = self.MODELS_DIR / "graphsage_aml.pt"
        scaler_path = self.MODELS_DIR / "scaler.pkl"
        metrics_path = self.MODELS_DIR / "metrics.json"
        subgraphs_path = self.MODELS_DIR / "demo_subgraphs.json"

        state_dict = torch.load(model_path, map_location=self.device, weights_only=True)
        self.model.load_state_dict(state_dict)
        self.model.eval()

        with scaler_path.open("rb") as f:
            self.scaler = pickle.load(f)

        self.metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
        self.demo_subgraphs = json.loads(subgraphs_path.read_text(encoding="utf-8"))
        self.artifacts_loaded = True

    @property
    def total_loaded_accounts(self) -> int:
        return sum(len(cluster.get("nodes", [])) for cluster in self.demo_subgraphs.values())

    @property
    def total_loaded_edges(self) -> int:
        return sum(len(cluster.get("edges", [])) for cluster in self.demo_subgraphs.values())

    def get_metrics(self) -> ModelMetricsResponse:
        return ModelMetricsResponse(
            model_name="GraphSAGE (IBM AML Test Set)",
            engine_mode=self.engine_mode,
            artifacts_loaded=self.artifacts_loaded,
            roc_auc=float(self.metrics.get("roc_auc", 0.0)),
            pr_auc=float(self.metrics.get("pr_auc", 0.0)),
            precision=float(self.metrics.get("precision", 0.0)),
            recall=float(self.metrics.get("recall", 0.0)),
            f1_score=float(self.metrics.get("f1_score", 0.0)),
        )

    def _resolve_cluster_key(self, account_id: str) -> str | None:
        """Map demo aliases or real IBM AML account IDs to mule_cluster or normal_cluster."""
        acc = account_id.strip().upper()
        if acc in self.MULE_DEMO_ALIASES:
            return "mule_cluster"
        if acc in self.NORMAL_DEMO_ALIASES:
            return "normal_cluster"

        for cluster_key in ("mule_cluster", "normal_cluster"):
            cluster = self.demo_subgraphs.get(cluster_key, {})
            if any(str(n["id"]).upper() == acc for n in cluster.get("nodes", [])):
                return cluster_key
        return None

    def _run_pyg_inference(self, cluster: dict) -> dict[str, float]:
        """Run live PyTorch Geometric GraphSAGE inference on a cluster's nodes and edges."""
        nodes = cluster["nodes"]
        edges = cluster["edges"]
        id_to_idx = {str(n["id"]): idx for idx, n in enumerate(nodes)}

        # Features in demo_subgraphs.json are already log1p-transformed monetary features + degrees
        raw_x = np.array([n["features"] for n in nodes], dtype=np.float64)
        scaled_x = self.scaler.transform(raw_x).astype(np.float32)
        x_tensor = torch.tensor(scaled_x, dtype=torch.float32, device=self.device)

        src_list: list[int] = []
        dst_list: list[int] = []
        for e in edges:
            s_id, t_id = str(e["source"]), str(e["target"])
            if s_id in id_to_idx and t_id in id_to_idx:
                src_list.append(id_to_idx[s_id])
                dst_list.append(id_to_idx[t_id])

        if src_list:
            directed = torch.tensor([src_list, dst_list], dtype=torch.long, device=self.device)
            edge_index = to_undirected(directed, num_nodes=len(nodes))
        else:
            edge_index = torch.empty((2, 0), dtype=torch.long, device=self.device)

        probs = self.model.predict_proba(x_tensor, edge_index).detach().cpu().numpy()
        return {str(n["id"]): float(prob) for n, prob in zip(nodes, probs)}

    def get_subgraph(self, account_id: str, sender_account: str = "EG-USER-1001") -> SubgraphResponse:
        """Run live PyG GraphSAGE inference on the mapped IBM AML cluster and format for Cytoscape."""
        acc = account_id.strip().upper()
        cluster_key = self._resolve_cluster_key(acc)

        if cluster_key is None or cluster_key not in self.demo_subgraphs:
            # Unseen external account (supports Medium-Risk Warning flow)
            gnn_score = 32
            nodes = [
                GraphNode(
                    id=sender_account,
                    label="Mohamed (Sender)",
                    role="sender",
                    risk_score=8,
                    is_flagged=False,
                    is_target=False,
                    account_age_days=740,
                    in_degree=2,
                    out_degree=6,
                    total_inflow_egp=12500.0,
                    total_outflow_egp=4200.0,
                ),
                GraphNode(
                    id=acc,
                    label=f"{acc} (Unseen Account)",
                    role="unknown",
                    risk_score=gnn_score,
                    is_flagged=False,
                    is_target=True,
                    account_age_days=1,
                    in_degree=0,
                    out_degree=0,
                    total_inflow_egp=0.0,
                    total_outflow_egp=0.0,
                ),
            ]
            edges = [
                GraphEdge(
                    id=f"pending-{sender_account}-{acc}",
                    source=sender_account,
                    target=acc,
                    amount_egp=0.0,
                    velocity_mins=1,
                    is_suspicious=False,
                )
            ]
            return SubgraphResponse(
                center_account=acc,
                engine_mode=self.engine_mode,
                gnn_score=gnn_score,
                summary="Unseen external account not present in historical IBM AML graph.",
                nodes=nodes,
                edges=edges,
            )

        cluster = self.demo_subgraphs[cluster_key]
        live_probs = self._run_pyg_inference(cluster)
        raw_nodes = cluster["nodes"]
        raw_edges = cluster["edges"]

        # Determine which node is the target & which node (if any) is the central high-in-degree hub
        cluster_target_id = str(cluster["target_account"])
        if any(str(n["id"]).upper() == acc for n in raw_nodes):
            target_node_id = next(str(n["id"]) for n in raw_nodes if str(n["id"]).upper() == acc)
        else:
            target_node_id = cluster_target_id

        hub_node_id = max(raw_nodes, key=lambda n: float(n["features"][0]))["id"]
        is_mule_cluster = cluster_key == "mule_cluster"

        graph_nodes: list[GraphNode] = []
        for n in raw_nodes:
            nid = str(n["id"])
            feats = n["features"]
            in_deg = int(round(float(feats[0])))
            out_deg = int(round(float(feats[1])))
            # Monetary features are log1p-transformed -> expm1 recovers original monetary scale
            total_out = float(np.expm1(max(float(feats[2]), 0.0)))
            total_in = float(np.expm1(max(float(feats[3]), 0.0)))

            prob = live_probs.get(nid, 0.5)
            score_int = int(np.clip(round(prob * 100), 1, 99))
            is_flagged = prob >= 0.5 or bool(n.get("is_mule", False))
            is_target = nid == target_node_id

            if is_mule_cluster and nid == str(hub_node_id):
                role = "mule_hub"
            elif is_flagged:
                role = "mule_feeder"
            else:
                role = "normal"

            display_label = (
                f"{acc} ({nid})" if (is_target and acc != nid.upper()) else nid
            )

            graph_nodes.append(
                GraphNode(
                    id=nid,
                    label=display_label,
                    role=role,
                    risk_score=score_int,
                    is_flagged=is_flagged,
                    is_target=is_target,
                    account_age_days=11 if is_flagged else 420,
                    in_degree=in_deg,
                    out_degree=out_deg,
                    total_inflow_egp=round(total_in, 2),
                    total_outflow_egp=round(total_out, 2),
                )
            )

        graph_edges: list[GraphEdge] = []
        for idx, e in enumerate(raw_edges, start=1):
            graph_edges.append(
                GraphEdge(
                    id=f"aml-e-{idx}",
                    source=str(e["source"]),
                    target=str(e["target"]),
                    amount_egp=round(float(e.get("amount", 0.0)), 2),
                    velocity_mins=4 if is_mule_cluster else 720,
                    is_suspicious=is_mule_cluster,
                )
            )

        target_prob = live_probs.get(target_node_id, float(cluster.get("gnn_score", 0.5)))
        gnn_score = int(np.clip(round(target_prob * 100), 1, 99))
        flagged_count = sum(1 for n in graph_nodes if n.is_flagged)

        if is_mule_cluster:
            summary = (
                f"IBM AML MULE CLUSTER ({target_node_id}): Live GraphSAGE scored {target_prob:.1%} "
                f"laundering probability across {len(graph_nodes)} accounts ({flagged_count} flagged, "
                f"funneling into hub {hub_node_id})."
            )
        else:
            summary = (
                f"IBM AML NORMAL CLUSTER ({target_node_id}): Live GraphSAGE scored {target_prob:.1%} "
                f"laundering probability across {len(graph_nodes)} clean accounts."
            )

        return SubgraphResponse(
            center_account=f"{acc} → {target_node_id}" if acc != target_node_id.upper() else target_node_id,
            engine_mode=self.engine_mode,
            gnn_score=gnn_score,
            summary=summary,
            nodes=graph_nodes,
            edges=graph_edges,
        )

    def evaluate(self, recipient_account: str, sender_account: str = "EG-USER-1001") -> GNNAssessment:
        acc = recipient_account.strip().upper()
        subgraph = self.get_subgraph(acc, sender_account=sender_account)
        score = subgraph.gnn_score
        flags: list[ExplainabilityFlag] = []

        cluster_key = self._resolve_cluster_key(acc)
        if cluster_key is None:
            flags.append(
                ExplainabilityFlag(
                    label="Unverified External Account (+15)",
                    points=15,
                    source="gnn",
                    severity="warning",
                )
            )
            return GNNAssessment(score=score, engine_mode=self.engine_mode, flags=flags, subgraph=subgraph)

        if cluster_key == "mule_cluster":
            flagged_count = sum(1 for n in subgraph.nodes if n.is_flagged)
            hub = next((n for n in subgraph.nodes if n.role == "mule_hub"), None)
            flags.append(
                ExplainabilityFlag(
                    label=f"GraphSAGE Live Inference: {score}% Mule Probability (+45)",
                    points=45,
                    source="gnn",
                    severity="critical",
                )
            )
            if hub:
                flags.append(
                    ExplainabilityFlag(
                        label=f"Connected to IBM AML Mule Hub {hub.id} ({hub.in_degree} Feeders) (+30)",
                        points=30,
                        source="gnn",
                        severity="critical",
                    )
                )
            flags.append(
                ExplainabilityFlag(
                    label=f"Active Laundering Ring ({flagged_count} Flagged Nodes) (+20)",
                    points=20,
                    source="gnn",
                    severity="critical",
                )
            )
        else:
            flags.append(
                ExplainabilityFlag(
                    label=f"GraphSAGE Clean Neighborhood ({score}% risk, {len(subgraph.nodes)} nodes)",
                    points=0,
                    source="gnn",
                    severity="info",
                )
            )

        return GNNAssessment(
            score=score,
            engine_mode=self.engine_mode,
            flags=flags,
            subgraph=subgraph,
        )
