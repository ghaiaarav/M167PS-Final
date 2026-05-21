from fastapi import APIRouter, HTTPException, Query

from app.services import session_loader, telemetry

router = APIRouter(prefix="/api")


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/years")
def years():
    return {"years": session_loader.list_years()}


@router.get("/events")
def events(year: int = Query(...)):
    try:
        return {"events": session_loader.list_events(year)}
    except Exception as exc:
        raise HTTPException(500, str(exc)) from exc


@router.get("/sessions")
def sessions(year: int = Query(...), event: str = Query(...)):
    try:
        return {"sessions": session_loader.list_sessions(year, event)}
    except Exception as exc:
        raise HTTPException(500, str(exc)) from exc


@router.get("/drivers")
def drivers(
    year: int = Query(...),
    event: str = Query(...),
    session: str = Query(...),
):
    try:
        return {"drivers": session_loader.list_drivers(year, event, session)}
    except Exception as exc:
        raise HTTPException(500, str(exc)) from exc


@router.get("/laps")
def laps(
    year: int = Query(...),
    event: str = Query(...),
    session: str = Query(...),
    driver: str = Query(...),
):
    try:
        return {"laps": session_loader.list_laps(year, event, session, driver)}
    except Exception as exc:
        raise HTTPException(500, str(exc)) from exc


@router.get("/lap-analysis")
def lap_analysis(
    year: int = Query(...),
    event: str = Query(...),
    session: str = Query(...),
    driver: str = Query(...),
    lap: int = Query(...),
):
    try:
        return telemetry.build_lap_analysis(year, event, session, driver, lap)
    except Exception as exc:
        raise HTTPException(500, str(exc)) from exc


@router.get("/compare")
def compare(
    year: int = Query(...),
    event: str = Query(...),
    session: str = Query(...),
    driver_a: str = Query(...),
    lap_a: int = Query(...),
    driver_b: str = Query(...),
    lap_b: int = Query(...),
):
    try:
        return telemetry.build_compare(year, event, session, driver_a, lap_a, driver_b, lap_b)
    except Exception as exc:
        raise HTTPException(500, str(exc)) from exc
