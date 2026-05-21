# F1 Telemetry Explorer

Pick any post 2020 session, compare drivers, and see throttle traces, correction events, track hotspots, and estimated time lost.

## Stack

- **Backend:** FastAPI + FastF1
- **Frontend:** React + TypeScript + Plotly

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

## Features

- Session / driver / lap picker
- Speed, throttle, brake, yaw-rate proxy charts
- Red shading for instability
- Track map with stable / near-limit / instability coloring
- Correction markers, instability index, estimated time lost
- Two-driver overlay comparison

## API docs

While backend is running: http://localhost:8000/docs

## Limitations

- No steering-angle or tire-slip sensors; uses heading-rate corrections
- FastF1 sample rate ~10–20 Hz
- Time lost is a heuristic vs the driver’s own fastest session lap
