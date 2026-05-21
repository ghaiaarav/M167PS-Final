import Plot from "react-plotly.js";
import type { Data } from "plotly.js";
import type { LapAnalysis } from "../types";

const LABEL_COLORS: Record<string, string> = {
  stable: "#3dd68c",
  near_limit: "#f5a623",
  instability: "#ff4757",
};

interface Props {
  lapA: LapAnalysis;
  lapB?: LapAnalysis | null;
  hoverDistance: number | null;
  onHover: (d: number | null) => void;
  colorA: string;
  colorB: string;
}

export default function TrackMap({ lapA, lapB, onHover, colorA, colorB }: Props) {
  const traces: Data[] = [
    {
      x: lapA.track.x,
      y: lapA.track.y,
      mode: "markers",
      type: "scatter",
      name: `${lapA.driver} · Lap ${lapA.lap_number}`,
      marker: {
        size: 4,
        color: lapA.segment_label.map((l) => LABEL_COLORS[l] ?? "#888"),
      },
      customdata: lapA.distance,
      hovertemplate: "Distance: %{customdata}m<br>%{text}<extra></extra>",
      text: lapA.segment_label,
    },
  ];

  if (lapB) {
    traces.push({
      x: lapB.track.x,
      y: lapB.track.y,
      mode: "lines",
      type: "scatter",
      name: `${lapB.driver} · Lap ${lapB.lap_number}`,
      line: { color: colorB, width: 1, dash: "dot" },
      opacity: 0.5,
    });
  }

  lapA.events.forEach((ev, i) => {
    const idx = lapA.distance.findIndex((d) => Math.abs(d - ev.distance) < 5);
    if (idx >= 0) {
      traces.push({
        x: [lapA.track.x[idx]],
        y: [lapA.track.y[idx]],
        mode: "markers",
        type: "scatter",
        name: i === 0 ? "Snap events" : undefined,
        showlegend: i === 0,
        marker: { size: 10, color: colorA, symbol: "x", line: { color: "#000", width: 1 } },
      });
    }
  });

  return (
    <Plot
      data={traces}
      layout={{
        title: { text: "Track map", font: { color: "#e8ecf4", size: 14 } },
        paper_bgcolor: "#161a22",
        plot_bgcolor: "#0d0f14",
        font: { color: "#8b95a8", size: 11 },
        margin: { l: 40, r: 20, t: 36, b: 40 },
        xaxis: { scaleanchor: "y", showgrid: false, zeroline: false },
        yaxis: { showgrid: false, zeroline: false },
        showlegend: true,
        legend: { orientation: "h", y: -0.15 },
      }}
      config={{ displayModeBar: false, responsive: true }}
      style={{ width: "100%", height: 280 }}
      onHover={(e) => {
        const cd = e.points[0]?.customdata;
        if (typeof cd === "number") onHover(cd);
      }}
      onUnhover={() => onHover(null)}
    />
  );
}
