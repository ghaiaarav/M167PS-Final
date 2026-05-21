"""Build lap-analysis JSON payloads for the API."""

from __future__ import annotations

from functools import lru_cache

import numpy as np
import pandas as pd

from app.analysis.features import find_correction_indices, per_lap_metrics, time_seconds
from app.analysis.labels import label_points
from app.services import session_loader


def _brake_percent(series: pd.Series) -> pd.Series:
    """FastF1 Brake is often 0/1 boolean; scale to 0–100 for charts."""
    s = pd.to_numeric(series, errors="coerce").fillna(0).astype(float)
    if s.max() <= 1.0:
        return (s * 100.0).clip(0, 100)
    return s.clip(0, 100)


def _downsample(df: pd.DataFrame, n: int = 600) -> pd.DataFrame:
    if len(df) <= n:
        return df
    idx = np.linspace(0, len(df) - 1, n, dtype=int)
    return df.iloc[idx].reset_index(drop=True)


def _compute_time_lost(labeled: pd.DataFrame, ref: pd.DataFrame) -> float:
    dist = labeled["Distance"].to_numpy(dtype=float)
    speed = labeled["Speed"].to_numpy(dtype=float) * (1000.0 / 3600.0)
    ref_dist = ref["Distance"].to_numpy(dtype=float)
    ref_speed = ref["Speed"].to_numpy(dtype=float) * (1000.0 / 3600.0)
    ref_speed_interp = np.interp(dist, ref_dist, ref_speed, left=np.nan, right=np.nan)
    labels = labeled["segment_label"].to_numpy()
    lost = 0.0
    for i in range(1, len(dist)):
        if labels[i] != "instability":
            continue
        dd = dist[i] - dist[i - 1]
        if dd <= 0:
            continue
        v, vr = speed[i], ref_speed_interp[i]
        if np.isnan(vr) or v <= 0 or vr <= 0 or v >= vr:
            continue
        lost += (1.0 / v - 1.0 / vr) * dd
    return float(max(0.0, lost))


def _delta_time_cumulative(labeled: pd.DataFrame, ref: pd.DataFrame) -> list[float]:
    dist = labeled["Distance"].to_numpy(dtype=float)
    speed = labeled["Speed"].to_numpy(dtype=float) * (1000.0 / 3600.0)
    ref_dist = ref["Distance"].to_numpy(dtype=float)
    ref_speed = ref["Speed"].to_numpy(dtype=float) * (1000.0 / 3600.0)
    ref_speed_interp = np.interp(dist, ref_dist, ref_speed, left=np.nan, right=np.nan)
    cum = [0.0]
    for i in range(1, len(dist)):
        dd = dist[i] - dist[i - 1]
        v, vr = speed[i], ref_speed_interp[i]
        dt_actual = dd / v if v > 0 else 0
        dt_ref = dd / vr if vr and not np.isnan(vr) and vr > 0 else dt_actual
        cum.append(cum[-1] + (dt_actual - dt_ref))
    return [round(x, 4) for x in cum]


@lru_cache(maxsize=32)
def _driver_metrics_table(year: int, event: str, session_type: str, driver: str) -> tuple:
    """Per-lap metrics for z-scoring; cached so each driver/session is computed once."""
    laps = session_loader.list_laps(year, event, session_type, driver)
    timed = [x for x in laps if not x.get("is_pit")]
    timed.sort(key=lambda x: x["lap_time_s"])
    sample = timed[:8]
    rows: list[tuple] = []
    for lap_info in sample:
        try:
            tel = session_loader.get_lap_telemetry(
                year, event, session_type, driver, lap_info["lap_number"]
            )
            m = per_lap_metrics(tel)
            rows.append(
                (
                    lap_info["lap_number"],
                    m["correction_count"],
                    m["intensity_score"],
                    m.get("mean_interval_ms"),
                )
            )
        except Exception:
            continue
    return tuple(rows)


