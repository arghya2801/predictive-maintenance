"""Tests improvements to the notebook's model. Usage: experiments.py data|features|limits|models|imbalance|tuning|blocked|final

Every experiment uses the development rows only, with 3 repeats of 5-fold CV.
The alert threshold for each fold is picked by cost on the other folds.
"final" scores the chosen setups once on rows no experiment has seen.
"""
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import (ExtraTreesClassifier, GradientBoostingClassifier,
                              HistGradientBoostingClassifier, RandomForestClassifier)
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import KFold, StratifiedKFold, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.utils.class_weight import compute_sample_weight

warnings.filterwarnings("ignore")
CSV = Path(__file__).parents[1] / "api" / "data" / "predictive_maintenance.csv"
MAINTENANCE, FAILURE = 2050, 10300
THRESHOLDS = np.linspace(0.01, 0.99, 99)

d = pd.read_csv(CSV, encoding="utf-8-sig")
d.columns = ["udi", "product", "type", "air", "proc", "speed", "torque", "wear", "target", "cause"]
d["power"] = 2 * np.pi * d.speed * d.torque / 60
d["dT"] = d.proc - d.air
d["strain"] = d.wear * d.torque
d["strain_ratio"] = d.strain / d.type.map({"L": 11000, "M": 12000, "H": 13000})
for t in "HLM":
    d["type_" + t] = (d.type == t).astype(int)

TYPES = ["type_H", "type_L", "type_M"]
OLD = ["wear", "power", "dT"] + TYPES
RAW = ["air", "proc", "speed", "torque"]
NEW = OLD + RAW + ["strain"]
PICK = OLD + ["speed", "torque", "strain"]
LEAN = ["wear", "power", "dT", "speed", "torque", "strain_ratio"]
GB = GradientBoostingClassifier(n_estimators=100, max_depth=3, subsample=0.8, random_state=0)
LR = LogisticRegression(max_iter=1000)

dev, final = train_test_split(d, test_size=0.2, stratify=d.target, random_state=2026)
dev, final = dev.sort_values("udi"), final.sort_values("udi")


def rules(x):
    limit = 13000 * x.type_H + 12000 * x.type_M + 11000 * x.type_L
    heat = (x.dT < 8.6) & (x.speed < 1380)
    power = (x.power < 3500) | (x.power > 9000)
    return heat, power, x.strain > limit


def cost(y, alert):
    return MAINTENANCE * alert.sum() + FAILURE * ((~alert) & (y == 1)).sum()


def best_threshold(y, s):
    return THRESHOLDS[int(np.argmin([cost(y, s >= t) for t in THRESHOLDS]))]


def fit(model, x, y, balanced=False):
    m = clone(model)
    return m.fit(x, y, sample_weight=compute_sample_weight("balanced", y)) if balanced else m.fit(x, y)


def evaluate(name, model, cols, balanced=False, drop=None, splitters=None):
    x, y = dev[cols], dev.target.to_numpy()
    runs = []
    for cv in splitters or [StratifiedKFold(5, shuffle=True, random_state=r) for r in range(3)]:
        s, alert, half = np.zeros(len(y)), np.zeros(len(y), bool), np.zeros(len(y), bool)
        folds = list(cv.split(x, y))
        for tr, te in folds:
            if drop is not None:
                tr = tr[~drop[tr]]
            s[te] = fit(model, x.iloc[tr], y[tr], balanced).predict_proba(x.iloc[te])[:, 1]
        for _, te in folds:
            rest = np.setdiff1d(np.arange(len(y)), te)
            alert[te] = s[te] >= best_threshold(y[rest], s[rest])
        half = s >= 0.5
        runs.append([average_precision_score(y, s), roc_auc_score(y, s), brier_score_loss(y, s),
                     half[y == 1].mean(), alert[y == 1].mean(), alert[y == 0].sum(), cost(y, alert) / 1000])
    m, sd = np.mean(runs, 0), np.std(runs, 0)
    print(f"{name:34} AP {m[0]:.3f}±{sd[0]:.3f}  AUC {m[1]:.3f}  Brier {m[2]:.4f}  recall@.5 {m[3]:.3f}  "
          f"recall@cost {m[4]:.3f}  false alarms {m[5]:5.1f}  cost ${m[6]:.0f}k±{sd[6]:.0f}", flush=True)


