# F1 Telemetry Explorer

A local [Formula Insights](https://formula-insights.com/)–style app focused on **oversteer / instability** analysis. Pick any FastF1 session, compare drivers, and see throttle traces, correction events, track hotspots, and estimated time lost.

## Stack

- **Backend:** FastAPI + FastF1 (`backend/`)
- **Frontend:** React + TypeScript + Plotly (`frontend/`)

## Requirements

- Python **3.10+**
- Node.js **18+**

## Run

**Terminal 1 — API**

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — UI**

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**

## Demo flow

1. Year **2025**, Event **Las Vegas**, Session **Q**
2. Driver A **NOR**, click **Fastest lap (A)**
3. Enable **Compare**, Driver B **LEC**, **Fastest lap (B)**
4. Click **Load analysis** (first load may take 1–2 minutes while FastF1 caches)

## Features

- Session / driver / lap picker
- Speed, throttle, brake, yaw-rate proxy charts (distance-aligned)
- Red shading for instability (oversteer proxy)
- Track map with stable / near-limit / instability coloring
- Correction markers, instability index, estimated time lost
- Two-driver overlay compare

## API docs

With the backend running: http://localhost:8000/docs

## Limitations

- No steering-angle or tire-slip sensors; uses heading-rate corrections
- FastF1 sample rate ~10–20 Hz
- Time lost is a heuristic vs the driver’s own fastest session lap
