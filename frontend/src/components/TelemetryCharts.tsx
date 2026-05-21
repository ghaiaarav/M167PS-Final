import Plot from "react-plotly.js";
import type { Data, Layout } from "plotly.js";
import type { LapAnalysis } from "../types";

interface Props {
  lapA: LapAnalysis;
  lapB?: LapAnalysis | null;
  hoverDistance: number | null;
  colorA: string;
  colorB: string;
}

function lineStyle(
  color: string,
  role: "a" | "b",
  sameColor: boolean
): { color: string; width: number; dash?: "dash" } {
  const base = { color, width: 2 as number };
  if (role === "b" && sameColor) return { ...base, dash: "dash" as const };
  return base;
}

function baseLayout(
  title: string,
  yTitle: string,
  hoverDistance: number | null,
  subtitle?: string
): Partial<Layout> {
  return {
    title: { text: title, font: { color: "#e8ecf4", size: 12 } },
    annotations: subtitle
      ? [
          {
            text: subtitle,
            xref: "paper",
            yref: "paper",
            x: 0,
            y: 1.12,
            xanchor: "left",
            showarrow: false,
            font: { size: 9, color: "#8b95a8" },
          },
        ]
      : [],
    paper_bgcolor: "#161a22",
    plot_bgcolor: "#0d0f14",
    font: { color: "#8b95a8", size: 10 },
    margin: { l: 48, r: 16, t: subtitle ? 40 : 28, b: 32 },
    height: subtitle ? 190 : 170,
    xaxis: { title: "Distance (m)", gridcolor: "#2a3140" },
    yaxis: { title: yTitle, gridcolor: "#2a3140" },
    shapes:
      hoverDistance != null
        ? [
            {
              type: "line",
              xref: "x",
              yref: "paper",
              x0: hoverDistance,
              x1: hoverDistance,
              y0: 0,
              y1: 1,
              line: { color: "#ffffff", width: 1, dash: "dot" },
            },
          ]
        : [],
  };
}

function Chart({
  title,
  yTitle,
  traces,
  shapes = [],
  hoverDistance,
  subtitle,
}: {
  title: string;
  yTitle: string;
  traces: Data[];
  shapes?: NonNullable<Layout["shapes"]>;
  hoverDistance: number | null;
  subtitle?: string;
}) {
  const layout = baseLayout(title, yTitle, hoverDistance, subtitle);
  layout.shapes = [...(layout.shapes ?? []), ...shapes];
  return (
    <Plot data={traces} layout={layout} config={{ displayModeBar: false, responsive: true }} style={{ width: "100%" }} />
  );
}

export default function TelemetryCharts({ lapA, lapB, hoverDistance, colorA, colorB }: Props) {
  const dist = lapA.distance;
  const comparing = Boolean(lapB);
  const sameColor = comparing && colorA.toLowerCase() === colorB.toLowerCase();

  const snapA = lapA.oversteer_snap ?? lapA.yaw_rate_proxy;
  const snapB = lapB ? lapB.oversteer_snap ?? lapB.yaw_rate_proxy : [];

  const speedTraces: Data[] = [
    {
      x: dist,
      y: lapA.speed,
      name: lapA.driver,
      type: "scatter",
      mode: "lines",
      line: lineStyle(colorA, "a", sameColor),
    },
  ];
  if (lapB) {
    speedTraces.push({
      x: lapB.distance,
      y: lapB.speed,
      name: lapB.driver,
      type: "scatter",
      mode: "lines",
      line: lineStyle(colorB, "b", sameColor),
    });
  }

  const tbTraces: Data[] = [
    {
      x: dist,
      y: lapA.throttle,
      name: comparing ? `${lapA.driver} throttle` : "Throttle",
      type: "scatter",
      mode: "lines",
      line: { color: colorA, width: 1.5 },
    },
    {
      x: dist,
      y: lapA.brake,
      name: comparing ? `${lapA.driver} brake` : "Brake",
      type: "scatter",
      mode: "lines",
      line: { color: comparing ? colorA : "#888", width: 1.2, dash: "dot" },
    },
  ];
  if (lapB) {
    tbTraces.push(
      {
        x: lapB.distance,
        y: lapB.throttle,
        name: `${lapB.driver} throttle`,
        type: "scatter",
        mode: "lines",
        line: { color: colorB, width: 1.5, dash: sameColor ? "dash" : undefined },
      },
      {
        x: lapB.distance,
        y: lapB.brake,
        name: `${lapB.driver} brake`,
        type: "scatter",
        mode: "lines",
        line: { color: colorB, width: 1.2, dash: "dot" },
      }
    );
  }

  const snapTraces: Data[] = [
    {
      x: dist,
      y: snapA,
      name: comparing ? `${lapA.driver} snap` : "Rotation snap",
      type: "scatter",
      mode: "lines",
      line: { color: "#f5a623", width: 2, shape: "spline", smoothing: 0.6 },
    },
  ];
  if (lapB) {
    snapTraces.push({
      x: lapB.distance,
      y: snapB,
      name: `${lapB.driver} snap`,
      type: "scatter",
      mode: "lines",
      line: {
        color: "#f5a623",
        width: 2,
        shape: "spline",
        smoothing: 0.6,
        dash: sameColor ? "dash" : undefined,
      },
    });
  }

  const eventMarkers: Data[] = lapA.events.map((ev, i) => ({
    x: [ev.distance],
    y: [snapA[ev.index] ?? snapA[Math.min(ev.index, snapA.length - 1)]],
    mode: "markers",
    type: "scatter",
    name: i === 0 ? "Snap events" : undefined,
    showlegend: i === 0,
    marker: { size: 9, color: "#ff4757", symbol: "triangle-up" },
  }));

  const instabilityShapes: NonNullable<Layout["shapes"]> = [];
  let start: number | null = null;
  for (let i = 0; i < lapA.segment_label.length; i++) {
    if (lapA.segment_label[i] === "instability" && start === null) start = dist[i];
    if (lapA.segment_label[i] !== "instability" && start !== null) {
      instabilityShapes.push({
        type: "rect",
        xref: "x",
        yref: "paper",
        x0: start,
        x1: dist[i],
        y0: 0,
        y1: 1,
        fillcolor: "rgba(255,71,87,0.25)",
        line: { width: 0 },
        layer: "below",
      });
      start = null;
    }
  }

  const deltaTraces: Data[] = [
    {
      x: dist,
      y: lapA.delta_time_cumulative,
      name: lapA.driver,
      type: "scatter",
      mode: "lines",
      line: lineStyle(colorA, "a", sameColor),
    },
  ];
  if (lapB) {
    deltaTraces.push({
      x: lapB.distance,
      y: lapB.delta_time_cumulative,
      name: lapB.driver,
      type: "scatter",
      mode: "lines",
      line: lineStyle(colorB, "b", sameColor),
    });
  }

  return (
    <>
      <Chart title="Speed" yTitle="km/h" traces={speedTraces} hoverDistance={hoverDistance} />
      <Chart title="Throttle & brake" yTitle="pedal %" traces={tbTraces} hoverDistance={hoverDistance} />
      <Chart
        title="Oversteer snap (smoothed)"
        yTitle="snap intensity"
        subtitle="Peaks = rapid rotation changes. Triangles = detected events."
        traces={[...snapTraces, ...eventMarkers]}
        shapes={instabilityShapes}
        hoverDistance={hoverDistance}
      />
      <Chart
        title="Time lost vs personal best lap"
        yTitle="seconds"
        subtitle="Rising line = slower than that driver's fastest lap at this point."
        traces={deltaTraces}
        hoverDistance={hoverDistance}
      />
    </>
  );
}
