import React from 'react';
import type { WeekdayActivity, YearlyActivity } from '@/types/github';

interface YearlyProps {
  years: YearlyActivity[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
}

export const YearlyActivityChart: React.FC<YearlyProps> = ({
  years,
  selectedYear,
  onSelectYear,
}) => {
  const maxContrib = Math.max(1, ...years.map((y) => y.contributions));

  return (
    <div className="space-y-3">
      {years.map((item) => {
        const pct = Math.max(3, Math.round((item.contributions / maxContrib) * 100));
        const active = item.year === selectedYear;
        return (
          <button
            key={item.year}
            type="button"
            onClick={() => onSelectYear(item.year)}
            className="group flex w-full flex-col gap-1.5 rounded-lg p-2 text-left transition-colors"
            style={{
              backgroundColor: active ? 'var(--bg-surface-elevated)' : 'transparent',
              border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                  {item.year}
                </span>
                {active && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                    Selected
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {item.contributions.toLocaleString()}
                </strong>{' '}
                contrib · {item.commits.toLocaleString()} commits · {item.pullRequests} PRs
              </div>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
};

interface WeekdayProps {
  days: WeekdayActivity[];
}

export const WeekdayActivityChart: React.FC<WeekdayProps> = ({ days }) => {
  const maxTotal = Math.max(1, ...days.map((d) => d.totalContributions));
  const peakDay = [...days].sort((a, b) => b.totalContributions - a.totalContributions)[0];

  return (
    <div className="space-y-2.5">
      {days.map((d) => {
        const pct = Math.max(2, Math.round((d.totalContributions / maxTotal) * 100));
        const isPeak = peakDay && d.weekday === peakDay.weekday && d.totalContributions > 0;
        return (
          <div
            key={d.weekday}
            className="grid grid-cols-[44px_1fr_76px] items-center gap-3 text-xs"
          >
            <span
              className="font-mono font-medium"
              style={{ color: isPeak ? 'var(--accent-emerald)' : 'var(--text-secondary)' }}
            >
              {d.shortLabel}
            </span>
            <div
              className="h-2.5 overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  background: isPeak
                    ? 'linear-gradient(90deg, #10b981, #38bdf8)'
                    : 'rgba(56, 189, 248, 0.55)',
                }}
              />
            </div>
            <span
              className="text-right font-mono text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {d.totalContributions.toLocaleString()} ({d.percentage}%)
            </span>
          </div>
        );
      })}
    </div>
  );
};
