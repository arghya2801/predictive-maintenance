# Predictive maintenance

Predicts machine failures from sensor readings, with a live replay and a simulator.

- `web/` Next.js site: live replay, what-if simulator, results
- `api/` FastAPI service, model training, database setup
- `notebook/` the original notebook, unchanged, plus the experiments and [findings](notebook/FINDINGS.md)

## Run it on Windows

Needs Python 3.13, Node 22.13 or newer, and PowerShell 7.

First time only:

```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install --group api/pyproject.toml:dev fastapi==0.168.4 joblib==1.6.0 numpy==2.5.5 pandas==3.1.2 "psycopg[binary]==3.3.11" scikit-learn==1.10.0 uvicorn==0.58.0
npm install --prefix web
```

Every time:

```powershell
.\start.ps1
```

Then open http://localhost:3000. Ctrl+C stops everything.

The first run downloads a portable Postgres into `.cache/` and loads 2,000 test readings. The API docs are at http://localhost:8000/docs.

## Settings

| Variable | Used by | Default |
|---|---|---|
| `DATABASE_URL` | API | Local Postgres on port 5433 |
| `API_URL` | Website | `http://127.0.0.1:8000` |

## Checks

The API tests need the database: run `.\start.ps1 -SetupOnly` first, which leaves it running.

```powershell
cd api; ..\.venv\Scripts\python -m pytest
cd web; npm run lint; npm run build
```

## Retrain the model

```powershell
.venv\Scripts\python api\train.py
```

This rewrites `api/model/model.joblib` and `web/src/data/metrics.json`. The API rescores old readings when they are next viewed.
