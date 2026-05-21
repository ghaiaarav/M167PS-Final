import type { CompareResponse, LapAnalysis, LapInfo } from "./types";

const BASE = "/api";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json();
}

export const api = {
  years: () => get<{ years: number[] }>("/years"),
  events: (year: number) => get<{ events: { name: string; round: number | null }[] }>(`/events?year=${year}`),
  sessions: (year: number, event: string) =>
    get<{ sessions: string[] }>(`/sessions?year=${year}&event=${encodeURIComponent(event)}`),
  drivers: (year: number, event: string, session: string) =>
    get<{ drivers: { code: string; number: string }[] }>(
      `/drivers?year=${year}&event=${encodeURIComponent(event)}&session=${session}`
    ),
  laps: (year: number, event: string, session: string, driver: string) =>
    get<{ laps: LapInfo[] }>(
      `/laps?year=${year}&event=${encodeURIComponent(event)}&session=${session}&driver=${driver}`
    ),
  lapAnalysis: (year: number, event: string, session: string, driver: string, lap: number) =>
    get<LapAnalysis>(
      `/lap-analysis?year=${year}&event=${encodeURIComponent(event)}&session=${session}&driver=${driver}&lap=${lap}`
    ),
  compare: (
    year: number,
    event: string,
    session: string,
    driverA: string,
    lapA: number,
    driverB: string,
    lapB: number
  ) =>
    get<CompareResponse>(
      `/compare?year=${year}&event=${encodeURIComponent(event)}&session=${session}&driver_a=${driverA}&lap_a=${lapA}&driver_b=${driverB}&lap_b=${lapB}`
    ),
};

export const DRIVER_COLORS: Record<string, string> = {
  NOR: "#FF8000",
  VER: "#3671C6",
  LEC: "#E8002D",
  HAM: "#27F4D2",
  RUS: "#64C4FF",
  PIA: "#FF8000",
  SAI: "#ED1131",
  ALO: "#229971",
};

export function driverColor(code: string): string {
  return DRIVER_COLORS[code] ?? "#aaaaaa";
}

export function sameDriverColor(a: string, b: string): boolean {
  return driverColor(a) === driverColor(b);
}
