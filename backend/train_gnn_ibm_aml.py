"""Standalone GraphSAGE Training Script for Kaggle IBM AML (HI-Small_Trans.csv) or PaySim.

Usage:
    # IBM AML Dataset (https://www.kaggle.com/datasets/ealtman2019/ibm-transactions-for-anti-money-laundering-aml)
    python train_gnn_ibm_aml.py --dataset ibm_aml --csv path/to/HI-Small_Trans.csv --epochs 40

    # PaySim Dataset (https://www.kaggle.com/datasets/ealaxi/paysim1)
    python train_gnn_ibm_aml.py --dataset paysim --csv path/to/PS_20174392719_1491204439457_log.csv --epochs 40

Requires:
    pip install torch torch-geometric pandas numpy scikit-learn
"""

from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.model_selection import train_test_split

try:
    from torch_geometric.data import Data
    from torch_geometric.nn import SAGEConv
except ImportError as exc:
    raise SystemExit(
        "PyTorch Geometric is required to run this training script.\n"
        "Install with: pip install torch torch-geometric pandas scikit-learn"
    ) from exc


class MoneyMuleGraphSAGE(nn.Module):
    """2-Layer GraphSAGE node classifier for detecting money-mule accounts."""

    def __init__(self, in_channels: int, hidden_channels: int = 64, dropout: float = 0.25) -> None:
        super().__init__()
        self.conv1 = SAGEConv(in_channels, hidden_channels)
        self.conv2 = SAGEConv(hidden_channels, hidden_channels // 2)
        self.head = nn.Linear(hidden_channels // 2, 1)
        self.dropout = dropout

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        h = self.conv1(x, edge_index)
        h = F.relu(h)
        h = F.dropout(h, p=self.dropout, training=self.training)
        h = self.conv2(h, edge_index)
        h = F.relu(h)
        return self.head(h).squeeze(-1)


def load_transactions(csv_path: Path, dataset: str, max_rows: int) -> pd.DataFrame:
    """Normalize IBM AML or PaySim CSV into a unified schema: [src, dst, amount, is_laundering]."""
    df = pd.read_csv(csv_path, nrows=max_rows)

    if dataset == "ibm_aml":
        # IBM AML HI-Small_Trans.csv typically has duplicate 'Account' columns for From/To
        cols = list(df.columns)
        src_col = "Account" if "Account" in cols else cols[2]
        dst_col = "Account.1" if "Account.1" in cols else cols[4]
        amt_col = "Amount Paid" if "Amount Paid" in cols else "Amount Received"
        lbl_col = "Is Laundering"
        out = pd.DataFrame(
            {
                "src": df[src_col].astype(str),
                "dst": df[dst_col].astype(str),
                "amount": pd.to_numeric(df[amt_col], errors="coerce").fillna(0.0),
                "is_laundering": pd.to_numeric(df[lbl_col], errors="coerce").fillna(0).astype(int),
            }
        )
    elif dataset == "paysim":
        out = pd.DataFrame(
            {
                "src": df["nameOrig"].astype(str),
                "dst": df["nameDest"].astype(str),
                "amount": pd.to_numeric(df["amount"], errors="coerce").fillna(0.0),
                "is_laundering": pd.to_numeric(df["isFraud"], errors="coerce").fillna(0).astype(int),
            }
        )
    else:
        raise ValueError(f"Unsupported dataset: {dataset}. Use 'ibm_aml' or 'paysim'.")

    return out.dropna(subset=["src", "dst"])


def build_pyg_graph(df: pd.DataFrame) -> tuple[Data, dict[str, int]]:
    """Construct node features, labels, and edge_index for PyTorch Geometric."""
    accounts = pd.Index(pd.concat([df["src"], df["dst"]], ignore_index=True).unique())
    account_to_idx = {acc: idx for idx, acc in enumerate(accounts)}
    num_nodes = len(accounts)

    src_idx = df["src"].map(account_to_idx).to_numpy()
    dst_idx = df["dst"].map(account_to_idx).to_numpy()

    # Bidirectional edges for GraphSAGE neighborhood aggregation
    edge_index = torch.tensor(
        np.vstack([np.concatenate([src_idx, dst_idx]), np.concatenate([dst_idx, src_idx])]),
        dtype=torch.long,
    )

    # Aggregate account-level behavioral/structural features
    in_stats = df.groupby("dst").agg(
        in_count=("amount", "count"),
        in_sum=("amount", "sum"),
        in_mean=("amount", "mean"),
        in_max=("amount", "max"),
        in_fraud=("is_laundering", "max"),
    )
    out_stats = df.groupby("src").agg(
        out_count=("amount", "count"),
        out_sum=("amount", "sum"),
        out_mean=("amount", "mean"),
        out_max=("amount", "max"),
        out_fraud=("is_laundering", "max"),
    )

    feat_df = pd.DataFrame(index=accounts)
    feat_df = feat_df.join(in_stats, how="left").join(out_stats, how="left").fillna(0.0)

    # Pass-through ratio (classic money-mule indicator: rapid inflow ≈ outflow)
    denom = np.maximum(feat_df["in_sum"].to_numpy(), feat_df["out_sum"].to_numpy()) + 1e-6
    pass_through = np.minimum(feat_df["in_sum"].to_numpy(), feat_df["out_sum"].to_numpy()) / denom

    raw_x = np.column_stack(
        [
            np.log1p(feat_df["in_count"].to_numpy()),
            np.log1p(feat_df["out_count"].to_numpy()),
            np.log1p(feat_df["in_sum"].to_numpy()),
            np.log1p(feat_df["out_sum"].to_numpy()),
            np.log1p(feat_df["in_mean"].to_numpy()),
            np.log1p(feat_df["out_mean"].to_numpy()),
            np.log1p(feat_df["in_max"].to_numpy()),
            pass_through,
        ]
    ).astype(np.float32)

    # Standardize features
    mean = raw_x.mean(axis=0, keepdims=True)
    std = raw_x.std(axis=0, keepdims=True) + 1e-6
    x = torch.tensor((raw_x - mean) / std, dtype=torch.float32)

    # Node label = 1 if account participated in any laundering/fraud transaction
    y_np = np.maximum(feat_df["in_fraud"].to_numpy(), feat_df["out_fraud"].to_numpy()).astype(np.float32)
    y = torch.tensor(y_np, dtype=torch.float32)

    indices = np.arange(num_nodes)
    stratify = y_np if (y_np.sum() >= 2 and (num_nodes - y_np.sum()) >= 2) else None
    train_idx, test_idx = train_test_split(indices, test_size=0.2, random_state=42, stratify=stratify)

    train_mask = torch.zeros(num_nodes, dtype=torch.bool)
    test_mask = torch.zeros(num_nodes, dtype=torch.bool)
    train_mask[train_idx] = True
    test_mask[test_idx] = True

    data = Data(x=x, edge_index=edge_index, y=y, train_mask=train_mask, test_mask=test_mask)
    return data, account_to_idx


def train(args: argparse.Namespace) -> None:
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[Sentra GNN] Loading {args.dataset} from {args.csv} (max_rows={args.max_rows})...")
    df = load_transactions(Path(args.csv), args.dataset, args.max_rows)
    data, _ = build_pyg_graph(df)
    data = data.to(device)

    pos_count = float(data.y[data.train_mask].sum().item())
    neg_count = float(data.train_mask.sum().item() - pos_count)
    pos_weight = torch.tensor([neg_count / max(pos_count, 1.0)], device=device)

    print(
        f"[Sentra GNN] Graph built: {data.num_nodes:,} accounts, {data.num_edges:,} directed edges | "
        f"Positive mule accounts: {int(data.y.sum().item()):,} | Device: {device}"
    )

    model = MoneyMuleGraphSAGE(in_channels=data.num_node_features, hidden_channels=args.hidden_dim).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    criterion = nn.BCEWithLogitsLoss(pos_weight=pos_weight)

    for epoch in range(1, args.epochs + 1):
        model.train()
        optimizer.zero_grad()
        logits = model(data.x, data.edge_index)
        loss = criterion(logits[data.train_mask], data.y[data.train_mask])
        loss.backward()
        optimizer.step()

        if epoch == 1 or epoch % 5 == 0 or epoch == args.epochs:
            model.eval()
            with torch.no_grad():
                probs = torch.sigmoid(model(data.x, data.edge_index)).cpu().numpy()
                y_true = data.y.cpu().numpy()
                mask = data.test_mask.cpu().numpy()
                if len(np.unique(y_true[mask])) > 1:
                    roc = roc_auc_score(y_true[mask], probs[mask])
                    pr = average_precision_score(y_true[mask], probs[mask])
                    print(f"Epoch {epoch:03d}/{args.epochs} | Loss: {loss.item():.4f} | Test ROC-AUC: {roc:.4f} | PR-AUC: {pr:.4f}")
                else:
                    print(f"Epoch {epoch:03d}/{args.epochs} | Loss: {loss.item():.4f}")

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"model_state_dict": model.state_dict(), "in_channels": data.num_node_features}, output_path)
    print(f"[Sentra GNN] Saved trained GraphSAGE checkpoint to {output_path.resolve()}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train Sentra GraphSAGE Money-Mule Detector")
    parser.add_argument("--dataset", choices=["ibm_aml", "paysim"], default="ibm_aml")
    parser.add_argument("--csv", required=True, help="Path to HI-Small_Trans.csv or PaySim CSV")
    parser.add_argument("--max-rows", type=int, default=200_000, help="Max transactions to load")
    parser.add_argument("--hidden-dim", type=int, default=64)
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--lr", type=float, default=1e-2)
    parser.add_argument("--output", default="artifacts/graphsage_money_mule.pt")
    return parser.parse_args()


if __name__ == "__main__":
    train(parse_args())
