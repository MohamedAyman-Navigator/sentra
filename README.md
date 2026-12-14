<div align="center">

# 🛡️ Sentra — Real-Time Coercion & Money-Mule Fraud Shield

**Dual-AI Protection Against Authorized Push Payment (APP) Fraud**

[![FinYology](https://img.shields.io/badge/FinYology-CBE%20%2F%20EBI-0B132B?style=for-the-badge)](https://www.ebi.gov.eg/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![PyTorch Geometric](https://img.shields.io/badge/PyTorch%20Geometric-GraphSAGE-EE4C2C?style=for-the-badge&logo=pytorch&logoColor=white)](https://pytorch-geometric.readthedocs.io/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React%20%2B%20TypeScript-Frontend-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)

*Tracks: **Financial Literacy #13** (Scam & PIN Protection) · **RegTech #2 & #6** (Digital Authentication & Fraud Prevention)*

</div>

---

## 🚨 The Problem: Why Traditional Bank Security Fails

Traditional banking fraud engines are built to detect **stolen credentials** and **unauthorized devices**. They systematically fail against **Authorized Push Payment (APP) Fraud**, where victims are psychologically manipulated—typically over a live phone call—into initiating transfers and entering their own valid PIN and OTP.

To the bank's server, a coerced transfer looks **100% legitimate**—until the funds vanish irreversibly through a network of money-mule accounts.

---

## 💡 The Solution: Monitor → Score → Intervene

**Sentra** is an embedded B2B mobile banking SDK and real-time risk engine that stops APP fraud **before** funds leave the account by combining live behavioral biometrics with Graph Neural Network (GNN) topology analysis.

```text
┌───────────────────────────┐      POST /api/transfer/evaluate      ┌─────────────────────────────────────┐
│   Mobile Bank App + SDK   │ ────────────────────────────────────▶ │        FastAPI Risk Engine          │
│  (Silent Telemetry Layer) │                                       │                                     │
│  • Keystroke Cadence      │                                       │  ┌───────────────────────────────┐  │
│  • Paste Detection (IBAN) │                                       │  │ Model 1: Isolation Forest     │  │
│  • Pre-Send Hesitation    │                                       │  │ (Behavioral Coercion · 55%)   │  │
│  • Backspaces & Motion    │                                       │  └───────────────┬───────────────┘  │
│  • OS Call-State Flag     │                                       │                  ▼                  │
└─────────────▲─────────────┘                                       │          Risk Fusion Engine         │
              │                                                     │        (0.55 × B + 0.45 × G)        │
              │  Tiered Intervention                                │                  ▲                  │
              │  • LOW (0–39):    Instant Approval                  │  ┌───────────────┴───────────────┐  │
              │  • MED (40–69):   30s Safety Pause                  │  │ Model 2: GraphSAGE GNN        │  │
              │  • HIGH (70–100): 15m Cool-Off + Trusted Alert      │  │ (IBM AML Mule Network · 45%)  │  │
              │                                                     │  └───────────────────────────────┘  │
              └─────────────────────────────────────────────────────┴──────────────────┬──────────────────┘
                                                                                       │ Live Polling / REST
                                                                                       ▼
                                                                    ┌─────────────────────────────────────┐
                                                                    │  Bank Risk Officer Command Center   │
                                                                    │  • Explainable Factor Breakdown     │
                                                                    │  • Interactive Cytoscape Mule Graph │
                                                                    │  • Trusted Contact Alert Audit Log  │
                                                                    └─────────────────────────────────────┘
```

---

## 🧠 Dual-AI Architecture & Empirical Benchmarks

### 1. Model 1 — Behavioral Coercion Detection (55% Weight)
* **Algorithm:** `scikit-learn` **Isolation Forest** fitted against the user's historical transfer baseline (normal typing cadence ~180–250 ms/key, known recipients, no paste events, low hesitation).
* **Live Signals:** Active call state, pasted recipient IBAN, keystroke cadence, backspace/correction rate, pre-send hesitation time, device tremor/motion variance, and amount deviation.
* **Explainability:** Outputs human-readable risk contributors (e.g., `Active Call Detected (+25)`, `Pasted New Recipient (+20)`, `High Pre-Send Hesitation (+12)`).

### 2. Model 2 — Money-Mule Network Detection (45% Weight)
* **Algorithm:** 2-Layer **PyTorch Geometric GraphSAGE** (`SAGEConv(8, 64) → BatchNorm1d → ReLU → Dropout(0.3) → SAGEConv(64, 1)`) with bidirectional message passing (`to_undirected`).
* **Dataset:** Trained on the **IBM Transactions for Anti-Money Laundering (AML)** benchmark (`HI-Small_Trans.csv`, 5.08M transfers) using a memory-efficient subgraph of **123,554 accounts** and **172,792 bidirectional edges**.
* **Node Features (8-Dim):** `in_degree`, `out_degree`, `unique_counterparties`, `in_out_ratio`, and log-scaled (`np.log1p`) `total_sent`, `total_received`, `avg_amount`, and `max_amount`.
* **Evaluation Split:** Strict **chronological 60% / 20% / 20%** split (zero data leakage), trained for 80 epochs on CUDA (RTX 3050).

#### Verified IBM AML Test-Set Performance

| Metric | Baseline (6 feat, directed) | Upgraded (8 log-feat, bidirectional) | Improvement |
| :--- | :---: | :---: | :---: |
| **Precision** | 0.2575 | **0.8673 (86.7%)** | **+0.6098** |
| **ROC-AUC** | 0.6183 | **0.7749 (77.5%)** | **+0.1566** |
| **PR-AUC** | 0.2258 | **0.4029 (40.3%)** | **+0.1771** |
| **F1-Score** *(threshold 0.67)* | 0.2309 | **0.4005 (40.1%)** | **+0.1696** |

> **Why High Precision Matters in Banking:** Tuning the GNN threshold for **86.7% Precision** minimizes false positives—ensuring legitimate customers are rarely inconvenienced, while the Behavioral AI layer catches active social-engineering coercion.

### 3. Risk Fusion & Tiered Intervention

$$\text{Final Risk Score} = \text{round}(0.55 \times \text{Behavioral Score} + 0.45 \times \text{GNN Mule Score})$$

| Risk Tier | Score Range | Status | Automated Action |
| :--- | :---: | :---: | :--- |
| 🟢 **LOW** | `0 – 39` | `APPROVED` | Instant transfer approval with zero user friction. |
| 🟡 **MEDIUM** | `40 – 69` | `WARNING` | 30-second contextual safety pause prompting the user to verify the recipient. |
| 🔴 **HIGH** | `70 – 100` | `FROZEN` | **15-Minute Cool-Off Shield** + instant alert to a pre-selected **Trusted Contact** (SMS/WhatsApp Demo or Telegram Bot API) to break the scammer's psychological urgency. |

---

## 🔒 Privacy-by-Design

* **Zero Call Audio Recording:** Only checks the OS active call-state flag.
* **Zero Contact-List Scraping:** Never reads personal contacts or SMS messages.
* **Zero Confidential Bank Data:** Trained exclusively on public synthetic benchmarks (IBM AML) and anonymized in-app session telemetry.

---

## 📁 Project Structure

```text
sentra/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app, CORS, startup lifecycle, REST endpoints
│   │   ├── schemas.py               # Pydantic request/response contracts
│   │   ├── models/
│   │   │   ├── behavioral.py        # Model 1: Isolation Forest behavioral anomaly engine
│   │   │   └── gnn_mule.py          # Model 2: Live PyTorch Geometric GraphSAGE inference
│   │   └── services/
│   │       ├── risk_engine.py       # Dual-AI fusion (0.55B + 0.45G) & tiered interventions
│   │       └── alerts.py            # Trusted Contact alerts (Demo log + Telegram Bot API)
│   ├── models/                      # Pre-trained weights & verified test artifacts
│   │   ├── graphsage_aml.pt         # Trained GraphSAGE PyTorch state_dict
│   │   ├── scaler.pkl               # Fitted 8-feature StandardScaler
│   │   ├── metrics.json             # Test-set ROC-AUC, PR-AUC, Precision, Recall, F1
│   │   └── demo_subgraphs.json      # Real IBM AML test clusters (18-node mule & 6-node normal)
│   ├── gnn_model.py                 # Reusable GraphSAGE architecture definition
│   ├── train_gnn_ibm_aml.py         # Standalone PyG training script for IBM AML / PaySim
│   ├── tests/test_api.py            # Pytest suite (health, metrics, LOW/MED/HIGH flows)
│   ├── requirements.txt
│   └── .env.example
└── frontend/                        # Vite + React + TypeScript + Tailwind CSS + Cytoscape.js
    └── src/
        ├── lib/api.ts               # Typed API client & alert channel formatter
        ├── pages/MobileBankPage.tsx # /mobile — Mock Banking App + Silent SDK Telemetry
        ├── pages/DashboardPage.tsx  # /dashboard — Bank Risk Officer Command Center
        └── components/MuleGraph.tsx # Concentric Cytoscape.js Money-Mule Graph Visualizer
```

---

## 🚀 Quick Start (Run Locally)

### Prerequisites
* **Python 3.11+** (with PyTorch & PyTorch Geometric for live GNN inference)
* **Node.js 18+** & **npm**

### 1. Clone & Start the Backend (FastAPI + Dual-AI)

```powershell
git clone https://github.com/MohamedAyman-Navigator/sentra.git
cd sentra/backend

# Create & activate virtual environment
python -m venv --system-site-packages .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Start FastAPI server on http://127.0.0.1:8000
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

> **Optional Real Telegram Alerts:** Copy `backend/.env.example` to `backend/.env` and set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` to dispatch live Telegram messages to the Trusted Contact on High-Risk frozen transfers.

### 2. Start the Frontend (Vite + React + Tailwind)

Open a second terminal:

```powershell
cd sentra/frontend
npm install
npm run dev
```

### 3. Open the Live Interfaces
* 📱 **Mobile Bank App (Embedded SDK):** [http://localhost:5173/mobile](http://localhost:5173/mobile)
* 🖥️ **Bank Risk Officer Dashboard:** [http://localhost:5173/dashboard](http://localhost:5173/dashboard)
* 📄 **Interactive Swagger API Docs:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

---

## 🎬 Live Demo Scenarios

Open `/mobile` and `/dashboard` side-by-side to test all three intervention tiers:

1. **🟢 Normal Transfer (`LOW` · Score `9/100`):**
   * Click **Normal Transfer (Ahmed - 500 EGP)** → **Send Transfer**.
   * Approves instantly; `/dashboard` renders the 6-node green IBM AML normal cluster (`8137407F1`, GNN score `13/100`).
2. **🟡 Suspicious Transfer (`MEDIUM` · Score `40–69`):**
   * Enter a new account (e.g., `EG-EXT-5555`), amount `4500`, toggle **Simulate Active Call** ON → **Send Transfer**.
   * Triggers the **30-second contextual safety pause**.
3. **🔴 Coerced Scam Scenario (`HIGH` · Score `99/100`):**
   * Click **Scam Scenario (EG-MULE-9988 - 15,000 EGP)** → **Send Transfer**.
   * Triggers the **15-Minute Cool-Off Shield**, dispatches a **Trusted Contact Alert**, and renders the **18-node concentric IBM AML laundering ring** (`80869EB90` funneling into hub `8012CD590`, GNN score `98/100`) on `/dashboard`.

---

## 📡 API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/transfer/evaluate` | Runs Isolation Forest + GraphSAGE inference, fuses risk score, logs alerts, and returns decision + subgraph. |
| `GET` | `/api/transactions` | Returns recent evaluated transfers and explainability breakdowns for `/dashboard`. |
| `GET` | `/api/graph/{account_id}` | Returns the recipient's local transaction subgraph (nodes + edges) for Cytoscape rendering. |
| `GET` | `/api/model/metrics` | Returns live test-set GraphSAGE benchmarks (`roc_auc`, `pr_auc`, `precision`, `recall`, `f1_score`). |

---

## ✅ Testing & Retraining

Run the automated backend test suite (5/5 tests covering health, metrics, and all 3 risk tiers):

```powershell
cd sentra/backend
pytest -v
```

To retrain the GraphSAGE model from scratch on Kaggle's IBM AML dataset (`HI-Small_Trans.csv`):

```powershell
python backend/train_gnn_ibm_aml.py --dataset ibm_aml --csv path/to/HI-Small_Trans.csv --epochs 80
```

---

## 📜 License & Acknowledgments

Built for **FinYology (Central Bank of Egypt / Egyptian Banking Institute)**.  
Dataset credit: *IBM Transactions for Anti-Money Laundering (AML)* on Kaggle.
