CREATE TABLE IF NOT EXISTS readings (
    id             integer PRIMARY KEY,
    line           char(1) NOT NULL CHECK (line IN ('L', 'M', 'H')),
    seq            integer NOT NULL,
    air_temp       double precision NOT NULL,
    process_temp   double precision NOT NULL,
    speed          double precision NOT NULL,
    torque         double precision NOT NULL,
    tool_wear      double precision NOT NULL,
    actual_failure boolean NOT NULL,
    failure_type   text NOT NULL,
    probability    double precision,
    model_version  text,
    scored_at      timestamptz,
    UNIQUE (line, seq)
);