def _instability_index_from_table(
    table: tuple,
    lap_metrics: dict,
    lap_number: int,
) -> float:
    if not table:
        return 0.0
    df = pd.DataFrame(
        table, columns=["lap_number", "correction_count", "intensity_score", "mean_interval_ms"]
    )
    for col in ("correction_count", "intensity_score"):
        mu, sigma = df[col].mean(), df[col].std()
        df[f"z_{col}"] = (df[col] - mu) / sigma if sigma and sigma > 0 else 0.0
    inv = 1.0 / df["mean_interval_ms"].replace(0, np.nan)
    mu, sigma = inv.mean(), inv.std()
    df["z_freq"] = (inv - mu) / sigma if sigma and sigma > 0 else 0.0
    df["z_freq"] = df["z_freq"].fillna(0.0)
    target_corr = lap_metrics["correction_count"]
    target_int = lap_metrics["intensity_score"]
    z_corr = (target_corr - df["correction_count"].mean()) / (df["correction_count"].std() or 1)
    z_int = (target_int - df["intensity_score"].mean()) / (df["intensity_score"].std() or 1)
    z_freq = 0.0
    if lap_metrics.get("mean_interval_ms"):
        inv_t = 1.0 / lap_metrics["mean_interval_ms"]
        z_freq = (inv_t - inv.mean()) / (inv.std() or 1)
    return round(0.4 * z_corr + 0.35 * z_int + 0.25 * z_freq, 3)


def build_lap_analysis(
    year: int,
    event: str,
    session_type: str,
    driver: str,
    lap_number: int,
) -> dict:
    tel = session_loader.get_lap_telemetry(year, event, session_type, driver, lap_number)

    rc = session_loader.get_race_control(year, event, session_type)
    labeled = label_points(tel, rc)
    ref_lap = session_loader.get_reference_lap_number(year, event, session_type, driver)
    ref_tel = session_loader.get_lap_telemetry(year, event, session_type, driver, ref_lap)
    ref_labeled = label_points(ref_tel, rc)

    t = time_seconds(labeled["Time"])
    snap = labeled["oversteer_snap"].to_numpy()
    peak_idx = find_correction_indices(snap, t)
    metrics = per_lap_metrics(tel)

    lap_row = session_loader.list_laps(year, event, session_type, driver)
    lap_meta = next((x for x in lap_row if x["lap_number"] == lap_number), {})
    lap_time_s = lap_meta.get("lap_time_s")
    compound = lap_meta.get("compound", "")

    table = _driver_metrics_table(year, event, session_type, driver)
    instability_index = _instability_index_from_table(table, metrics, lap_number)

    time_lost = _compute_time_lost(labeled, ref_labeled)
    delta_cum = _delta_time_cumulative(labeled, ref_labeled)

    ds = _downsample(labeled)
    ds = ds.copy()
    ds["Brake"] = _brake_percent(ds["Brake"])
    delta_df = pd.DataFrame({"Distance": labeled["Distance"], "d": delta_cum})
    if len(delta_df) > 600:
        idx = np.linspace(0, len(delta_df) - 1, 600, dtype=int)
        delta_ds = delta_df.iloc[idx]["d"].round(4).tolist()
    else:
        delta_ds = delta_df["d"].round(4).tolist()
    events = []
    for idx in peak_idx:
        d = float(labeled["Distance"].iloc[idx])
        ti = float(time_seconds(labeled["Time"])[idx])
        events.append({"distance": round(d, 1), "time_s": round(ti, 3), "index": int(idx)})

    return {
        "driver": driver,
        "lap_number": lap_number,
        "reference_lap": ref_lap,
        "distance": [round(float(x), 1) for x in ds["Distance"]],
        "time_s": [round(float(x), 3) for x in time_seconds(ds["Time"])],
        "throttle": [round(float(x), 1) for x in ds["Throttle"]],
        "brake": [round(float(x), 1) for x in ds["Brake"]],
        "speed": [round(float(x), 1) for x in ds["Speed"]],
        "yaw_rate_proxy": [round(float(x), 4) for x in ds["yaw_rate_proxy"]],
        "oversteer_snap": [round(float(x), 4) for x in ds["oversteer_snap"]],
        "lat_accel_proxy": [round(float(x), 2) for x in ds["lat_accel_proxy"]],
        "segment_label": ds["segment_label"].tolist(),
        "delta_time_cumulative": delta_ds,
        "events": events,
        "track": {
            "x": [round(float(x), 1) for x in ds["X"]],
            "y": [round(float(x), 1) for x in ds["Y"]],
        },
        "stats": {
            "lap_time_s": lap_time_s,
            "compound": compound,
            "correction_count": metrics["correction_count"],
            "intensity_score": round(metrics["intensity_score"], 3),
            "mean_interval_ms": metrics["mean_interval_ms"],
            "instability_index": instability_index,
            "time_lost_s": round(time_lost, 3),
        },
    }


def build_compare(
    year: int,
    event: str,
    session_type: str,
    driver_a: str,
    lap_a: int,
    driver_b: str,
    lap_b: int,
) -> dict:
    a = build_lap_analysis(year, event, session_type, driver_a, lap_a)
    b = build_lap_analysis(year, event, session_type, driver_b, lap_b)
    return {"lap_a": a, "lap_b": b}
