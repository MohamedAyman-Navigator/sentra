"""Reusable 2-layer GraphSAGE architecture for money-mule account detection."""

from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch_geometric.nn import SAGEConv

FEATURE_NAMES: tuple[str, ...] = (
    "in_degree",
    "out_degree",
    "total_sent",
    "total_received",
    "avg_amount",
    "unique_counterparties",
    "max_amount",
    "in_out_ratio",
)

# Indices of monetary features that receive np.log1p() prior to StandardScaler
MONETARY_FEATURE_INDICES: tuple[int, ...] = (2, 3, 4, 6)

IN_CHANNELS: int = len(FEATURE_NAMES)
HIDDEN_CHANNELS: int = 64
DROPOUT: float = 0.3


def preprocess_monetary_features(features: np.ndarray) -> np.ndarray:
    """Apply np.log1p() to monetary columns (total_sent, total_received, avg_amount, max_amount)."""
    out = np.asarray(features, dtype=np.float64).copy()
    for idx in MONETARY_FEATURE_INDICES:
        out[..., idx] = np.log1p(np.maximum(out[..., idx], 0.0))
    return out


class GraphSAGE(nn.Module):
    """2-layer GraphSAGE node classifier: SAGEConv(8, 64) -> BatchNorm1d -> ReLU -> Dropout(0.3) -> SAGEConv(64, 1)."""

    def __init__(
        self,
        in_channels: int = IN_CHANNELS,
        hidden_channels: int = HIDDEN_CHANNELS,
        dropout: float = DROPOUT,
    ) -> None:
        super().__init__()
        self.conv1 = SAGEConv(in_channels, hidden_channels)
        self.bn1 = nn.BatchNorm1d(hidden_channels)
        self.dropout = nn.Dropout(p=dropout)
        self.conv2 = SAGEConv(hidden_channels, 1)

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        """Return raw node logits of shape (num_nodes,)."""
        h = self.conv1(x, edge_index)
        h = self.bn1(h)
        h = F.relu(h)
        h = self.dropout(h)
        out = self.conv2(h, edge_index)
        return out.squeeze(-1)

    @torch.no_grad()
    def predict_proba(self, x: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        """Return laundering probabilities in [0, 1] of shape (num_nodes,)."""
        self.eval()
        return torch.sigmoid(self.forward(x, edge_index))
