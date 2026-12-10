/** Hand-rolled SVG trend chart: your score vs each competitor per check.
 * No chart dependency; values are % of answers mentioning the business. */
export interface TrendPoint {
  date: string;
  you: number;
  competitors: { name: string; rate: number }[];
}

const COMPETITOR_COLORS = ["#e8a33d", "#3ecf8e", "#e5739e", "#4db6d9", "#b8a33d", "#8d6e63"];

export default function TrendChart({
  data,
  businessName,
}: {
  data: TrendPoint[];
  businessName: string;
}) {
  const W = 640;
  const H = 220;
  const PAD_L = 36;
  const PAD_R = 12;
  const PAD_T = 12;
  const PAD_B = 28;
  const x = (i: number) =>
    data.length === 1
      ? W / 2
      : PAD_L + (i * (W - PAD_L - PAD_R)) / (data.length - 1);
  const y = (v: number) => PAD_T + (1 - v / 100) * (H - PAD_T - PAD_B);
  const line = (values: number[]) =>
    values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v)}`).join(" ");
  const competitorNames = data[0]?.competitors.map((c) => c.name) ?? [];

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" role="img" aria-label="Visibility trend chart">
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={PAD_L} x2={W - PAD_R} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={PAD_L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#64748b">
              {v}%
            </text>
          </g>
        ))}
        <path d={line(data.map((d) => d.you))} fill="none" stroke="#7f77dd" strokeWidth="2.5" />
        {competitorNames.map((name, ci) => (
          <path
            key={name}
            d={line(data.map((d) => d.competitors[ci]?.rate ?? 0))}
            fill="none"
            stroke={COMPETITOR_COLORS[ci % COMPETITOR_COLORS.length]}
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />
        ))}
        {data.map((d, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(d.you)} r="3.5" fill="#7f77dd" />
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">
              {d.date}
            </text>
          </g>
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600">
        <span>
          <span className="mr-1 inline-block h-2 w-4 rounded-full bg-brand-500 align-middle" />
          {businessName} (you)
        </span>
        {competitorNames.map((name, ci) => (
          <span key={name}>
            <span
              className="mr-1 inline-block h-2 w-4 rounded-full align-middle"
              style={{ background: COMPETITOR_COLORS[ci % COMPETITOR_COLORS.length] }}
            />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
