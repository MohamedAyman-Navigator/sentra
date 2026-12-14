# Sentra — Real-Time Coercion & Money-Mule Fraud Shield

Sentra is a runnable FinTech MVP targeting **Authorized Push Payment (APP) fraud** by combining real-time behavioral coercion detection (Isolation Forest) with money-mule network detection (GraphSAGE GNN).

## Project Structure

```text
aegispay/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, startup lifecycle, REST endpoints
│   │   ├── schemas.py              # Pydantic request/response contracts
│   │   ├── models/
│   │   │   ├── behavioral.py       # Model 1: Isolation Forest trained on Mohamed's 20 normal transfers
│   │   │   └── gnn_mule.py         # Model 2: 50-account synthetic graph + GraphSAGE scoring & ego-subgraph
│   │   └── services/
│   │       ├── risk_engine.py      # Dual-AI fusion (0.55B + 0.45G) & tiered interventions
│   │       └── alerts.py           # Trusted Contact alert log + optional Telegram Bot API
│   ├── tests/test_api.py           # Pytest suite for Low, Medium, High risk + GNN graph
│   ├── train_gnn_ibm_aml.py        # Standalone PyTorch Geometric GraphSAGE script for IBM AML / PaySim
│   ├── requirements.txt
│   └── .env.example
└── frontend/                       # Vite + React + TypeScript + Tailwind CSS + Cytoscape.js
    └── src/
        ├── pages/MobileBankPage.tsx    # /mobile — Mock Bank App + Silent Telemetry SDK
        ├── pages/DashboardPage.tsx     # /dashboard — Bank Risk Officer Command Center
        └── components/MuleGraph.tsx    # Interactive Cytoscape.js Money-Mule Graph
```

## Quick Start (Run Locally)

### 1. Start the Backend API (FastAPI + Dual-AI Engine)

```powershell
cd E:\aegispay\backend

# (Optional) Create & activate virtual environment if not already created
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Start FastAPI on http://127.0.0.1:8000
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

> **Optional Telegram Alerts:** Copy `backend/.env.example` to `backend/.env` and set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` to dispatch real Telegram messages to the Trusted Contact on High-Risk frozen transfers. If left blank, alerts are logged in the Bank Dashboard in simulation mode.

### 2. Start the Frontend App (Vite + React + Tailwind)

Open a second terminal:

```powershell
cd E:\aegispay\frontend
npm install
npm run dev
```

Open in your browser:
- **Mobile Bank App (Embedded SDK):** http://localhost:5173/mobile
- **Bank Risk Officer Dashboard:** http://localhost:5173/dashboard
- **Swagger API Docs:** http://127.0.0.1:8000/docs

## Demo Scenarios

1. **LOW Risk (`0–39`, `APPROVED`):** In `/mobile`, click **Normal Transfer (Ahmed - 500 EGP)** → **Send Transfer**. Instant approval.
2. **MEDIUM Risk (`40–69`, `WARNING`):** Enter a new account (e.g., `EG-EXT-5555`), amount `4500`, toggle **Simulate Active Call** ON → **Send Transfer**. Triggers the 30-second contextual safety pause.
3. **HIGH Risk (`70–100`, `FROZEN`):** Click **Scam Scenario (EG-MULE-9988 - 15,000 EGP)** → **Send Transfer**. Triggers the **15-Minute Cool-Off Shield**, dispatches a **Trusted Contact Alert**, and lights up the 6-node money-mule ring in `/dashboard`.

## Verification & Tests

Run the automated backend test suite:

```powershell
cd E:\aegispay\backend
.\.venv\Scripts\pytest.exe -v
```

## Training the Production GraphSAGE Model (IBM AML / PaySim)

`backend/train_gnn_ibm_aml.py` is ready to train a 2-layer PyTorch Geometric `SAGEConv` model on Kaggle's IBM AML (`HI-Small_Trans.csv`) or PaySim dataset:

```powershell
pip install torch torch-geometric pandas scikit-learn
python backend/train_gnn_ibm_aml.py --dataset ibm_aml --csv path\to\HI-Small_Trans.csv --epochs 40
```
