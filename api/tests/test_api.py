import pytest
from fastapi.testclient import TestClient

import main
from db import connect

client = TestClient(main.app)
NORMAL = {"line": "M", "air_temp": 300, "process_temp": 310, "speed": 1500, "torque": 40, "tool_wear": 50}


def test_predict_separates_safe_from_failing():
    safe = client.post("/predict", json=NORMAL).json()
    overstrained = client.post("/predict", json=NORMAL | {"line": "L", "torque": 60, "tool_wear": 220}).json()
    assert not safe["alert"] and safe["rules"] == [] and safe["outside_training"] == [] and not safe["unusual"]
    assert overstrained["alert"] and "overstrain" in overstrained["rules"]


def test_predict_reports_values_never_seen_in_training():
    r = client.post("/predict", json=NORMAL | {"speed": 2800, "torque": 70}).json()
    assert "power" in r["outside_training"]


def test_predict_reports_unusual_combinations():
    r = client.post("/predict", json=NORMAL | {"speed": 2300, "torque": 27, "tool_wear": 225}).json()
    assert r["outside_training"] == [] and r["unusual"]


@pytest.mark.parametrize("bad", [{"line": "X"}, {"torque": -1}, {"speed": "fast"}, {"tool_wear": None}])
def test_predict_rejects_bad_input(bad):
    assert client.post("/predict", json=NORMAL | bad).status_code == 422


def test_map_matches_predict():
    grid = client.post("/map", json={k: v for k, v in NORMAL.items() if k not in ("speed", "torque")}).json()
    corner = client.post("/predict", json=NORMAL | {"speed": grid["speeds"][1], "torque": grid["torques"][1]}).json()
    assert grid["risk"][-1][-1] == pytest.approx(corner["probability"], abs=0.001)


@pytest.mark.parametrize("line", "LMH")
def test_feed_wraps_around_the_end(line, monkeypatch):
    with connect() as conn:
        n = conn.execute("SELECT count(*) AS n FROM readings WHERE line = %s", [line]).fetchone()["n"]
    last = n * 1_000_000 - 1
    monkeypatch.setattr(main.time, "time", lambda: last * main.TICK_SECONDS + 0.5)
    body = client.get("/feed", params={"line": line, "limit": 5}).json()
    readings = body["readings"]
    assert len(readings) == main.HISTORY + 5
    current = [r for r in readings if r["at"] <= body["now"]]
    assert len(current) == main.HISTORY + 1
    with connect() as conn:
        first = conn.execute("SELECT id FROM readings WHERE line = %s AND seq = 0", [line]).fetchone()["id"]
    assert readings[main.HISTORY + 1]["id"] == first


def test_feed_rescores_rows_from_an_older_model():
    reading = client.get("/feed", params={"line": "H"}).json()["readings"][-1]
    with connect() as conn:
        conn.execute("UPDATE readings SET probability = 9, model_version = 'old' WHERE id = %s", [reading["id"]])
    readings = client.get("/feed", params={"line": "H"}).json()["readings"]
    assert next(r for r in readings if r["id"] == reading["id"])["probability"] == pytest.approx(reading["probability"])


def test_feed_reports_a_missing_database(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres@127.0.0.1:1/none")
    assert client.get("/feed", params={"line": "L"}).status_code == 503
