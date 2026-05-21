"""Heuristic labels for stable / near-limit / instability segments."""

from __future__ import annotations

import numpy as np
import pandas as pd

from app.analysis.features import compute_kinematics, epoch_seconds, time_seconds


def label_points(
    tel: pd.DataFrame,
    race_control: pd.DataFrame | None = None,
) -> pd.DataFrame:
    out = compute_kinematics(tel)
    if "Date" in out.columns:
        t = epoch_seconds(out["Date"])
    else:
        t = time_seconds(out["Time"])
    speed = out["Speed"].to_numpy(dtype=float)
    snap = out["oversteer_snap"].to_numpy()
    lat = out["lat_accel_proxy"].to_numpy()
    snap_thr = np.nanpercentile(snap, 92)
    lat_thr = np.nanpercentile(lat, 90)
    label = np.array(["stable"] * len(out), dtype=object)
    for i in range(len(out)):
        if snap[i] < snap_thr:
            continue
        window = (t >= t[i]) & (t <= t[i] + 1.0)
        if not window.any():
            continue
        v0 = speed[i]
        if v0 <= 0:
            continue
        vmin = np.nanmin(speed[window])
        if (v0 - vmin) / v0 >= 0.10:
            label[i] = "instability"
    if race_control is not None and len(race_control) and "Time" in race_control.columns:
        rc_times = epoch_seconds(race_control["Time"])
        for i in range(len(out)):
            if label[i] == "instability":
                continue
            if np.any(np.abs(rc_times - t[i]) <= 5.0) and snap[i] >= snap_thr * 0.8:
                label[i] = "instability"
    label[(lat >= lat_thr) & (label != "instability")] = "near_limit"
    out["segment_label"] = label
    return out
