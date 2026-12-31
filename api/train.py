"""Trains the model. Writes model/model.joblib and web/src/data/metrics.json."""
import html
import json
import re
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import StandardScaler

from features import FEATURES, SENSORS, USUAL, build, rules

ROOT = Path(__file__).parent
MODEL = ROOT / "model" / "model.joblib"
METRICS = ROOT.parent / "web" / "src" / "data" / "metrics.json"
NOTEBOOK = ROOT.parent / "notebook" / "Predictive_Maintenance_for_Industrial_Devices.ipynb"
VISIT_COST, FAILURE_COST = 2050, 10300
THRESHOLDS = np.linspace(0.01, 0.99, 99)
OLD_FEATURES = ["tool_wear", "power", "temp_diff", "type_H", "type_L", "type_M"]


def load() -> pd.DataFrame:
    d = pd.read_csv(ROOT / "data" / "predictive_maintenance.csv", encoding="utf-8-sig")
    d.columns = ["id", "product", "line", "air_temp", "process_temp", "speed", "torque", "tool_wear",
                 "actual_failure", "failure_type"]
    return d


def split(d: pd.DataFrame):
    train, held_out = train_test_split(d, test_size=0.2, stratify=d.actual_failure, random_state=2026)
    return train.sort_values("id"), held_out.sort_values("id")


def outcome(y, alert) -> dict:
    caught, false_alarms, failures = int(alert[y == 1].sum()), int(alert[y == 0].sum()), int(y.sum())
    return {"caught": caught, "falseAlarms": false_alarms, "failures": failures,
            "cost": VISIT_COST * (caught + false_alarms) + FAILURE_COST * (failures - caught)}


def out_of_fold(model, x, y, seed=0):
    s = np.zeros(len(y))
    for fit, check in StratifiedKFold(5, shuffle=True, random_state=seed).split(x, y):
        s[check] = model.fit(x.iloc[fit], y[fit]).predict_proba(x.iloc[check])[:, 1]
    return s


def cheapest_threshold(y, s) -> float:
    return float(THRESHOLDS[int(np.argmin([outcome(y, s >= t)["cost"] for t in THRESHOLDS]))])


def notebook_table() -> list[dict]:
    cells = json.loads(NOTEBOOK.read_text(encoding="utf-8"))["cells"]
    source = "best_model = compare_models(sort = 'AUC')"
    cell = next(c for c in cells if "".join(c["source"]).strip() == source)
    rows = []
    for output in cell["outputs"]:
        table = "".join(output.get("data", {}).get("text/html", []))
        for tr in re.findall(r"<tr.*?</tr>", table, re.DOTALL):
            v = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[hd].*?</t[hd]>", tr, re.DOTALL)]
            if len(v) == 10 and v[1] != "Model":
                rows.append(dict(zip(["name", "accuracy", "auc", "recall", "precision", "f1"],
                                     [v[1], *map(float, v[2:7])])))
    assert len(rows) == 15, len(rows)
    return rows


def main():
    d = load()
    train, held_out = split(d)
    x, y = build(train), train.actual_failure.to_numpy()
    xh, yh = build(held_out), held_out.actual_failure.to_numpy()
    old_boosting = GradientBoostingClassifier(n_estimators=100, max_depth=3, subsample=0.8, random_state=0)
    boosting = clone(old_boosting).set_params(min_samples_leaf=20)
    logistic = LogisticRegression(max_iter=1000)

    oof = out_of_fold(boosting, x, y)
    threshold = cheapest_threshold(y, oof)
    recalls = []
    for seed in range(1, 4):
        s = out_of_fold(boosting, x, y, seed)
        recalls.append((s >= cheapest_threshold(y, s))[y == 1].mean())

    old_lr = logistic.fit(x[OLD_FEATURES], y).predict_proba(xh[OLD_FEATURES])[:, 1]
    old_gb = old_boosting.fit(x[OLD_FEATURES], y).predict_proba(xh[OLD_FEATURES])[:, 1]
    boosting.fit(x, y)
    score = boosting.predict_proba(xh)[:, 1]
    alert = score >= threshold

    ranges = {c: [float(x[c].min()), float(x[c].max())] for c in FEATURES if not c.startswith("type_")}
    ranges |= {c: [float(train[c].min()), float(train[c].max())] for c in SENSORS}
    scaler = StandardScaler().fit(x[USUAL])
    neighbours = NearestNeighbors(n_neighbors=5).fit(scaler.transform(x[USUAL]))
    furthest_usual = float(np.quantile(neighbours.kneighbors()[0][:, -1], 0.99))
    version = f"gb-{pd.util.hash_pandas_object(pd.Series(score.round(6))).sum():016x}"[:11]
    MODEL.parent.mkdir(exist_ok=True)
    joblib.dump({"model": boosting, "threshold": threshold, "ranges": ranges, "version": version,
                 "scaler": scaler, "neighbours": neighbours, "furthest_usual": furthest_usual}, MODEL)

    causes = held_out.assign(alert=alert)[yh == 1].groupby("failure_type").alert.agg(["sum", "count"])
    sensors = {}
    for c in [*SENSORS, "power", "temp_diff", "strain"]:
        values = build(d)[c] if c not in d else d[c]
        edges = np.histogram_bin_edges(values, 24)
        ok = np.histogram(values[d.actual_failure == 0], edges)[0]
        failed = np.histogram(values[d.actual_failure == 1], edges)[0]
        sensors[c] = [{"from": round(float(a), 2), "to": round(float(b), 2), "ok": int(o), "failed": int(f)}
                      for a, b, o, f in zip(edges, edges[1:], ok, failed)]
    metrics = {
        "version": version,
        "threshold": round(threshold, 2),
        "visitCost": VISIT_COST,
        "failureCost": FAILURE_COST,
        "rows": {"total": len(d), "train": len(train), "heldOut": len(held_out), "failures": int(d.actual_failure.sum())},
        "crossValidatedRecall": round(float(np.mean(recalls)), 3),
        "averagePrecision": round(float(average_precision_score(yh, score)), 3),
        "comparison": [
            {"name": "No model", **outcome(yh, np.zeros(len(yh), bool))},
            {"name": "Original logistic regression", **outcome(yh, old_lr >= 0.5)},
            {"name": "Notebook's gradient boosting", **outcome(yh, old_gb >= 0.5)},
            {"name": "New gradient boosting", **outcome(yh, alert)},
            {"name": "Three published rules, no ML", **outcome(yh, rules(held_out).any(axis=1).to_numpy())},
        ],
        "thresholds": [{"threshold": round(float(t), 2), **outcome(yh, score >= t)} for t in THRESHOLDS],
        "causes": [{"cause": k, "caught": int(r["sum"]), "total": int(r["count"])} for k, r in causes.iterrows()],
        "failureTypes": d.failure_type[d.failure_type != "No Failure"].value_counts().to_dict(),
        "correlation": {"columns": SENSORS, "values": d[SENSORS].corr().round(2).to_numpy().tolist()},
        "sensors": sensors,
        "ranges": ranges,
        "notebook": {
            "models": notebook_table(),
            "confusion": {"gradientBoosting": [[2888, 10], [56, 46]], "logisticRegression": [[2898, 0], [99, 3]]},
        },
    }
    METRICS.parent.mkdir(parents=True, exist_ok=True)
    METRICS.write_text(json.dumps(metrics, indent=1), encoding="utf-8", newline="\n")
    for row in metrics["comparison"]:
        print(row)
    print("threshold", threshold, "version", version, "cross-validated recall", metrics["crossValidatedRecall"])


if __name__ == "__main__":
    main()
