import type { ChartPoint } from '../types/database';

interface LiveActivityChartProps {
  data: ChartPoint[];
}

export function LiveActivityChart({ data }: LiveActivityChartProps) {
  const width = 640;
  const height = 220;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    4,
    ...data.flatMap((d) => [d.scanned, d.messages, d.handedOver])
  );
  const yMax = Math.ceil(maxVal / 2) * 2;
  const ticks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];

  const xPos = (idx: number) =>
    data.length <= 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;
  const yPos = (val: number) => padT + innerH - (val / yMax) * innerH;

  const makePath = (values: number[]) =>
    values.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(v).toFixed(1)}`).join(' ');

  const series = [
    { key: 'scanned' as const, label: 'Scanned', color: '#5E7C99' },
    { key: 'messages' as const, label: 'Messages', color: '#C6A66B' },
    { key: 'handedOver' as const, label: 'Handed Over', color: '#78926F' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-xl font-semibold text-[#111820]">Live Activity</h3>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#111820]/70">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[340px] h-auto">
          {ticks.map((t) => {
            const y = yPos(t);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#111820"
                  strokeOpacity="0.08"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#111820"
                  fillOpacity="0.5"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => (
            <text
              key={d.label}
              x={xPos(i)}
              y={height - 10}
              textAnchor="middle"
              fontSize="10"
              fill="#111820"
              fillOpacity="0.55"
            >
              {d.label}
            </text>
          ))}

          {series.map((s) => {
            const vals = data.map((d) => d[s.key]);
            return (
              <g key={s.key}>
                <path
                  d={makePath(vals)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {vals.map((v, i) => (
                  <circle
                    key={i}
                    cx={xPos(i)}
                    cy={yPos(v)}
                    r="3.8"
                    fill="#FFFFFF"
                    stroke={s.color}
                    strokeWidth="2"
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
