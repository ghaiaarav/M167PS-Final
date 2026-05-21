import type { LapAnalysis } from "../types";

interface Props {
  lapA: LapAnalysis | null;
  lapB?: LapAnalysis | null;
  colorA?: string;
  colorB?: string;
}

function StatBlock({ lap, color }: { lap: LapAnalysis; color: string }) {
  const s = lap.stats;
  return (
    <>
      <h3 style={{ color }}>
        {lap.driver} — Lap {lap.lap_number}
      </h3>
      <div className="stats-grid">
        <span className="stat-label">Lap time</span>
        <span className="stat-value">{s.lap_time_s != null ? `${s.lap_time_s}s` : "—"}</span>
        <span className="stat-label">Compound</span>
        <span className="stat-value">{s.compound || "—"}</span>
        <span className="stat-label">Corrections</span>
        <span className="stat-value">{s.correction_count}</span>
        <span className="stat-label">Intensity</span>
        <span className="stat-value">{s.intensity_score}</span>
      </div>
    </>
  );
}

export default function StatsCard({ lapA, lapB, colorA, colorB }: Props) {
  if (!lapA) return null;
  return (
    <>
      <div className="stats-card">
        <StatBlock lap={lapA} color={colorA ?? "#e8ecf4"} />
      </div>
      {lapB && (
        <div className="stats-card">
          <StatBlock lap={lapB} color={colorB ?? "#e8ecf4"} />
          <p style={{ fontSize: "0.75rem", color: "var(--muted)", marginTop: "0.5rem" }}>
            Δ corrections: {lapB.stats.correction_count - lapA.stats.correction_count}
          </p>
        </div>
      )}
    </>
  );
}
