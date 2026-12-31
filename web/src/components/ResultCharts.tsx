"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import metrics from "@/data/metrics.json";
import { SENSORS, dollars, percent } from "@/lib/machine";

const axis = { stroke: "var(--muted)", fontSize: 13 };
const tooltip = { background: "var(--panel)", borderColor: "var(--line)" };

export function ThresholdExplorer() {
  const [threshold, setThreshold] = useState(metrics.threshold);
  const at = metrics.thresholds.find((t) => t.threshold === threshold)!;
  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
      <div>
        <label className="grid gap-2">
          <span className="flex justify-between">
            Raise an alert when risk reaches <span className="font-medium tabular-nums">{percent(threshold)}</span>
          </span>
          <input
            type="range"
            min={0.01}
            max={0.99}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(Number(e.target.value).toFixed(2)))}
          />
        </label>
        <dl className="mt-5 grid grid-cols-[1fr_auto] gap-y-2" aria-live="polite">
          {[
            ["Failures caught", `${at.caught} of ${at.failures}`],
            ["Failures missed", at.failures - at.caught],
            ["False alarms", at.falseAlarms],
            ["Total cost", dollars(at.cost)],
          ].map(([name, value]) => (
            <div key={name} className="col-span-2 flex justify-between border-b border-line pb-2">
              <dt>{name}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          className="mt-4 rounded border border-brand px-4 py-2 font-medium text-brand"
          onClick={() => setThreshold(metrics.threshold)}
        >
          Back to {percent(metrics.threshold)}
        </button>
      </div>
      <figure>
        <figcaption>Total cost at each alert threshold</figcaption>
        <div className="mt-2 h-64">
          <ResponsiveContainer>
            <LineChart data={metrics.thresholds} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="threshold" type="number" domain={[0, 1]} tickFormatter={percent} {...axis} />
              <YAxis tickFormatter={dollars} {...axis} />
              <Tooltip
                contentStyle={tooltip}
                labelFormatter={(t) => `Alert at ${percent(Number(t))}`}
                formatter={(cost) => [dollars(Number(cost)), "Cost"]}
              />
              <ReferenceLine x={threshold} stroke="var(--ink)" strokeDasharray="6 4" />
              <Line dataKey="cost" stroke="var(--series)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

export function SensorExplorer() {
  const [sensor, setSensor] = useState<keyof typeof metrics.sensors>("torque");
  const { label, unit } = SENSORS[sensor];
  const bins = metrics.sensors[sensor].map((b) => ({ ...b, rate: b.failed / Math.max(1, b.ok + b.failed) }));
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-3">
        <label className="flex flex-wrap items-center gap-3">
          Share of readings that failed, by
          <select
            className="rounded border border-line bg-panel px-3 py-2"
            value={sensor}
            onChange={(e) => setSensor(e.target.value as typeof sensor)}
          >
            {Object.keys(metrics.sensors).map((key) => (
              <option key={key} value={key}>
                {SENSORS[key].label.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </figcaption>
      <div className="mt-4 h-64">
        <ResponsiveContainer>
          <BarChart data={bins} margin={{ top: 8, right: 12, bottom: 16, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="from"
              tickFormatter={(v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 1000 ? 1 : 0 })}
              minTickGap={24}
              label={{ value: `${label}, ${unit}`, position: "insideBottom", offset: -12, fill: "var(--muted)", fontSize: 13 }}
              {...axis}
            />
            <YAxis tickFormatter={percent} {...axis} />
            <Tooltip
              contentStyle={tooltip}
              cursor={{ fill: "var(--line)", opacity: 0.4 }}
              labelFormatter={(_, items) => {
                const b = items[0]?.payload;
                return b ? `${b.from} to ${b.to} ${unit}: ${b.failed} of ${b.ok + b.failed} failed` : "";
              }}
              formatter={(rate) => [percent(Number(rate)), "Failed"]}
            />
            <Bar dataKey="rate" fill="var(--series)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
