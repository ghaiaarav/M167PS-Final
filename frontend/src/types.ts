export interface LapInfo {
  lap_number: number;
  lap_time_s: number;
  compound: string;
  qualifying_phase?: string | null;
  is_pit?: boolean;
  is_safety_car?: boolean;
  is_vsc?: boolean;
  race_lap_index?: number | null;
  race_total_laps?: number | null;
  label: string;
}

export type QualiPhaseFilter = "all" | "Q1" | "Q2" | "Q3";

/** Mutually exclusive lap-list display modes */
export type LapListMode = "normal" | "hide" | "highlight";

export interface LapStats {
  lap_time_s: number | null;
  compound: string;
  correction_count: number;
  intensity_score: number;
  mean_interval_ms: number | null;
  instability_index: number;
  time_lost_s: number;
}

export interface CorrectionEvent {
  distance: number;
  time_s: number;
  index: number;
}

export interface LapAnalysis {
  driver: string;
  lap_number: number;
  reference_lap: number;
  distance: number[];
  time_s: number[];
  throttle: number[];
  brake: number[];
  speed: number[];
  yaw_rate_proxy: number[];
  oversteer_snap: number[];
  lat_accel_proxy: number[];
  segment_label: string[];
  delta_time_cumulative: number[];
  events: CorrectionEvent[];
  track: { x: number[]; y: number[] };
  stats: LapStats;
}

export interface CompareResponse {
  lap_a: LapAnalysis;
  lap_b: LapAnalysis;
}
