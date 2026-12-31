import numpy as np
import pandas as pd

SENSORS = ["air_temp", "process_temp", "speed", "torque", "tool_wear"]
FEATURES = ["tool_wear", "power", "temp_diff", "type_H", "type_L", "type_M", "speed", "torque", "strain"]
USUAL = ["speed", "torque", "tool_wear", "temp_diff"]
STRAIN_LIMIT = {"L": 11000, "M": 12000, "H": 13000}


def build(readings: pd.DataFrame) -> pd.DataFrame:
    """Turns raw sensor columns plus `line` into the model's features."""
    x = readings[["speed", "torque", "tool_wear"]].astype(float)
    x["power"] = 2 * np.pi * x.speed * x.torque / 60
    x["temp_diff"] = readings.process_temp.astype(float) - readings.air_temp.astype(float)
    x["strain"] = x.tool_wear * x.torque
    for line in "HLM":
        x["type_" + line] = (readings.line == line).astype(int)
    return x[FEATURES]


def rules(readings: pd.DataFrame) -> pd.DataFrame:
    """The dataset's published failure rules, one boolean column each."""
    x = build(readings)
    return pd.DataFrame({
        "heat": (x.temp_diff < 8.6) & (x.speed < 1380),
        "power": (x.power < 3500) | (x.power > 9000),
        "overstrain": x.strain > readings.line.map(STRAIN_LIMIT),
    })
