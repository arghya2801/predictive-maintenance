import logging
import time
from pathlib import Path
from typing import Literal

import joblib
import numpy as np
import pandas as pd
import psycopg
from fastapi import FastAPI, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from db import connect
from features import SENSORS, USUAL, build, rules

TICK_SECONDS = 3
HISTORY = 40
MAP_SPEEDS = np.linspace(1150, 2900, 50)
MAP_TORQUES = np.linspace(4, 77, 36)
Line = Literal["L", "M", "H"]

bundle = joblib.load(Path(__file__).parent / "model" / "model.joblib")
logger = logging.getLogger(__name__)
app = FastAPI(title="Predictive maintenance API")


class Conditions(BaseModel):
    line: Line
    air_temp: float = Field(ge=280, le=320)
    process_temp: float = Field(ge=280, le=330)
    tool_wear: float = Field(ge=0, le=300)


class Reading(Conditions):
    speed: float = Field(ge=500, le=4000)
    torque: float = Field(ge=0, le=120)


def score(readings: pd.DataFrame) -> np.ndarray:
    return bundle["model"].predict_proba(build(readings))[:, 1]


@app.exception_handler(psycopg.Error)
def database_error(request: Request, error: psycopg.Error):
    logger.error("database error on %s: %s", request.url.path, error)
    return JSONResponse({"detail": "The database is not available."}, status_code=503)


@app.get("/health")
def health():
    with connect() as conn:
        n = conn.execute("SELECT count(*) AS n FROM readings").fetchone()["n"]
    return {"status": "ok", "model_version": bundle["version"], "readings": n}


@app.get("/feed")
def feed(line: Line, limit: int = Query(60, ge=1, le=120)):
    """The last HISTORY readings and the next `limit`, each with the time it is due."""
    now = time.time()
    tick = int(now // TICK_SECONDS)
    ticks = range(tick - HISTORY, tick + limit)
    with connect() as conn:
        n = conn.execute("SELECT count(*) AS n FROM readings WHERE line = %s", [line]).fetchone()["n"]
        if n == 0:
            return JSONResponse({"detail": "The readings table is empty. Run seed.py."}, status_code=503)
        rows = conn.execute("SELECT * FROM readings WHERE line = %s AND seq = ANY(%s)",
                            [line, list({t % n for t in ticks})]).fetchall()
        stale = [r for r in rows if r["model_version"] != bundle["version"]]
        if stale:
            for r, p in zip(stale, score(pd.DataFrame(stale))):
                r["probability"] = float(p)
            with conn.cursor() as cur:
                cur.executemany(
                    "UPDATE readings SET probability = %s, model_version = %s, scored_at = now() WHERE id = %s",
                    sorted(((r["probability"], bundle["version"], r["id"]) for r in stale), key=lambda v: v[2]))
    by_seq = {r["seq"]: r for r in rows}
    keep = ["id", *SENSORS, "actual_failure", "failure_type", "probability"]
    return {
        "now": now,
        "tick_seconds": TICK_SECONDS,
        "threshold": bundle["threshold"],
        "readings": [{"at": t * TICK_SECONDS, "alert": by_seq[t % n]["probability"] >= bundle["threshold"],
                      **{k: by_seq[t % n][k] for k in keep}} for t in ticks],
    }


@app.post("/predict")
def predict(reading: Reading):
    row = pd.DataFrame([reading.model_dump()])
    probability = float(score(row)[0])
    x = build(row)
    distance = bundle["neighbours"].kneighbors(bundle["scaler"].transform(x[USUAL]))[0][0, -1]
    values = x.iloc[0].to_dict() | reading.model_dump(exclude={"line"})
    return {
        "probability": probability,
        "threshold": bundle["threshold"],
        "alert": probability >= bundle["threshold"],
        "rules": [name for name, hit in rules(row).iloc[0].items() if hit],
        "outside_training": [k for k, (low, high) in bundle["ranges"].items() if not low <= values[k] <= high],
        "unusual": bool(distance > bundle["furthest_usual"]),
    }


@app.post("/map")
def risk_map(conditions: Conditions):
    """Predicted risk over the whole speed and torque plane, one row of the grid per torque."""
    speeds, torques = np.meshgrid(MAP_SPEEDS, MAP_TORQUES)
    grid = pd.DataFrame({"speed": speeds.ravel(), "torque": torques.ravel()}).assign(**conditions.model_dump())
    return {"speeds": [MAP_SPEEDS[0], MAP_SPEEDS[-1]], "torques": [MAP_TORQUES[0], MAP_TORQUES[-1]],
            "risk": score(grid).round(3).reshape(speeds.shape).tolist()}
