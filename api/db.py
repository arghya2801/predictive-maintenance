import os

import psycopg
from psycopg.rows import dict_row

LOCAL = "postgresql://postgres:postgres@127.0.0.1:5433/postgres"


def connect() -> psycopg.Connection:
    # ponytail: one connection per request, add psycopg_pool if traffic makes connecting the slow part
    return psycopg.connect(os.environ.get("DATABASE_URL", LOCAL), row_factory=dict_row, connect_timeout=10)
