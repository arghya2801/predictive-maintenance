import { STRAIN_LIMIT, type Reading, type RiskMap } from "@/lib/machine";

const W = 640;
const H = 420;
const PAD = { left: 48, right: 12, top: 12, bottom: 44 };
const SPEED = [1150, 2900] as const;
const TORQUE = [4, 77] as const;

const x = (speed: number) => PAD.left + ((speed - SPEED[0]) / (SPEED[1] - SPEED[0])) * (W - PAD.left - PAD.right);
const y = (torque: number) =>
  H - PAD.bottom - ((torque - TORQUE[0]) / (TORQUE[1] - TORQUE[0])) * (H - PAD.top - PAD.bottom);

const speeds = Array.from({ length: 60 }, (_, i) => SPEED[0] + ((SPEED[1] - SPEED[0]) * i) / 59);
const curve = (watts: number) => speeds.map((s) => `${x(s)},${y((watts * 60) / (2 * Math.PI * s))}`);

type Props = {
  reading: Reading;
  alert: boolean;
  trail?: { speed: number; torque: number }[];
  risk?: RiskMap;
  onPick?: (speed: number, torque: number) => void;
};

/** Speed against torque, with the zones where the published rules say this machine fails. */
export default function OperatingMap({ reading, alert, trail = [], risk, onPick }: Props) {
  const strainTorque = reading.tool_wear > 0 ? STRAIN_LIMIT[reading.line] / reading.tool_wear : Infinity;
  const tooCool = reading.process_temp - reading.air_temp < 8.6;
  const zone = { fill: "var(--alert)", fillOpacity: risk ? 0 : 0.16, stroke: "var(--alert)", strokeWidth: 1.5 };
  const top = PAD.top;
  const bottom = H - PAD.bottom;
  const label = { fontSize: 13, fill: "var(--ink)", stroke: "var(--panel)", strokeWidth: 4, paintOrder: "stroke" };

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onPick || (e.type === "pointermove" && e.buttons !== 1)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const py = ((e.clientY - box.top) / box.height) * H;
    const clamp = (v: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, v));
    onPick(
      Math.round(clamp(SPEED[0] + ((px - PAD.left) / (W - PAD.left - PAD.right)) * (SPEED[1] - SPEED[0]), SPEED)),
      Math.round(clamp(TORQUE[0] + ((bottom - py) / (bottom - top)) * (TORQUE[1] - TORQUE[0]), TORQUE)),
    );
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`h-auto w-full ${onPick ? "cursor-crosshair touch-none" : ""}`}
      role="img"
      aria-label={`Speed ${Math.round(reading.speed)} rpm and torque ${Math.round(reading.torque)} Nm. The model ${
        alert ? "predicts a failure" : "predicts no failure"
      }.`}
      onPointerDown={(e) => {
        if (onPick) e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={pick}
    >
      <clipPath id="plot">
        <rect x={PAD.left} y={top} width={W - PAD.left - PAD.right} height={bottom - top} />
      </clipPath>
      <rect x={PAD.left} y={top} width={W - PAD.left - PAD.right} height={bottom - top} fill="var(--page)" />
      <g clipPath="url(#plot)">
        {risk?.risk.map((row, i) =>
          row.map((p, j) => {
            if (p < 0.03) return null;
            const w = (W - PAD.left - PAD.right) / (row.length - 1);
            const h = (bottom - top) / (risk.risk.length - 1);
            return (
              <rect
                key={`${i}-${j}`}
                x={PAD.left + (j - 0.5) * w}
                y={bottom - (i + 0.5) * h}
                width={w}
                height={h}
                fill="var(--series)"
                opacity={p * 0.75}
                shapeRendering="crispEdges"
              />
            );
          }),
        )}
        <polygon {...zone} points={[...curve(9000), `${x(SPEED[1])},${top}`, `${x(SPEED[0])},${top}`].join(" ")} />
        <polygon {...zone} points={[...curve(3500), `${x(SPEED[1])},${bottom}`, `${x(SPEED[0])},${bottom}`].join(" ")} />
        {strainTorque < TORQUE[1] && (
          <rect {...zone} x={PAD.left} y={top} width={W} height={Math.max(0, y(strainTorque) - top)} />
        )}
        {tooCool && <rect {...zone} x={PAD.left} y={top} width={x(1380) - PAD.left} height={bottom - top} />}
        {trail.map((p, i) => (
          <circle key={i} cx={x(p.speed)} cy={y(p.torque)} r={3} fill="var(--ink)" opacity={(0.5 * (i + 1)) / trail.length} />
        ))}
        <circle
          className="needle"
          cx={x(reading.speed)}
          cy={y(reading.torque)}
          r={10}
          fill={alert ? "var(--alert)" : "var(--brand)"}
          stroke="var(--panel)"
          strokeWidth={3}
        />
      </g>
      <g pointerEvents="none">
        <text {...label} className="max-sm:text-[20px]" x={W - PAD.right - 8} y={top + 20} textAnchor="end">
          Over 9,000 W
        </text>
        <text {...label} className="max-sm:text-[20px]" x={PAD.left + 8} y={bottom - 8}>
          Under 3,500 W
        </text>
        {strainTorque < TORQUE[1] && (
          <text {...label} className="max-sm:text-[20px]" x={W - PAD.right - 8} y={Math.max(top + 38, y(strainTorque) - 6)} textAnchor="end">
            Overstrain above {Math.round(strainTorque)} Nm
          </text>
        )}
        {tooCool && (
          <text {...label} className="max-sm:text-[20px]" x={PAD.left + 8} y={(top + bottom) / 2}>
            Heat
          </text>
        )}
      </g>
      <g fontSize={13} className="max-sm:text-[20px]" fill="var(--muted)">
        {[1200, 1600, 2000, 2400, 2800].map((s) => (
          <text key={s} x={x(s)} y={bottom + 18} textAnchor="middle">
            {s.toLocaleString("en-US")}
          </text>
        ))}
        {[20, 40, 60].map((t) => (
          <text key={t} x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
            {t}
          </text>
        ))}
        <text x={(PAD.left + W) / 2} y={H - 6} textAnchor="middle">
          Speed, rpm
        </text>
        <text transform={`translate(14 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle">
          Torque, Nm
        </text>
      </g>
    </svg>
  );
}
