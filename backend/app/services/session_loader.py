"""FastF1 session loading with in-memory cache."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import fastf1
import pandas as pd

ROOT = Path(__file__).resolve().parents[3]
CACHE_DIR = ROOT / "cache"

_cache_ready = False


def _ensure_cache():
    global _cache_ready
    if not _cache_ready:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        fastf1.Cache.enable_cache(str(CACHE_DIR))
        _cache_ready = True


def list_years() -> list[int]:
    return list(range(2020, 2026))


def list_events(year: int) -> list[dict]:
    _ensure_cache()
    schedule = fastf1.get_event_schedule(year)
    events = []
    for _, row in schedule.iterrows():
        name = row.get("EventName") or row.get("Location")
        if pd.isna(name):
            continue
        events.append(
            {
                "name": str(name),
                "round": int(row["RoundNumber"]) if not pd.isna(row.get("RoundNumber")) else None,
            }
        )
    return events


@lru_cache(maxsize=8)
def get_session(year: int, event: str, session_type: str):
    _ensure_cache()
    aliases = [event]
    if "vegas" in event.lower() or "las vegas" in event.lower():
        aliases = list(dict.fromkeys([event, "Las Vegas", "Vegas"]))
    last_err = None
    for ev in aliases:
        try:
            session = fastf1.get_session(year, ev, session_type)
            session.load()
            return session
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Could not load session: {last_err}")


def _has_pit_time(val) -> bool:
    if val is None or pd.isna(val):
        return False
    try:
        if hasattr(val, "total_seconds") and val.total_seconds() <= 0:
            return False
    except Exception:
        pass
    return True


def _is_pit_lap(lap) -> bool:
    for col in ("PitOutTime", "PitInTime"):
        if col not in lap.index:
            continue
        if _has_pit_time(lap.get(col)):
            return True
    return False


def _is_out_or_in_lap(lap, session_type: str, median_lt: float) -> bool:
    """Out/in/slow laps — quali uses IsAccurate; pit times only if lap is also slow."""
    lt = lap["LapTime"].total_seconds()
    if session_type in ("Q", "SQ"):
        if "IsAccurate" in lap.index:
            acc = lap.get("IsAccurate")
            if acc is False or acc == 0:
                return True
        if _is_pit_lap(lap) and median_lt > 0 and lt > median_lt * 1.15:
            return True
        return False
    if _is_pit_lap(lap):
        return True
    return median_lt > 0 and lt > median_lt * 1.55


def list_sessions(year: int, event: str) -> list[str]:
    return ["FP1", "FP2", "FP3", "SQ", "S", "Q", "R"]


def list_drivers(year: int, event: str, session_type: str) -> list[dict]:
    session = get_session(year, event, session_type)
    drivers = []
    for code in session.drivers:
        try:
            abbrev = session.get_driver(code)["Abbreviation"]
        except Exception:
            abbrev = str(code)
        drivers.append({"code": abbrev, "number": str(code)})
    return sorted(drivers, key=lambda d: d["code"])


def _is_qualifying_session(session_type: str) -> bool:
    return session_type in ("Q", "SQ")


def _time_seconds(val) -> float | None:
    """Comparable time in seconds; FastF1 may use Timedelta or Timestamp."""
    if val is None:
        return None
    try:
        if pd.isna(val):
            return None
    except (TypeError, ValueError):
        pass
    if isinstance(val, pd.Timedelta):
        return float(val.total_seconds())
    if isinstance(val, pd.Timestamp):
        return float(val.timestamp())
    try:
        td = pd.to_timedelta(val, errors="coerce")
        if td is not None and not pd.isna(td):
            return float(td.total_seconds())
    except (ValueError, TypeError):
        pass
    try:
        ts = pd.to_datetime(val, errors="coerce")
        if ts is not None and not pd.isna(ts):
            return float(ts.timestamp())
    except (ValueError, TypeError):
        pass
    return None


def _quali_boundaries_from_race_control(session) -> list[float]:
    """Q2/Q3 start times from race control messages."""
    rc = session.race_control_messages
    if rc is None or len(rc) == 0 or "Message" not in rc.columns:
        return []
    bounds: list[float] = []
    for _, row in rc.iterrows():
        msg = str(row.get("Message", "")).upper()
        t = row.get("Time")
        if pd.isna(t):
            continue
        ts = _time_seconds(t)
        if ts is None:
            continue
        if "Q2" in msg and ("WILL START" in msg or "START" in msg):
            bounds.append(ts)
        elif "Q3" in msg and ("WILL START" in msg or "START" in msg):
            bounds.append(ts)
    return sorted(set(bounds))[:2]


def _quali_phase_from_time(lap_start, q2_start, q3_start) -> str:
    t = _time_seconds(lap_start)
    if t is None:
        return "Q1"
    if q3_start is not None and t >= q3_start:
        return "Q3"
    if q2_start is not None and t >= q2_start:
        return "Q2"
    return "Q1"


def _driver_quali_phases(driver_laps: pd.DataFrame) -> dict[int, str]:
    """Assign Q1/Q2/Q3 from gaps in this driver's lap start times."""
    if driver_laps.empty or "LapStartTime" not in driver_laps.columns:
        return {}
    ordered = driver_laps.sort_values("LapStartTime")
    phases: dict[int, str] = {}
    segment = 0
    prev_t = None
    gap_s = 180.0
    for _, lap in ordered.iterrows():
        t = _time_seconds(lap["LapStartTime"])
        if t is None:
            continue
        if prev_t is not None and (t - prev_t) > gap_s:
            segment = min(segment + 1, 2)
        phases[int(lap["LapNumber"])] = ("Q1", "Q2", "Q3")[segment]
        prev_t = t
    return phases


