import React, { useState } from 'react';
import type { ContributionDay, ContributionLevel, ContributionWeek } from '@/types/github';

interface Props {
  weeks: ContributionWeek[];
  year: number;
  totalContributions: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const LEVEL_VARS: Record<ContributionLevel, string> = {
  NONE: 'var(--heat-0)',
  FIRST_QUARTILE: 'var(--heat-1)',
  SECOND_QUARTILE: 'var(--heat-2)',
  THIRD_QUARTILE: 'var(--heat-3)',
  FOURTH_QUARTILE: 'var(--heat-4)',
};

export const ContributionHeatmap: React.FC<Props> = ({ weeks, year, totalContributions }) => {
  const [hovered, setHovered] = useState<ContributionDay | null>(null);

  const cellSize = 11;
  const gap = 3;
  const step = cellSize + gap;
  const leftOffset = 30;
  const topOffset = 20;
  const width = Math.max(680, leftOffset + weeks.length * step + 8);
  const height = topOffset + 7 * step + 6;

  let lastMonth = -1;
  const monthLabels: Array<{ x: number; label: string }> = [];
  weeks.forEach((week, idx) => {
    const first = week.days[0]?.date ?? week.firstDay;
    const month = Number(first.slice(5, 7)) - 1;
    if (month !== lastMonth && month >= 0 && month < 12) {
      lastMonth = month;
      monthLabels.push({ x: leftOffset + idx * step, label: MONTHS[month] });
    }
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
            {totalContributions.toLocaleString()}
          </span>{' '}
          contributions in {year}
        </div>
        <div className="min-h-5 text-xs font-mono" style={{ color: 'var(--accent-emerald)' }}>
          {hovered ? (
            <span>
              {hovered.date} — {hovered.count} contribution{hovered.count === 1 ? '' : 's'}
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>Hover any day to inspect</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[660px]"
          role="img"
          aria-label={`Contribution heatmap for ${year}`}
        >
          {monthLabels.map((m, i) => (
            <text key={`${m.label}-${i}`} x={m.x} y={12} fontSize="10" fill="var(--text-muted)">
              {m.label}
            </text>
          ))}

          {[
            { row: 1, text: 'Mon' },
            { row: 3, text: 'Wed' },
            { row: 5, text: 'Fri' },
          ].map((d) => (
            <text
              key={d.text}
              x={0}
              y={topOffset + d.row * step + 9}
              fontSize="9.5"
              fill="var(--text-muted)"
            >
              {d.text}
            </text>
          ))}

          {weeks.map((week, weekIdx) =>
            week.days.map((day) => {
              const x = leftOffset + weekIdx * step;
              const y = topOffset + day.weekday * step;
              const isSelected = hovered?.date === day.date;
              return (
                <rect
                  key={day.date}
                  x={x}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  rx={2.5}
                  fill={LEVEL_VARS[day.level]}
                  stroke={isSelected ? 'var(--text-primary)' : 'transparent'}
                  strokeWidth={isSelected ? 1.2 : 0}
                  className="cursor-pointer transition-opacity hover:opacity-90"
                  onMouseEnter={() => setHovered(day)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <title>{`${day.date}: ${day.count} contributions`}</title>
                </rect>
              );
            }),
          )}
        </svg>
      </div>

      <div
        className="flex items-center justify-end gap-1.5 text-[11px]"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>Less</span>
        {(
          [
            'NONE',
            'FIRST_QUARTILE',
            'SECOND_QUARTILE',
            'THIRD_QUARTILE',
            'FOURTH_QUARTILE',
          ] as ContributionLevel[]
        ).map((lvl) => (
          <span
            key={lvl}
            className="inline-block h-2.5 w-2.5 rounded-[2px]"
            style={{ backgroundColor: LEVEL_VARS[lvl] }}
          />
        ))}
        <span>More</span>
      </div>
    </div>
  );
};
