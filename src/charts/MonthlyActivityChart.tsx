import React, { useState } from 'react';
import type { MonthlyActivity } from '@/types/github';

interface Props {
  months: MonthlyActivity[];
  year: number;
}

export const MonthlyActivityChart: React.FC<Props> = ({ months, year }) => {
  const [hoveredMonth, setHoveredMonth] = useState<MonthlyActivity | null>(null);
  const maxVal = Math.max(1, ...months.map((m) => Math.max(m.contributions, m.commits)));

  const width = 640;
  const height = 210;
  const padLeft = 38;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 28;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const groupW = chartW / Math.max(1, months.length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
            Contributions
          </span>
          <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
            Commits
          </span>
        </div>
        <div className="font-mono" style={{ color: 'var(--text-muted)' }}>
          {hoveredMonth ? (
            <span style={{ color: 'var(--text-primary)' }}>
              {hoveredMonth.label} {year}: {hoveredMonth.contributions} contrib ·{' '}
              {hoveredMonth.commits} commits
            </span>
          ) : (
            <span>Hover bars for monthly detail</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[460px]"
          role="img"
          aria-label={`Monthly contributions and commits chart for ${year}`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + chartH - ratio * chartH;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + chartW}
                  y2={y}
                  stroke="var(--border-default)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--text-muted)"
                >
                  {Math.round(maxVal * ratio)}
                </text>
              </g>
            );
          })}

          {months.map((m, idx) => {
            const centerX = padLeft + idx * groupW + groupW / 2;
            const barW = Math.min(14, groupW * 0.34);
            const contribH = (m.contributions / maxVal) * chartH;
            const commitH = (m.commits / maxVal) * chartH;
            const isHovered = hoveredMonth?.month === m.month;

            return (
              <g
                key={m.month}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredMonth(m)}
                onMouseLeave={() => setHoveredMonth(null)}
              >
                <rect
                  x={padLeft + idx * groupW}
                  y={padTop}
                  width={groupW}
                  height={chartH}
                  fill={isHovered ? 'var(--bg-subtle)' : 'transparent'}
                  opacity={0.45}
                  rx={4}
                />
                <rect
                  x={centerX - barW - 1.5}
                  y={padTop + chartH - contribH}
                  width={barW}
                  height={Math.max(2, contribH)}
                  rx={3}
                  fill="#34d399"
                  opacity={isHovered ? 1 : 0.85}
                />
                <rect
                  x={centerX + 1.5}
                  y={padTop + chartH - commitH}
                  width={barW}
                  height={Math.max(2, commitH)}
                  rx={3}
                  fill="#38bdf8"
                  opacity={isHovered ? 1 : 0.85}
                />
                <text
                  x={centerX}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontWeight={isHovered ? 600 : 400}
                >
                  {m.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
