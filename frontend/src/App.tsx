import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import {
  defaultColorForDriver,
  loadSlotColors,
  saveSlotColors,
} from "./colors";
import SessionPicker, { filterLaps } from "./components/SessionPicker";
import TelemetryCharts from "./components/TelemetryCharts";
import TrackMap from "./components/TrackMap";
import StatsCard from "./components/StatsCard";
import type { CompareResponse, LapAnalysis, LapInfo, LapListMode, QualiPhaseFilter } from "./types";

const sessionKey = (year: number, event: string, session: string) =>
  `${year}|${event}|${session}`;

export default function App() {
  const [years, setYears] = useState<number[]>([]);
  const [events, setEvents] = useState<string[]>([]);
  const [sessions, setSessions] = useState<string[]>([]);
  const [drivers, setDrivers] = useState<string[]>([]);

  const [year, setYear] = useState(2025);
  const [event, setEvent] = useState("");
  const [session, setSession] = useState("Q");
  const [driverA, setDriverA] = useState("NOR");
  const [driverB, setDriverB] = useState("LEC");
  const [lapsA, setLapsA] = useState<LapInfo[]>([]);
  const [lapsB, setLapsB] = useState<LapInfo[]>([]);
  const [lapA, setLapA] = useState<number | null>(null);
  const [lapB, setLapB] = useState<number | null>(null);
  const [compare, setCompare] = useState(false);

  const [qualiPhase, setQualiPhase] = useState<QualiPhaseFilter>("all");
  const [pitListMode, setPitListMode] = useState<LapListMode>("normal");
  const [scListMode, setScListMode] = useState<LapListMode>("normal");
  const [colorA, setColorA] = useState(() => defaultColorForDriver("NOR"));
  const [colorB, setColorB] = useState(() => defaultColorForDriver("LEC"));

  const [metaLoading, setMetaLoading] = useState(false);
  const [lapsLoadingA, setLapsLoadingA] = useState(false);
  const [lapsLoadingB, setLapsLoadingB] = useState(false);

  const [data, setData] = useState<CompareResponse | LapAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoverDistance, setHoverDistance] = useState<number | null>(null);

  const lapsFetchGenA = useRef(0);
  const lapsFetchGenB = useRef(0);

  const sk = sessionKey(year, event, session);
  const sessionReady = Boolean(event) && !metaLoading;
  const filteredA = useMemo(
    () => filterLaps(lapsA, session, qualiPhase, pitListMode, scListMode),
    [lapsA, session, qualiPhase, pitListMode, scListMode]
  );
  const filteredB = useMemo(
    () => filterLaps(lapsB, session, qualiPhase, pitListMode, scListMode),
    [lapsB, session, qualiPhase, pitListMode, scListMode]
  );
  const lapsReadyA = sessionReady && !lapsLoadingA && filteredA.length > 0;
  const lapsReadyB = !compare || (sessionReady && !lapsLoadingB && filteredB.length > 0);

  const persistColors = useCallback((a: string, b: string) => {
    saveSlotColors({ colorA: a, colorB: b });
  }, []);

  const handleColorA = useCallback(
    (hex: string) => {
      setColorA(hex);
      persistColors(hex, colorB);
    },
    [colorB, persistColors]
  );

  const handleColorB = useCallback(
    (hex: string) => {
      setColorB(hex);
      persistColors(colorA, hex);
    },
    [colorA, persistColors]
  );

  useEffect(() => {
    api.years().then((r) => setYears(r.years));
  }, []);

  useEffect(() => {
    setMetaLoading(true);
    setEvent("");
    api.events(year).then((r) => {
      const names = r.events.map((e) => e.name);
      setEvents(names);
      const vegas = names.find((n) => /vegas/i.test(n));
      setEvent(vegas ?? names[0] ?? "");
    }).finally(() => setMetaLoading(false));
  }, [year]);

  useEffect(() => {
    if (!event) return;
    setMetaLoading(true);
    api.sessions(year, event).then((r) => {
      setSessions(r.sessions);
      if (!r.sessions.includes(session)) {
        setSession(r.sessions.includes("Q") ? "Q" : r.sessions[0]);
      }
    }).finally(() => setMetaLoading(false));
  }, [year, event]);

  useEffect(() => {
    if (!event || !session) return;
    setMetaLoading(true);
    setDrivers([]);
    const a = driverA;
    const b = driverB;
    api.drivers(year, event, session).then((r) => {
      const codes = r.drivers.map((d) => d.code);
      setDrivers(codes);
      const newA = codes.includes("NOR") ? "NOR" : codes[0] ?? a;
      const newB = codes.find((c) => c !== newA) ?? codes[0] ?? b;
      setDriverA(newA);
      setDriverB(newB);
      const slots = loadSlotColors(newA, newB);
      setColorA(slots.colorA);
      setColorB(slots.colorB);
    }).finally(() => setMetaLoading(false));
  }, [sk]);

  useEffect(() => {
    setData(null);
    setLapsA([]);
    setLapA(null);
    if (!event || !driverA || !sessionReady) return;

    const gen = ++lapsFetchGenA.current;
    setLapsLoadingA(true);

    api.laps(year, event, session, driverA).then((r) => {
      if (gen !== lapsFetchGenA.current) return;
      setLapsA(r.laps);
      const visible = filterLaps(r.laps, session, qualiPhase, pitListMode, scListMode);
      if (visible.length) {
        const best = visible.reduce((a, b) => (a.lap_time_s < b.lap_time_s ? a : b));
        setLapA(best.lap_number);
      }
    }).catch((err) => {
      if (gen !== lapsFetchGenA.current) return;
      setLapsA([]);
      setError(err instanceof Error ? err.message : "Failed to load laps");
    }).finally(() => {
      if (gen === lapsFetchGenA.current) setLapsLoadingA(false);
    });
  }, [sk, driverA, year, event, session, sessionReady]);

  useEffect(() => {
    setLapsB([]);
    setLapB(null);
    if (!compare || !event || !driverB || !sessionReady) return;

    const gen = ++lapsFetchGenB.current;
    setLapsLoadingB(true);
    api.laps(year, event, session, driverB).then((r) => {
      if (gen !== lapsFetchGenB.current) return;
      setLapsB(r.laps);
      const visible = filterLaps(r.laps, session, qualiPhase, pitListMode, scListMode);
      if (visible.length) {
        const best = visible.reduce((a, b) => (a.lap_time_s < b.lap_time_s ? a : b));
        setLapB(best.lap_number);
      }
    }).finally(() => {
      if (gen === lapsFetchGenB.current) setLapsLoadingB(false);
    });
  }, [sk, driverB, compare, year, event, session, sessionReady]);

  useEffect(() => {
    if (!lapsA.length) return;
    const visible = filterLaps(lapsA, session, qualiPhase, pitListMode, scListMode);
    if (!visible.length) {
      setLapA(null);
      return;
    }
    if (lapA == null || !visible.some((l) => l.lap_number === lapA)) {
      const best = visible.reduce((a, b) => (a.lap_time_s < b.lap_time_s ? a : b));
      setLapA(best.lap_number);
    }
  }, [qualiPhase, pitListMode, scListMode, session, lapsA]);

  useEffect(() => {
    if (!compare || !lapsB.length) return;
    const visible = filterLaps(lapsB, session, qualiPhase, pitListMode, scListMode);
    if (!visible.length) {
      setLapB(null);
      return;
    }
    if (lapB == null || !visible.some((l) => l.lap_number === lapB)) {
      const best = visible.reduce((a, b) => (a.lap_time_s < b.lap_time_s ? a : b));
      setLapB(best.lap_number);
    }
  }, [qualiPhase, pitListMode, scListMode, session, lapsB, compare]);

  const onFastestA = () => {
    if (!filteredA.length) return;
    const best = filteredA.reduce((a, b) => (a.lap_time_s < b.lap_time_s ? a : b));
    setLapA(best.lap_number);
  };

  const onFastestB = () => {
    if (!filteredB.length) return;
    const best = filteredB.reduce((a, b) => (a.lap_time_s < b.lap_time_s ? a : b));
    setLapB(best.lap_number);
  };

  const onLoad = useCallback(async () => {
    if (lapA == null || !event) return;
    setLoading(true);
    setError(null);
    try {
      if (compare && lapB != null) {
        const res = await api.compare(year, event, session, driverA, lapA, driverB, lapB);
        setData(res);
      } else {
        const res = await api.lapAnalysis(year, event, session, driverA, lapA);
        setData(res);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [year, event, session, driverA, lapA, compare, driverB, lapB]);

  const lapAData = data && "lap_a" in data ? data.lap_a : (data as LapAnalysis | null);
  const lapBData = data && "lap_a" in data ? data.lap_b : null;

  return (
    <div className="app">
      <aside className="panel">
        <SessionPicker
          years={years}
          year={year}
          setYear={setYear}
          events={events}
          event={event}
          setEvent={setEvent}
          sessions={sessions}
          session={session}
          setSession={setSession}
          drivers={drivers}
          driverA={driverA}
          setDriverA={setDriverA}
          lapsA={lapsA}
          lapA={lapA}
          setLapA={setLapA}
          compare={compare}
          setCompare={setCompare}
          driverB={driverB}
          setDriverB={setDriverB}
          lapsB={lapsB}
          lapB={lapB}
          setLapB={setLapB}
          onLoad={onLoad}
          loading={loading}
          onFastestA={onFastestA}
          onFastestB={onFastestB}
          sessionReady={sessionReady}
          lapsLoadingA={lapsLoadingA}
          lapsLoadingB={lapsLoadingB}
          lapsReadyA={lapsReadyA}
          lapsReadyB={lapsReadyB}
          metaLoading={metaLoading}
          qualiPhase={qualiPhase}
          setQualiPhase={setQualiPhase}
          pitListMode={pitListMode}
          setPitListMode={setPitListMode}
          scListMode={scListMode}
          setScListMode={setScListMode}
          colorA={colorA}
          setColorA={handleColorA}
          colorB={colorB}
          setColorB={handleColorB}
        />
        {error && <p className="error">{error}</p>}
      </aside>

      <main className="main">
        {lapAData ? (
          <TelemetryCharts
            lapA={lapAData}
            lapB={lapBData}
            hoverDistance={hoverDistance}
            colorA={colorA}
            colorB={colorB}
          />
        ) : (
          <p className="loading" style={{ marginTop: "2rem" }}>
            Select session and lap, then click Load analysis.
          </p>
        )}
      </main>

      <aside className="panel panel-right">
        {lapAData && (
          <>
            <TrackMap
              lapA={lapAData}
              lapB={lapBData}
              hoverDistance={hoverDistance}
              onHover={setHoverDistance}
              colorA={colorA}
              colorB={colorB}
            />
            <StatsCard lapA={lapAData} lapB={lapBData} colorA={colorA} colorB={colorB} />
          </>
        )}
        <p className="footer-note">
          Q1/Q2/Q3 from lap timing gaps. Race laps show SC/VSC tags. Colors for A and B are
          independent (even if same driver).
        </p>
      </aside>
    </div>
  );
}
