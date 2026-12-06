import { describe, expect, it } from 'vitest';
import type { ContributionDay, RepositorySummary } from '@/types/github';
import {
  aggregateLanguageStats,
  aggregateRepositoryStats,
  buildMonthlyActivity,
  computeIssueStats,
  computePullRequestStats,
  computeStreaks,
  computeWeekdayActivity,
} from '@/services/statistics/aggregator';

function makeDay(date: string, count: number, weekday = 1): ContributionDay {
  return {
    date,
    count,
    weekday,
    level: count === 0 ? 'NONE' : count > 5 ? 'FOURTH_QUARTILE' : 'FIRST_QUARTILE',
  };
}

function makeRepo(overrides: Partial<RepositorySummary> = {}): RepositorySummary {
  return {
    name: 'sample',
    nameWithOwner: 'dev/sample',
    url: 'https://github.com/dev/sample',
    description: 'Sample repo',
    homepageUrl: null,
    stars: 10,
    forks: 2,
    openIssues: 1,
    isFork: false,
    isArchived: false,
    isPrivate: false,
    primaryLanguage: { name: 'TypeScript', color: '#3178c6' },
    languages: [
      { name: 'TypeScript', color: '#3178c6', bytes: 8000 },
      { name: 'CSS', color: '#563d7c', bytes: 2000 },
    ],
    topics: ['typescript'],
    createdAt: '2025-02-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
    pushedAt: '2026-05-01T00:00:00Z',
    commitCountInPeriod: null,
    ...overrides,
  };
}

describe('computeStreaks', () => {
  it('computes current streak, longest streak, and busiest day accurately', () => {
    const days: ContributionDay[] = [
      makeDay('2026-05-01', 2),
      makeDay('2026-05-02', 4),
      makeDay('2026-05-03', 9),
      makeDay('2026-05-04', 1),
      makeDay('2026-05-05', 0),
      makeDay('2026-05-06', 3),
      makeDay('2026-05-07', 5),
      makeDay('2026-05-08', 0), // today (no commits yet)
      makeDay('2026-05-09', 10), // future date — must be ignored
    ];

    const result = computeStreaks(days, '2026-05-08');
    expect(result.longest).toEqual({
      count: 4,
      startDate: '2026-05-01',
      endDate: '2026-05-04',
    });
    // Preserves active streak ending yesterday when today is 0
    expect(result.current).toEqual({
      count: 2,
      startDate: '2026-05-06',
      endDate: '2026-05-07',
    });
    expect(result.busiestDay).toEqual({ date: '2026-05-03', count: 9 });
    expect(result.activeDaysCount).toBe(6);
    expect(result.totalDaysTracked).toBe(8);
  });

  it('returns zero streaks when there are no contributions', () => {
    const result = computeStreaks([makeDay('2026-05-01', 0)], '2026-05-01');
    expect(result.current.count).toBe(0);
    expect(result.longest.count).toBe(0);
    expect(result.busiestDay).toBeNull();
  });
});

describe('computeWeekdayActivity & buildMonthlyActivity', () => {
  it('computes weekday totals and percentages', () => {
    const days = [
      makeDay('2026-05-03', 4, 0), // Sun
      makeDay('2026-05-04', 6, 1), // Mon
    ];
    const weekdays = computeWeekdayActivity(days, '2026-05-04');
    expect(weekdays).toHaveLength(7);
    expect(weekdays[0].percentage).toBe(40);
    expect(weekdays[1].percentage).toBe(60);
  });

  it('fills all 12 months even when partial data is supplied', () => {
    const months = buildMonthlyActivity([
      { month: 1, contributions: 25, commits: 20, pullRequests: 3, issues: 2 },
      { month: 6, contributions: 10, commits: 8, pullRequests: 1, issues: 1 },
    ]);
    expect(months).toHaveLength(12);
    expect(months[0].shortLabel).toBe('Jan');
    expect(months[0].commits).toBe(20);
    expect(months[2].contributions).toBe(0);
    expect(months[5].contributions).toBe(10);
  });
});

describe('aggregateLanguageStats & aggregateRepositoryStats', () => {
  it('excludes forked repositories from language byte totals when original repos exist', () => {
    const repos = [
      makeRepo({
        name: 'original',
        nameWithOwner: 'dev/original',
        isFork: false,
        languages: [
          { name: 'TypeScript', color: '#3178c6', bytes: 7500 },
          { name: 'Rust', color: '#dea584', bytes: 2500 },
        ],
      }),
      makeRepo({
        name: 'forked-giant',
        nameWithOwner: 'dev/forked-giant',
        isFork: true,
        languages: [{ name: 'C++', color: '#f34b7d', bytes: 999999 }],
      }),
    ];

    const langs = aggregateLanguageStats(repos);
    expect(langs.totalLanguages).toBe(2);
    expect(langs.languages[0].name).toBe('TypeScript');
    expect(langs.languages[0].percentage).toBe(75);
    expect(langs.languages[1].name).toBe('Rust');
    expect(langs.languages[1].percentage).toBe(25);
  });

  it('ranks most active repositories by commit count in period and computes creation trends', () => {
    const repos = [
      makeRepo({
        name: 'alpha',
        nameWithOwner: 'dev/alpha',
        stars: 40,
        forks: 5,
        createdAt: '2025-01-10T00:00:00Z',
      }),
      makeRepo({
        name: 'beta',
        nameWithOwner: 'dev/beta',
        stars: 5,
        forks: 1,
        createdAt: '2026-02-10T00:00:00Z',
      }),
    ];
    const commitsMap = new Map<string, number>([
      ['dev/beta', 42],
      ['dev/alpha', 7],
    ]);

    const stats = aggregateRepositoryStats(repos, commitsMap);
    expect(stats.totalStars).toBe(45);
    expect(stats.totalForks).toBe(6);
    expect(stats.mostStarredRepositories[0].name).toBe('alpha');
    expect(stats.mostActiveRepositories[0].name).toBe('beta');
    expect(stats.mostActiveRepositories[0].commitCountInPeriod).toBe(42);
    expect(stats.creationTrends).toEqual([
      { year: 2025, count: 1 },
      { year: 2026, count: 1 },
    ]);
  });
});

describe('computePullRequestStats & computeIssueStats', () => {
  it('returns null mergeRate when no PRs have been resolved (never invents 0%)', () => {
    const pr = computePullRequestStats({ totalOpened: 2, merged: 0, open: 2, closedUnmerged: 0 });
    expect(pr.mergeRate).toBeNull();

    const resolved = computePullRequestStats({
      totalOpened: 10,
      merged: 8,
      open: 0,
      closedUnmerged: 2,
    });
    expect(resolved.mergeRate).toBe(80);
  });

  it('returns null closeRate when no issues exist', () => {
    expect(computeIssueStats({ totalOpened: 0, closed: 0, open: 0 }).closeRate).toBeNull();
    expect(computeIssueStats({ totalOpened: 4, closed: 3, open: 1 }).closeRate).toBe(75);
  });
});
