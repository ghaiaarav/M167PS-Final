import type { LapInfo, LapListMode, QualiPhaseFilter } from "../types";

interface Props {
  years: number[];
  year: number;
  setYear: (y: number) => void;
  events: string[];
  event: string;
  setEvent: (e: string) => void;
  sessions: string[];
  session: string;
  setSession: (s: string) => void;
  drivers: string[];
  driverA: string;
  setDriverA: (d: string) => void;
  lapsA: LapInfo[];
  lapA: number | null;
  setLapA: (l: number) => void;
  compare: boolean;
  setCompare: (c: boolean) => void;
  driverB: string;
  setDriverB: (d: string) => void;
  lapsB: LapInfo[];
  lapB: number | null;
  setLapB: (l: number) => void;
  onLoad: () => void;
  loading: boolean;
  onFastestA: () => void;
  onFastestB: () => void;
  sessionReady: boolean;
  lapsLoadingA: boolean;
  lapsLoadingB: boolean;
  lapsReadyA: boolean;
  lapsReadyB: boolean;
  metaLoading: boolean;
  qualiPhase: QualiPhaseFilter;
  setQualiPhase: (p: QualiPhaseFilter) => void;
  pitListMode: LapListMode;
  setPitListMode: (m: LapListMode) => void;
  scListMode: LapListMode;
  setScListMode: (m: LapListMode) => void;
  colorA: string;
  setColorA: (hex: string) => void;
  colorB: string;
  setColorB: (hex: string) => void;
}

function isQualiSession(session: string): boolean {
  return session === "Q" || session === "SQ";
}

export function filterLaps(
  laps: LapInfo[],
  session: string,
  qualiPhase: QualiPhaseFilter,
  pitListMode: LapListMode,
  scListMode: LapListMode
): LapInfo[] {
  let out = laps;
  if (isQualiSession(session) && qualiPhase !== "all") {
    out = out.filter((l) => l.qualifying_phase === qualiPhase);
  }
  if (pitListMode === "hide") {
    out = out.filter((l) => l.is_pit !== true);
  }
  if (session === "R" && scListMode === "hide") {
    out = out.filter((l) => !l.is_safety_car && !l.is_vsc);
  }
  return out;
}

function shouldHighlight(l: LapInfo, pitListMode: LapListMode, scListMode: LapListMode, session: string): boolean {
  if (pitListMode === "highlight" && l.is_pit) return true;
  if (session === "R" && scListMode === "highlight" && (l.is_safety_car || l.is_vsc)) return true;
  return false;
}

function LapOptions({
  laps,
  session,
  pitListMode,
  scListMode,
}: {
  laps: LapInfo[];
  session: string;
  pitListMode: LapListMode;
  scListMode: LapListMode;
}) {
  const renderOption = (l: LapInfo) => (
    <option
      key={l.lap_number}
      value={l.lap_number}
      style={
        shouldHighlight(l, pitListMode, scListMode, session)
          ? { color: "#ff6b7a", fontWeight: 600 }
          : undefined
      }
    >
      {l.label}
    </option>
  );

  if (!isQualiSession(session)) {
    return <>{laps.map(renderOption)}</>;
  }

  const phases = ["Q1", "Q2", "Q3"] as const;
  const hasPhase = laps.some((l) => l.qualifying_phase);
  if (!hasPhase) {
    return <>{laps.map(renderOption)}</>;
  }

  return (
    <>
      {phases.map((ph) => {
        const group = laps.filter((l) => l.qualifying_phase === ph);
        if (!group.length) return null;
        return (
          <optgroup key={ph} label={ph}>
            {group.map(renderOption)}
          </optgroup>
        );
      })}
      {laps.filter((l) => !l.qualifying_phase).map(renderOption)}
    </>
  );
}

