"""Reruns the original notebook's PyCaret steps. Usage: reproduce.py compare|cost"""
import inspect
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")
from pycaret.classification import ClassificationExperiment
from sklearn.metrics import confusion_matrix

CSV = Path(__file__).parents[1] / "api" / "data" / "predictive_maintenance.csv"


def load():
    d = pd.read_csv(CSV, encoding="utf-8-sig")
    d.columns = ["UDI", "Product ID", "Type", "Air temperature", "Process temperature",
                 "Rotational speed", "Torque", "Tool wear", "Machine failure", "Failure type"]
    d["Power"] = 2 * np.pi * d["Rotational speed"] * d["Torque"] / 60
    d["temp_diff"] = d["Process temperature"] - d["Air temperature"]
    d = pd.get_dummies(d[["Type", "Tool wear", "Machine failure", "Power", "temp_diff"]])
    types = ["Type_H", "Type_L", "Type_M"]
    d[types] = d[types].astype(int)
    return d


def cost_benefit(y_true, y_pred):
    tp = np.where((y_pred == 1) & (y_true == 1), 10300 - 2050, 0)
    fp = np.where((y_pred == 1) & (y_true == 0), -2050, 0)
    return np.sum([fp, tp])


def cost_benefit_kwargs(y_true, y_pred, **kwargs):
    return cost_benefit(np.asarray(y_true), np.asarray(y_pred))


exp = ClassificationExperiment()
exp.setup(load(), target="Machine failure", session_id=42, data_split_stratify=True,
          n_jobs=3, verbose=False, html=False)
pd.set_option("display.width", 200, "display.max_columns", 20)

if sys.argv[1] == "compare":
    exp.compare_models(sort="AUC", verbose=False)
    print(exp.pull().to_string())
    for name in ("gbc", "lr"):
        m = exp.create_model(name, cross_validation=False, verbose=False)
        pred = exp.predict_model(m, verbose=False)
        print(name, confusion_matrix(pred["Machine failure"], pred["prediction_label"]).tolist())
else:
    metric = exp.add_metric("cost_benefit", "Cost-Benefit", cost_benefit)
    try:
        y = exp.y_test
        print("called by PyCaret's wrapper:", metric["Score Function"](y, y, pos_label=1))
    except Exception as e:
        print("wrapper error:", type(e).__name__, e)
    print(inspect.getsource(type(metric["Score Function"])))
    exp.compare_models(include=["lr", "gbc"], sort="Cost-Benefit", verbose=False)
    print("original metric\n", exp.pull().to_string())
    exp.remove_metric("Cost-Benefit")
    exp.add_metric("cost_benefit", "Cost-Benefit", cost_benefit_kwargs)
    exp.compare_models(include=["lr", "gbc", "rf", "dt", "lightgbm"], sort="Cost-Benefit", verbose=False)
    print("fixed metric\n", exp.pull().to_string())
