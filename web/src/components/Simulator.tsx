"use client";

import { useEffect, useState } from "react";
import OperatingMap from "@/components/OperatingMap";
import WornTool from "@/components/WornTool";
import { LINES, SENSORS, api, percent, type Line, type Prediction, type Reading, type RiskMap } from "@/lib/machine";

const NORMAL: Reading = { line: "M", speed: 1500, torque: 40, tool_wear: 80, air_temp: 300, process_temp: 310 };
const PRESETS: [string, Reading][] = [
  ["Normal running", NORMAL],
  ["Overheating", { ...NORMAL, speed: 1330, torque: 50, air_temp: 302.5, process_temp: 310.5 }],
  ["Too much power", { ...NORMAL, speed: 1400, torque: 68 }],
  ["Worn tool under load", { ...NORMAL, line: "L", speed: 1350, torque: 58, tool_wear: 215 }],
];
const SLIDERS = [
  ["speed", 1150, 2900, 10],
  ["torque", 4, 77, 1],
  ["tool_wear", 0, 250, 1],
  ["air_temp", 295, 305, 0.1],
  ["process_temp", 305, 314, 0.1],
] as const;
const RULES: Record<string, string> = {
  heat: "Heat: the process is under 8.6 K warmer than the air, and speed is under 1,380 rpm",
  power: "Power: below 3,500 W or above 9,000 W",
  overstrain: "Overstrain: tool wear × torque is over this line's limit",
};

export default function Simulator() {
  const [reading, setReading] = useState(NORMAL);
  const [prediction, setPrediction] = useState<Prediction>();
  const [risk, setRisk] = useState<RiskMap>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { line, tool_wear, air_temp, process_temp } = reading;

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setPrediction(await api<Prediction>("/predict", { body: reading, signal: abort.signal }));
        setError(false);
      } catch {
        if (!abort.signal.aborted) setError(true);
      }
    }, 80);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [reading, attempt]);

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api<RiskMap>("/map", { body: { line, tool_wear, air_temp, process_temp }, signal: abort.signal })
        .then(setRisk)
        .catch(() => undefined);
    }, 150);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [line, tool_wear, air_temp, process_temp, attempt]);

  const alert = prediction?.alert ?? false;

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-4xl">Break the machine</h1>
        <p className="mt-2 max-w-prose text-muted">
          Drag the dot, move the sliders or pick a preset. The filled area shows where the model expects a failure. The outlines are
          the dataset&apos;s real failure rules, which the model was never told.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([name, preset]) => (
          <button
            key={name}
            className="rounded border border-brand px-4 py-2 font-medium text-brand hover:bg-panel"
            onClick={() => setReading(preset)}
          >
            {name}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-4 border-l-4 border-alert bg-panel p-4">
          <p>Couldn&apos;t get a prediction. Check that the API is running.</p>
          <button className="rounded bg-brand px-4 py-2 font-medium text-panel" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )}

      <div className="grid bg-panel lg:grid-cols-[3fr_2fr]">
        <div className="p-3 sm:p-5">
          <OperatingMap
            reading={reading}
            alert={alert}
            risk={risk}
            onPick={(speed, torque) => setReading((r) => ({ ...r, speed, torque }))}
          />
        </div>
        <div className="border-t border-line p-5 lg:border-t-0 lg:border-l">
          <div aria-live="polite">
            <p>Predicted failure risk</p>
            <p className="font-display text-6xl font-semibold" data-testid="risk">
              {prediction && !error ? percent(prediction.probability) : "–"}
            </p>
            {prediction && !error && (
              <p className={`mt-2 inline-block rounded px-2 py-1 font-medium ${alert ? "bg-alert text-on-alert" : "bg-page"}`}>
                {alert ? "⚠ Alert: failure predicted" : "✓ No failure predicted"}
              </p>
            )}
          </div>
          <WornTool minutes={tool_wear} />
          <div className="mt-5 grid gap-4">
            <label className="grid gap-1">
              Product line
              <select
                className="rounded border border-line bg-panel px-3 py-2"
                value={line}
                onChange={(e) => setReading({ ...reading, line: e.target.value as Line })}
              >
                {Object.entries(LINES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {SLIDERS.map(([key, min, max, step]) => (
              <label key={key} className="grid gap-1">
                <span className="flex justify-between">
                  {SENSORS[key].label}
                  <span className="font-medium tabular-nums">
                    {reading[key].toLocaleString("en-US")} {SENSORS[key].unit}
                  </span>
                </span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={reading[key]}
                  onChange={(e) => setReading({ ...reading, [key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {prediction && !error && (
        <div className="grid gap-6 md:grid-cols-2">
          <section>
            <h2 className="text-2xl">What the rules say</h2>
            {prediction.rules.length ? (
              <ul className="mt-2 list-disc pl-5">
                {prediction.rules.map((r) => (
                  <li key={r}>{RULES[r]}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2">None of the three failure rules apply here.</p>
            )}
          </section>
          <section>
            <h2 className="text-2xl">Can you trust this prediction?</h2>
            <p className="mt-2 max-w-prose">
              {prediction.outside_training.length
                ? `Not much. The training data has no readings like this. Outside its range: ${prediction.outside_training
                    .map((k) => SENSORS[k].label.toLowerCase())
                    .join(", ")}.`
                : prediction.unusual
                  ? "Be careful. Each value is normal by itself, but the training data has almost no readings that combine them this way. The model is guessing."
                  : "Yes, as far as this model goes. The training data has plenty of similar readings."}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