export default function SessionPicker(props: Props) {
  const {
    years,
    year,
    setYear,
    events,
    event,
    setEvent,
    sessions,
    session,
    setSession,
    drivers,
    driverA,
    setDriverA,
    lapsA,
    lapA,
    setLapA,
    compare,
    setCompare,
    driverB,
    setDriverB,
    lapsB,
    lapB,
    setLapB,
    onLoad,
    loading,
    onFastestA,
    onFastestB,
    sessionReady,
    lapsLoadingA,
    lapsLoadingB,
    lapsReadyA,
    lapsReadyB,
    metaLoading,
    qualiPhase,
    setQualiPhase,
    pitListMode,
    setPitListMode,
    scListMode,
    setScListMode,
    colorA,
    setColorA,
    colorB,
    setColorB,
  } = props;

  const controlsDisabled = metaLoading || !sessionReady;
  const filteredA = filterLaps(lapsA, session, qualiPhase, pitListMode, scListMode);
  const filteredB = filterLaps(lapsB, session, qualiPhase, pitListMode, scListMode);
  const raceLapHint =
    session === "R" && lapA != null
      ? lapsA.find((l) => l.lap_number === lapA)?.race_total_laps
      : null;

  const onPitHide = (checked: boolean) => {
    if (checked) setPitListMode("hide");
    else if (pitListMode === "hide") setPitListMode("normal");
  };

  const onPitHighlight = (checked: boolean) => {
    if (checked) setPitListMode("highlight");
    else if (pitListMode === "highlight") setPitListMode("normal");
  };

  const onScHide = (checked: boolean) => {
    if (checked) setScListMode("hide");
    else if (scListMode === "hide") setScListMode("normal");
  };

  const onScHighlight = (checked: boolean) => {
    if (checked) setScListMode("highlight");
    else if (scListMode === "highlight") setScListMode("normal");
  };

  return (
    <>
      <h1>F1 Telemetry Explorer</h1>
      <p className="subtitle">Oversteer-focused · FastF1 · local</p>

      {metaLoading && <p className="loading">Updating session…</p>}

      <label>Year</label>
      <select value={year} onChange={(e) => setYear(Number(e.target.value))} disabled={metaLoading}>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>

      <label>Event</label>
      <select
        value={event}
        onChange={(e) => setEvent(e.target.value)}
        disabled={controlsDisabled || !events.length}
      >
        {events.map((ev) => (
          <option key={ev} value={ev}>
            {ev}
          </option>
        ))}
      </select>

      <label>Session</label>
      <select
        value={session}
        onChange={(e) => setSession(e.target.value)}
        disabled={controlsDisabled}
      >
        {sessions.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>

      {isQualiSession(session) && (
        <>
          <label>Qualifying segment</label>
          <div className="phase-tabs">
            {(["all", "Q1", "Q2", "Q3"] as const).map((ph) => (
              <button
                key={ph}
                type="button"
                className={qualiPhase === ph ? "phase-tab active" : "phase-tab"}
                onClick={() => setQualiPhase(ph)}
                disabled={controlsDisabled}
              >
                {ph === "all" ? "All" : ph}
              </button>
            ))}
          </div>
        </>
      )}

      <p className="checkbox-row">
        <input
          type="checkbox"
          id="hidePit"
          checked={pitListMode === "hide"}
          onChange={(e) => onPitHide(e.target.checked)}
          disabled={controlsDisabled || pitListMode === "highlight"}
        />
        <label htmlFor="hidePit" style={{ margin: 0, marginLeft: "0.5rem" }}>
          Hide pit / out-laps
        </label>
      </p>
      <p className="checkbox-row">
        <input
          type="checkbox"
          id="highlightPit"
          checked={pitListMode === "highlight"}
          onChange={(e) => onPitHighlight(e.target.checked)}
          disabled={controlsDisabled || pitListMode === "hide"}
        />
        <label htmlFor="highlightPit" style={{ margin: 0, marginLeft: "0.5rem" }}>
          Highlight pit laps in list
        </label>
      </p>

      {session === "R" && (
        <>
          <p className="checkbox-row">
            <input
              type="checkbox"
              id="hideSc"
              checked={scListMode === "hide"}
              onChange={(e) => onScHide(e.target.checked)}
              disabled={controlsDisabled || scListMode === "highlight"}
            />
            <label htmlFor="hideSc" style={{ margin: 0, marginLeft: "0.5rem" }}>
              Hide SC / VSC laps
            </label>
          </p>
          <p className="checkbox-row">
            <input
              type="checkbox"
              id="highlightSc"
              checked={scListMode === "highlight"}
              onChange={(e) => onScHighlight(e.target.checked)}
              disabled={controlsDisabled || scListMode === "hide"}
            />
            <label htmlFor="highlightSc" style={{ margin: 0, marginLeft: "0.5rem" }}>
              Highlight SC / VSC laps
            </label>
          </p>
        </>
      )}

      <label>Driver A</label>
      <select
        value={driverA}
        onChange={(e) => setDriverA(e.target.value)}
        disabled={controlsDisabled || !drivers.length}
      >
        {drivers.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>

      <label>Driver A color</label>
      <div className="color-row">
        <input
          type="color"
          value={colorA}
          onChange={(e) => setColorA(e.target.value)}
          disabled={controlsDisabled}
          aria-label="Color for driver A trace"
        />
        <span>{driverA}</span>
      </div>

      <label>Lap A {lapsLoadingA ? "(loading…)" : ""}</label>
      {session === "R" && raceLapHint != null && lapA != null && (
        <p className="lap-counter">
          Race lap {lapA} of {raceLapHint}
        </p>
      )}
      <select
        value={lapA ?? ""}
        onChange={(e) => setLapA(Number(e.target.value))}
        disabled={!lapsReadyA || lapsLoadingA || !filteredA.length}
      >
        {lapsLoadingA ? (
          <option value="">Loading laps…</option>
        ) : !lapsA.length ? (
          <option value="">No laps loaded — check backend</option>
        ) : !filteredA.length ? (
          <option value="">No laps match filters ({lapsA.length} total)</option>
        ) : (
          <LapOptions
            laps={filteredA}
            session={session}
            pitListMode={pitListMode}
            scListMode={scListMode}
          />
        )}
      </select>
      <button
        type="button"
        className="secondary"
        onClick={onFastestA}
        disabled={!lapsReadyA || lapsLoadingA || !filteredA.length}
      >
        Fastest lap (A)
      </button>

      <p className="checkbox-row">
        <input
          type="checkbox"
          id="compare"
          checked={compare}
          onChange={(e) => setCompare(e.target.checked)}
          disabled={controlsDisabled}
        />
        <label htmlFor="compare" style={{ margin: 0, marginLeft: "0.5rem" }}>
          Compare second driver
        </label>
      </p>

      {compare && (
        <>
          <label>Driver B</label>
          <select
            value={driverB}
            onChange={(e) => setDriverB(e.target.value)}
            disabled={controlsDisabled || !drivers.length}
          >
            {drivers.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <label>Driver B color</label>
          <div className="color-row">
            <input
              type="color"
              value={colorB}
              onChange={(e) => setColorB(e.target.value)}
              disabled={controlsDisabled}
              aria-label="Color for driver B trace"
            />
            <span>{driverB}</span>
          </div>

          <label>Lap B {lapsLoadingB ? "(loading…)" : ""}</label>
          <select
            value={lapB ?? ""}
            onChange={(e) => setLapB(Number(e.target.value))}
            disabled={!lapsReadyB || lapsLoadingB || !filteredB.length}
          >
            {lapsLoadingB ? (
              <option value="">Loading laps…</option>
            ) : !filteredB.length ? (
              <option value="">No laps match filters</option>
            ) : (
              <LapOptions
                laps={filteredB}
                session={session}
                pitListMode={pitListMode}
                scListMode={scListMode}
              />
            )}
          </select>
          <button
            type="button"
            className="secondary"
            onClick={onFastestB}
            disabled={!lapsReadyB || lapsLoadingB || !filteredB.length}
          >
            Fastest lap (B)
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onLoad}
        disabled={loading || !lapsReadyA || (compare && !lapsReadyB) || !filteredA.length}
      >
        {loading ? "Loading telemetry…" : "Load analysis"}
      </button>
      {loading && <p className="loading">First load caches session data; later loads are faster.</p>}
    </>
  );
}
