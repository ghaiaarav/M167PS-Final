"""Telemetry proxies and per-lap instability metrics."""

from __future__ import annotations

import numpy as np
import pandas as pd

CORRECTION_SIGN_FLIP_WINDOW_S = 0.4
INSTABILITY_WEIGHTS = (0.4, 0.35, 0.25)


def time_seconds(series: pd.Series) -> np.ndarray:
    if pd.api.types.is_datetime64_any_dtype(series):
        return (series - series.iloc[0]).dt.total_seconds().to_numpy()
    if pd.api.types.is_timedelta64_dtype(series):
        return series.dt.total_seconds().to_numpy()
    try:
        return pd.to_timedelta(series).dt.total_seconds().to_numpy()
    except (ValueError, TypeError):
        return (
            pd.to_datetime(series) - pd.to_datetime(series).iloc[0]
        ).dt.total_seconds().to_numpy()


def epoch_seconds(series: pd.Series) -> np.ndarray:
    if pd.api.types.is_timedelta64_dtype(series):
        return series.dt.total_seconds().to_numpy()
    if pd.api.types.is_datetime64_any_dtype(series):
        return (series.astype("int64") / 1e9).to_numpy()
    try:
        return (pd.to_datetime(series).astype("int64") / 1e9).to_numpy()
    except (ValueError, TypeError):
        return pd.to_timedelta(series, errors="coerce").dt.total_seconds().to_numpy()


def compute_kinematics(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    t = time_seconds(out["Time"])
    dx = np.gradient(out["X"].to_numpy(), t)
    dy = np.gradient(out["Y"].to_numpy(), t)
    heading = np.unwrap(np.arctan2(dy, dx))
    yaw = np.gradient(heading, t)
    speed_mps = out["Speed"].to_numpy(dtype=float) * (1000.0 / 3600.0)
    v_safe = np.maximum(speed_mps, 1.0)
    lat_accel = (speed_mps**2) * (np.abs(yaw) / v_safe)
    out["yaw_rate_proxy"] = yaw
    out["lat_accel_proxy"] = lat_accel
    out["dyaw_dt"] = np.gradient(yaw, t)
    out["oversteer_snap"] = compute_oversteer_snap(out["dyaw_dt"].to_numpy(), t)
    return out


def compute_oversteer_snap(dyaw_dt: np.ndarray, t: np.ndarray, window_s: float = 0.22) -> np.ndarray:
    """Smoothed snap detector: rolling max of |d(yaw)/dt| over ~0.2s windows."""
    abs_d = np.abs(dyaw_dt)
    n = len(abs_d)
    if n == 0:
        return abs_d
    out = np.empty(n, dtype=float)
    for i in range(n):
        w = (t >= t[i] - window_s) & (t <= t[i] + window_s)
        out[i] = float(np.nanmax(abs_d[w])) if np.any(w) else float(abs_d[i])
    return out


def find_correction_indices(
    signal: np.ndarray,
    t: np.ndarray,
    threshold: float | None = None,
) -> np.ndarray:
    ay = np.abs(signal)
    if threshold is None:
        threshold = np.nanpercentile(ay, 85)
    peaks = []
    for i in range(1, len(signal) - 1):
        if ay[i] < threshold:
            continue
        if ay[i] < ay[i - 1] or ay[i] < ay[i + 1]:
            continue
        window = (t >= t[i] - CORRECTION_SIGN_FLIP_WINDOW_S) & (
            t <= t[i] + CORRECTION_SIGN_FLIP_WINDOW_S
        )
        signs = np.sign(signal[window])
        signs = signs[signs != 0]
        if len(signs) >= 2 and np.min(signs) * np.max(signs) < 0:
            peaks.append(i)
    return np.array(peaks, dtype=int)


def per_lap_metrics(lap_tel: pd.DataFrame) -> dict:
    tel = compute_kinematics(lap_tel)
    t = time_seconds(tel["Time"])
    snap = tel["oversteer_snap"].to_numpy()
    dyaw = tel["dyaw_dt"].to_numpy()
    peak_idx = find_correction_indices(snap, t)
    correction_count = len(peak_idx)
    if len(dyaw) > 10:
        top = np.nanpercentile(np.abs(dyaw), 90)
        intense = np.abs(dyaw)[np.abs(dyaw) >= top]
        intensity_score = float(np.mean(intense)) if len(intense) else 0.0
    else:
        intensity_score = 0.0
    if correction_count >= 2:
        mean_interval_ms = float(np.mean(np.diff(t[peak_idx]) * 1000.0))
    else:
        mean_interval_ms = None
    return {
        "correction_count": correction_count,
        "intensity_score": intensity_score,
        "mean_interval_ms": mean_interval_ms,
    }
