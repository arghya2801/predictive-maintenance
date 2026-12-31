"""Creates the readings table and loads the held-out rows. Safe to run again."""
from pathlib import Path

from db import connect
from train import load, split

COLUMNS = ["id", "line", "seq", "air_temp", "process_temp", "speed", "torque", "tool_wear",
           "actual_failure", "failure_type"]


def main():
    _, rows = split(load())
    rows["seq"] = rows.groupby("line").cumcount()
    rows["actual_failure"] = rows.actual_failure.astype(bool)
    with connect() as conn, conn.cursor() as cur:
        cur.execute((Path(__file__).parent / "schema.sql").read_text())
        cur.executemany(
            f"INSERT INTO readings ({', '.join(COLUMNS)}) VALUES ({', '.join(['%s'] * len(COLUMNS))}) "
            "ON CONFLICT (id) DO NOTHING",
            rows[COLUMNS].astype(object).values.tolist())
        cur.execute("SELECT line, count(*) AS n FROM readings GROUP BY line ORDER BY line")
        print({r["line"]: r["n"] for r in cur.fetchall()})


if __name__ == "__main__":
    main()