def _sc_periods(session) -> tuple[list[tuple], list[tuple]]:
    """Return (sc_periods, vsc_periods) as (start, end) timestamps from race control."""
    rc = session.race_control_messages
    if rc is None or len(rc) == 0:
        return [], []
    sc: list[tuple] = []
    vsc: list[tuple] = []
    sc_open = vsc_open = None
    for _, row in rc.iterrows():
        msg = str(row.get("Message", "")).upper()
        t = _time_seconds(row.get("Time"))
        if t is None:
            continue
        if "VIRTUAL SAFETY CAR" in msg or msg.startswith("VSC"):
            if vsc_open is None and any(k in msg for k in ("DEPLOYED", "IN THIS", "ENDING", "ALL CARS")):
                if "ENDING" in msg or "ENDED" in msg:
                    if vsc_open is not None:
                        vsc.append((vsc_open, t))
                        vsc_open = None
                elif "DEPLOYED" in msg or "IN THIS" in msg:
                    vsc_open = t
        elif "SAFETY CAR" in msg:
            if "DEPLOYED" in msg or "IN THIS" in msg:
                sc_open = t
            elif sc_open is not None and ("ENDING" in msg or "ENDED" in msg or "IN THIS LAP" in msg):
                sc.append((sc_open, t))
                sc_open = None
    if sc_open is not None:
        sc.append((sc_open, float("inf")))
    if vsc_open is not None:
        vsc.append((vsc_open, float("inf")))
    return sc, vsc


def _lap_in_periods(lap_start, lap_end, periods: list[tuple]) -> bool:
    t0 = _time_seconds(lap_start)
    if t0 is None:
        return False
    t1 = _time_seconds(lap_end) if lap_end is not None and not pd.isna(lap_end) else t0 + 120.0
    for start, end in periods:
        if t0 <= end and t1 >= start:
            return True
    return False


