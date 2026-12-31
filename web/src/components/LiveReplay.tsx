"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line as ChartLine,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import OperatingMap from "@/components/OperatingMap";
import WornTool from "@/components/WornTool";
import { LINES, SENSORS, api, percent, type Feed, type Line } from "@/lib/machine";

const clock = (at: number) => new Date(at * 1000).toLocaleTimeString();

export default function LiveReplay() {
  const [line, setLine] = useState<Line>("L");
  const [feed, setFeed] = useState<Feed & { line: Line; skew: number }>();
  const [now, setNow] = useState(0);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    let current: (Feed & { skew: number }) | undefined;
    let loading = false;

    const load = async () => {
      loading = true;
      try {
        const next = await api<Feed>(`/feed?line=${line}`, { signal: abort.signal });
        current = { ...next, skew: next.now - Date.now() / 1000 };
        setFeed({ ...current, line });
        setNow(next.now);
        setError(false);
      } catch {
        if (!abort.signal.aborted) setError(true);
      } finally {
        loading = false;
      }
    };

    const tick = () => {
      if (document.hidden || !current) return;
      const time = Date.now() / 1000 + current.skew;
      const end = current.readings.at(-1)!.at;
      if (time <= end) setNow(time);
      if (time > end - 5 * current.tick_seconds && !loading) load();
    };

    load();
    const timer = setInterval(tick, 500);
    return () => {
      abort.abort();
      clearInterval(timer);
    };
  }, [line, attempt]);

  const ready = feed?.line === line ? feed : undefined;
  const seen = ready?.readings.filter((r) => r.at <= now) ?? [];
  const latest = seen.at(-1);
  const events = seen.filter((r) => r.alert || r.actual_failure).reverse();

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">Live replay</h1>
          <p className="mt-2 max-w-prose text-muted">
            A simulated replay of test data the model never trained on. A new reading arrives every 3 seconds.
          </p>
        </div>
        <label className="grid gap-1 text-sm">
          Product line
          <select
            className="rounded border border-line bg-panel px-3 py-2 text-base"
            value={line}
            onChange={(e) => setLine(e.target.value as Line)}
          >
            {Object.entries(LINES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-4 border-l-4 border-alert bg-panel p-4">
          <p>
            {latest ? "New readings stopped arriving." : "Couldn't load the readings."} Check that the API and database are
            running.
          </p>
          <button
            className="rounded bg-brand px-4 py-2 font-medium text-panel"
            onClick={() => {
              setError(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {!latest && !error && <p className="py-24 text-center text-muted">Loading readings…</p>}

      {ready && latest && (
        <>
          <section className="grid bg-panel lg:grid-cols-[3fr_2fr]" aria-label="Current reading">
            <div className="p-3 sm:p-5">
              <OperatingMap
                reading={{ ...latest, line }}
                alert={latest.alert}
                trail={seen.slice(-9, -1)}
              />
              <p className="mt-2 text-sm text-muted">
                The shaded zones are where the dataset&apos;s published rules say a machine fails. They move with tool wear and
                temperature.
              </p>
            </div>
            <div className="flex flex-col border-t border-line p-5 lg:border-t-0 lg:border-l">
              <p>Predicted failure risk</p>
              <p className="font-display text-6xl font-semibold" data-testid="risk">
                {percent(latest.probability)}
              </p>
              <p className={`mt-2 self-start rounded px-2 py-1 font-medium ${latest.alert ? "bg-alert text-on-alert" : "bg-page"}`}>
                {latest.alert ? "⚠ Alert: failure predicted" : "✓ No failure predicted"}
              </p>
              <WornTool minutes={latest.tool_wear} />
              <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-2">
                {(["speed", "torque", "tool_wear", "air_temp", "process_temp"] as const).map((key) => (
                  <div key={key} className="col-span-2 flex justify-between border-b border-line pb-2">
                    <dt>{SENSORS[key].label}</dt>
                    <dd className="font-medium tabular-nums">
                      {latest[key].toLocaleString("en-US")} {SENSORS[key].unit}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section className="bg-panel p-5">
            <h2 className="text-2xl">Risk over the last two minutes</h2>
            <div className="mt-4 h-56">
              <ResponsiveContainer>
                <LineChart data={seen.slice(-40)} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="at" tickFormatter={clock} minTickGap={60} stroke="var(--muted)" fontSize={13} />
                  <YAxis domain={[0, 1]} ticks={[0, 0.5, 1]} tickFormatter={percent} stroke="var(--muted)" fontSize={13} />
                  <Tooltip
                    contentStyle={{ background: "var(--panel)", borderColor: "var(--line)" }}
                    labelFormatter={(at) => clock(Number(at))}
                    formatter={(p) => [percent(Number(p)), "Risk"]}
                  />
                  <ReferenceLine
                    y={ready.threshold}
                    stroke="var(--alert)"
                    strokeDasharray="6 4"
                    label={{ value: `Alert at ${percent(ready.threshold)}`, position: "insideTopLeft", fill: "var(--ink)", fontSize: 13 }}
                  />
                  <ChartLine dataKey="probability" stroke="var(--series)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-panel p-5">
            <h2 className="text-2xl">Alerts and failures</h2>
            <p className="mt-1 max-w-prose text-muted">Every alert is checked against what really happened in the dataset.</p>
            {events.length === 0 ? (
              <p className="mt-4">None in this window. About 1 reading in 30 is a failure.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-xl text-left">
                  <thead className="border-b border-line text-sm text-muted">
                    <tr>
                      <th className="py-2 font-medium">Time</th>
                      <th className="font-medium">Risk</th>
                      <th className="font-medium">Model</th>
                      <th className="font-medium">What happened</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((r) => (
                      <tr key={r.at} className="border-b border-line">
                        <td className="py-2">{clock(r.at)}</td>
                        <td>{percent(r.probability)}</td>
                        <td>
                          {r.alert && r.actual_failure && "✓ Caught it"}
                          {r.alert && !r.actual_failure && "✕ False alarm"}
                          {!r.alert && "✕ Missed it"}
                        </td>
                        <td>
                          {!r.actual_failure
                            ? "No failure"
                            : r.failure_type === "No Failure"
                              ? "Failure, cause not recorded"
                              : r.failure_type}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
