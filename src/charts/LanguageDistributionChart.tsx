import React from 'react';
import type { LanguageStats } from '@/types/github';

interface Props {
  languages: LanguageStats;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes} B`;
}

export const LanguageDistributionChart: React.FC<Props> = ({ languages }) => {
  const top = languages.languages.slice(0, 10);

  if (top.length === 0) {
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        No language byte statistics are available for the currently visible repositories.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="font-mono text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {languages.totalLanguages}
          </span>
          <span className="ml-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
            languages detected ({formatBytes(languages.totalBytes)} total Linguist bytes)
          </span>
        </div>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Byte-weighted across original repos (excludes forks)
        </span>
      </div>

      {/* Stacked multi-segment distribution bar */}
      <div
        className="flex h-3.5 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
        role="img"
        aria-label="Language percentage stacked bar"
      >
        {top.map((lang) => (
          <div
            key={lang.name}
            title={`${lang.name}: ${lang.percentage.toFixed(1)}% (${formatBytes(lang.bytes)})`}
            style={{
              width: `${Math.max(lang.percentage, 0.8)}%`,
              backgroundColor: lang.color,
            }}
            className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
          />
        ))}
      </div>

      {/* Detailed language grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {top.map((lang) => (
          <div
            key={lang.name}
            className="flex items-center justify-between rounded-lg px-3 py-2"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: lang.color }}
              />
              <div className="min-w-0">
                <div
                  className="truncate text-sm font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {lang.name}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {lang.repoCount} {lang.repoCount === 1 ? 'repo' : 'repos'} ·{' '}
                  {formatBytes(lang.bytes)}
                </div>
              </div>
            </div>
            <span className="font-mono text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              {lang.percentage.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