def list_laps(year: int, event: str, session_type: str, driver: str) -> list[dict]:
    session = get_session(year, event, session_type)
    laps = session.laps.pick_driver(driver)
    laps = laps[laps["LapTime"].notna()].copy()
    is_quali = _is_qualifying_session(session_type)
    is_race = session_type == "R"

    driver_phases: dict[int, str] = {}
    q2_start = q3_start = None
    if is_quali:
        driver_phases = _driver_quali_phases(laps)
        rc_bounds = _quali_boundaries_from_race_control(session)
        q2_start = rc_bounds[0] if len(rc_bounds) >= 1 else None
        q3_start = rc_bounds[1] if len(rc_bounds) >= 2 else None

    sc_periods, vsc_periods = _sc_periods(session) if is_race else ([], [])

    if "LapStartTime" in laps.columns:
        laps = laps.sort_values("LapStartTime")
    else:
        laps = laps.sort_values("LapNumber")

    median_lt = float(laps["LapTime"].dt.total_seconds().median()) if len(laps) else 0.0
    race_total = int(laps["LapNumber"].max()) if is_race and len(laps) else None

    result = []
    for idx, (_, lap) in enumerate(laps.iterrows()):
        lt = lap["LapTime"].total_seconds()
        compound = lap.get("Compound")
        compound = str(compound) if compound is not None and not pd.isna(compound) else ""
        mins = int(lt // 60)
        secs = lt - mins * 60
        time_str = f"{mins}:{secs:06.3f}" if mins else f"{secs:.3f}"
        lap_num = int(lap["LapNumber"])
        lap_start = lap.get("LapStartTime")
        lap_end = lap.get("Time") if "Time" in lap.index else None

        phase = None
        if is_quali:
            phase = driver_phases.get(lap_num)
            if phase is None and lap_start is not None and not pd.isna(lap_start):
                phase = _quali_phase_from_time(lap_start, q2_start, q3_start)
            if phase is None:
                phase = "Q1"

        is_pit = _is_out_or_in_lap(lap, session_type, median_lt)
        is_sc = _lap_in_periods(lap_start, lap_end, sc_periods) if is_race else False
        is_vsc = _lap_in_periods(lap_start, lap_end, vsc_periods) if is_race else False

        label = f"Lap {lap_num} · {time_str}"
        if is_race and race_total:
            label = f"Lap {lap_num}/{race_total} · {time_str}"
        if phase:
            label = f"Lap {lap_num} · {phase} · {time_str}"
        if is_pit:
            label += " · PIT"
        if is_sc:
            label += " · SC"
        if is_vsc:
            label += " · VSC"
        if compound:
            label += f" · {compound}"

        result.append(
            {
                "lap_number": lap_num,
                "lap_time_s": round(lt, 3),
                "compound": compound,
                "qualifying_phase": phase,
                "is_pit": is_pit,
                "is_safety_car": is_sc,
                "is_vsc": is_vsc,
                "race_lap_index": idx + 1 if is_race else None,
                "race_total_laps": race_total,
                "label": label,
            }
        )

    return result


def get_race_control(year: int, event: str, session_type: str) -> pd.DataFrame | None:
    session = get_session(year, event, session_type)
    rc = session.race_control_messages
    if rc is None or len(rc) == 0:
        return None
    return rc


def get_lap_telemetry(year: int, event: str, session_type: str, driver: str, lap_number: int) -> pd.DataFrame:
    session = get_session(year, event, session_type)
    laps = session.laps.pick_driver(driver)
    lap = laps[laps["LapNumber"] == lap_number]
    if lap.empty:
        raise ValueError(f"Lap {lap_number} not found for {driver}")
    tel = lap.iloc[0].get_telemetry()
    if tel is None or len(tel) < 20:
        raise ValueError("Insufficient telemetry")
    tel = tel.sort_values("Distance").reset_index(drop=True)
    tel["Driver"] = driver
    tel["LapNumber"] = lap_number
    return tel


def get_reference_lap_number(year: int, event: str, session_type: str, driver: str) -> int:
    session = get_session(year, event, session_type)
    laps = session.laps.pick_driver(driver)
    laps = laps[laps["LapTime"].notna()]
    if laps.empty:
        raise ValueError("No valid laps")
    return int(laps.loc[laps["LapTime"].idxmin()]["LapNumber"])
