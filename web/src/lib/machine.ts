export type Line = "L" | "M" | "H";

export type Conditions = { line: Line; air_temp: number; process_temp: number; tool_wear: number };
export type Reading = Conditions & { speed: number; torque: number };
export type FeedReading = Omit<Reading, "line"> & {
  id: number;
  at: number;
  probability: number;
  alert: boolean;
  actual_failure: boolean;
  failure_type: string;
};
export type Feed = { now: number; tick_seconds: number; threshold: number; readings: FeedReading[] };
export type Prediction = {
  probability: number;
  threshold: number;
  alert: boolean;
  rules: string[];
  outside_training: string[];
  unusual: boolean;
};
export type RiskMap = { speeds: [number, number]; torques: [number, number]; risk: number[][] };

export const LINES: Record<Line, string> = {
  L: "Low-quality line (L)",
  M: "Medium-quality line (M)",
  H: "High-quality line (H)",
};

export const WORN_TOOL = 200;

export const STRAIN_LIMIT: Record<Line, number> = { L: 11000, M: 12000, H: 13000 };

export const SENSORS: Record<string, { label: string; unit: string }> = {
  speed: { label: "Speed", unit: "rpm" },
  torque: { label: "Torque", unit: "Nm" },
  tool_wear: { label: "Tool wear", unit: "min" },
  air_temp: { label: "Air temperature", unit: "K" },
  process_temp: { label: "Process temperature", unit: "K" },
  power: { label: "Power", unit: "W" },
  temp_diff: { label: "Temperature difference", unit: "K" },
  strain: { label: "Tool wear × torque", unit: "min·Nm" },
};

export const percent = (p: number) => (p > 0 && p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);
export const dollars = (n: number) => `$${Math.round(n / 1000)}k`;

export async function api<T>(path: string, init?: { body?: unknown; signal?: AbortSignal }): Promise<T> {
  const response = await fetch(`/api${path}`, {
    signal: init?.signal,
    ...(init?.body !== undefined && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(init.body),
    }),
  });
  if (!response.ok) throw new Error(`The API answered with status ${response.status}.`);
  return response.json();
}