def experiment(which):
    y = dev.target.to_numpy()
    if which == "data":
        print("rows", len(d), "duplicates", d.drop(columns=["udi", "product"]).duplicated().sum(), "nulls", d.isna().sum().sum())
        print(pd.crosstab(d.cause, d.target))
        heat, power, strain = rules(d)
        for n, r, c in (("heat", heat, "Heat Dissipation Failure"), ("power", power, "Power Failure"), ("strain", strain, "Overstrain Failure")):
            print(f"{n}: rule fires {r.sum()}, all of them failures: {bool(d.target[r].all())}, covers {(r & (d.cause == c)).sum()}/{(d.cause == c).sum()}")
        unexplained = (d.target == 1) & ~(heat | power | strain)
        print("failures no rule explains:", d.cause[unexplained].value_counts().to_dict(), "wear range", d.wear[unexplained].agg(["min", "max"]).tolist())
        window = d.wear.between(200, 240)
        print("tool wear 200-240: rows", window.sum(), "tool wear failures", (window & (d.cause == "Tool Wear Failure")).sum())
        a = rules(dev)[0] | rules(dev)[1] | rules(dev)[2]
        a = a.to_numpy()
        print(f"rules on dev rows: recall {a[y == 1].mean():.3f} false alarms {(a & (y == 0)).sum()} cost ${cost(y, a) / 1000:.0f}k; no model ${FAILURE * y.sum() / 1000:.0f}k")
    if which == "features":
        evaluate("LR, notebook features (shipped)", LR, OLD)
        evaluate("GB, notebook features", GB, OLD)
        evaluate("GB, + strain", GB, OLD + ["strain"])
        evaluate("GB, + speed and torque", GB, OLD + ["speed", "torque"])
        evaluate("GB, + all raw columns", GB, OLD + RAW)
        evaluate("GB, + raw + strain", GB, NEW)
        evaluate("GB, raw only, no engineered", GB, ["wear"] + RAW + TYPES)
        evaluate("GB, no air/proc", GB, PICK)
    if which == "limits":
        evaluate("GB, + raw + strain ratio", GB, NEW + ["strain_ratio"])
        evaluate("GB, lean with strain ratio", GB, LEAN)
    if which == "models":
        from catboost import CatBoostClassifier
        from lightgbm import LGBMClassifier
        from xgboost import XGBClassifier
        evaluate("LR scaled", make_pipeline(StandardScaler(), LR), NEW)
        evaluate("Random forest", RandomForestClassifier(200, random_state=0, n_jobs=2), NEW)
        evaluate("Extra trees", ExtraTreesClassifier(200, random_state=0, n_jobs=2), NEW)
        evaluate("Hist gradient boosting", HistGradientBoostingClassifier(random_state=0), NEW)
        evaluate("LightGBM", LGBMClassifier(random_state=0, verbose=-1, n_jobs=2), NEW)
        evaluate("XGBoost", XGBClassifier(random_state=0, n_jobs=2), NEW)
        evaluate("CatBoost", CatBoostClassifier(iterations=300, random_state=0, verbose=0, thread_count=2, allow_writing_files=False), NEW)
    if which == "imbalance":
        evaluate("GB, balanced weights", GB, NEW, balanced=True)
        unclear = (((dev.target == 1) & (dev.cause == "No Failure")) | (dev.cause == "Random Failures")).to_numpy()
        evaluate("GB, train without unclear labels", GB, NEW, drop=unclear)
    if which == "tuning":
        for n, depth, rate, leaf in ((200, 3, 0.05, 1), (300, 4, 0.05, 10), (100, 4, 0.1, 5), (200, 2, 0.1, 1), (100, 5, 0.1, 20)):
            evaluate(f"GB n={n} depth={depth} rate={rate} leaf={leaf}",
                     clone(GB).set_params(n_estimators=n, max_depth=depth, learning_rate=rate, min_samples_leaf=leaf), NEW)
    if which == "blocked":
        blocks = [KFold(5)]
        evaluate("blocked: GB, notebook features", GB, OLD, splitters=blocks)
        evaluate("blocked: GB, + raw + strain", GB, NEW, splitters=blocks)
        evaluate("blocked: GB, no air/proc", GB, PICK, splitters=blocks)
        evaluate("blocked: GB, lean", GB, LEAN, splitters=blocks)
        print("heat failures by block:", [int((dev.cause.iloc[te] == "Heat Dissipation Failure").sum()) for _, te in KFold(5).split(dev)])
    if which == "final":
        yf = final.target.to_numpy()

        def report(name, alert):
            print(f"{name:42} caught {alert[yf == 1].sum()}/{yf.sum()}  false alarms {alert[yf == 0].sum():3}  cost ${cost(yf, alert) / 1000:.0f}k")
            return alert

        report("no model", np.zeros(len(yf), bool))
        for name, model, cols in (("LR, notebook features", LR, OLD), ("GB, notebook features", GB, OLD), ("GB, picked features", GB, PICK)):
            cv = StratifiedKFold(5, shuffle=True, random_state=0)
            oof = np.zeros(len(y))
            for tr, te in cv.split(dev[cols], y):
                oof[te] = fit(model, dev[cols].iloc[tr], y[tr]).predict_proba(dev[cols].iloc[te])[:, 1]
            t = best_threshold(y, oof)
            s = fit(model, dev[cols], y).predict_proba(final[cols])[:, 1]
            print(f"{name}: AP {average_precision_score(yf, s):.3f} AUC {roc_auc_score(yf, s):.3f}")
            report("  threshold 0.50", s >= 0.5)
            alert = report(f"  threshold {t:.2f}, by cost", s >= t)
        heat, power, strain = rules(final)
        report("three published rules", (heat | power | strain).to_numpy())
        print(pd.DataFrame({"cause": final.cause, "caught": alert})[yf == 1].groupby("cause").caught.agg(["sum", "count"]))


if __name__ == "__main__":
    experiment(sys.argv[1])
