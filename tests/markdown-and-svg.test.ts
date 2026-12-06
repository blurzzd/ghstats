import { describe, expect, it } from 'vitest';
import type { GitHubStatsSnapshot } from '@/types/github';
import { createDefaultMarkdownConfig } from '@/types/markdown';
import { generateProfileMarkdown } from '@/services/markdown/generator';
import {
  renderActivityCardSvg,
  renderHeatmapCardSvg,
  renderLanguagesCardSvg,
  renderOverviewCardSvg,
  renderStreakCardSvg,
} from '@/services/markdown/svg-cards';

export function createFixtureSnapshot(): GitHubStatsSnapshot {
  return {
    profile: {
      username: 'octodev',
      displayName: 'Octo <Dev> & Co',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
      bio: 'Building edge-native tools',
      location: 'Berlin',
      company: null,
      websiteUrl: 'https://octodev.example',
      twitterUsername: null,
      profileUrl: 'https://github.com/octodev',
      followers: 42,
      following: 12,
      createdAt: '2022-03-14T00:00:00Z',
      publicRepoCount: 15,
    },
    contributions: {
      selectedYear: 2026,
      availableYears: [2026, 2025, 2024],
      totalCommitsAllTime: 940,
      totalContributionsAllTime: 1120,
      commitsLast7Days: 14,
      commitsLast30Days: 63,
      commitsThisYear: 310,
      contributionsThisYear: 380,
      restrictedContributionsCount: null,
      pullRequestContributionsThisYear: 28,
      pullRequestReviewContributionsThisYear: 19,
      issueContributionsThisYear: 15,
      repositoryContributionsThisYear: 8,
      calendar: {
        totalContributions: 380,
        weeks: [
          {
            firstDay: '2026-01-04',
            days: [
              { date: '2026-01-04', count: 3, weekday: 0, level: 'SECOND_QUARTILE' },
              { date: '2026-01-05', count: 7, weekday: 1, level: 'FOURTH_QUARTILE' },
            ],
          },
        ],
      },
      streaks: {
        current: { count: 5, startDate: '2026-12-02', endDate: '2026-12-06' },
        longest: { count: 21, startDate: '2026-03-01', endDate: '2026-03-21' },
        activeDaysCount: 120,
        totalDaysTracked: 340,
      },
      mostActiveDays: [
        {
          weekday: 0,
          label: 'Sunday',
          shortLabel: 'Sun',
          totalContributions: 20,
          averageContributions: 0.4,
          percentage: 5.3,
        },
        {
          weekday: 1,
          label: 'Monday',
          shortLabel: 'Mon',
          totalContributions: 80,
          averageContributions: 1.6,
          percentage: 21.1,
        },
        {
          weekday: 2,
          label: 'Tuesday',
          shortLabel: 'Tue',
          totalContributions: 95,
          averageContributions: 1.9,
          percentage: 25.0,
        },
        {
          weekday: 3,
          label: 'Wednesday',
          shortLabel: 'Wed',
          totalContributions: 75,
          averageContributions: 1.5,
          percentage: 19.7,
        },
        {
          weekday: 4,
          label: 'Thursday',
          shortLabel: 'Thu',
          totalContributions: 60,
          averageContributions: 1.2,
          percentage: 15.8,
        },
        {
          weekday: 5,
          label: 'Friday',
          shortLabel: 'Fri',
          totalContributions: 35,
          averageContributions: 0.7,
          percentage: 9.2,
        },
        {
          weekday: 6,
          label: 'Saturday',
          shortLabel: 'Sat',
          totalContributions: 15,
          averageContributions: 0.3,
          percentage: 3.9,
        },
      ],
      busiestDay: { date: '2026-03-10', count: 18 },
      monthlyActivity: Array.from({ length: 12 }, (_, idx) => ({
        month: idx + 1,
        label: `Month ${idx + 1}`,
        shortLabel: [
          'Jan',
          'Feb',
          'Mar',
          'Apr',
          'May',
          'Jun',
          'Jul',
          'Aug',
          'Sep',
          'Oct',
          'Nov',
          'Dec',
        ][idx],
        contributions: (idx + 1) * 5,
        commits: (idx + 1) * 4,
        pullRequests: 2,
        issues: 1,
      })),
      yearlyActivity: [
        {
          year: 2024,
          contributions: 300,
          commits: 260,
          pullRequests: 15,
          issues: 8,
          reviews: 10,
          repositoriesCreated: 4,
        },
        {
          year: 2025,
          contributions: 440,
          commits: 370,
          pullRequests: 22,
          issues: 11,
          reviews: 14,
          repositoriesCreated: 5,
        },
        {
          year: 2026,
          contributions: 380,
          commits: 310,
          pullRequests: 28,
          issues: 15,
          reviews: 19,
          repositoriesCreated: 8,
        },
      ],
    },
    repositories: {
      totalRepositories: 15,
      originalRepositories: 13,
      forkedRepositories: 2,
      archivedRepositories: 0,
      totalStars: 128,
      totalForks: 19,
      mostActiveRepositories: [],
      mostStarredRepositories: [
        {
          name: 'ghstats',
          nameWithOwner: 'octodev/ghstats',
          url: 'https://github.com/octodev/ghstats',
          description: 'Personal GitHub analytics | Markdown studio',
          homepageUrl: null,
          stars: 80,
          forks: 10,
          openIssues: 1,
          isFork: false,
          isArchived: false,
          isPrivate: false,
          primaryLanguage: { name: 'TypeScript', color: '#3178c6' },
          languages: [{ name: 'TypeScript', color: '#3178c6', bytes: 42000 }],
          topics: ['astro', 'cloudflare'],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-12-06T00:00:00Z',
          pushedAt: '2026-12-06T00:00:00Z',
          commitCountInPeriod: 95,
        },
      ],
      recentlyUpdatedRepositories: [],
      creationTrends: [{ year: 2026, count: 8 }],
    },
    languages: {
      totalLanguages: 3,
      totalBytes: 100000,
      languages: [
        { name: 'TypeScript', color: '#3178c6', bytes: 65000, percentage: 65, repoCount: 8 },
        { name: 'Astro', color: '#ff5a03', bytes: 20000, percentage: 20, repoCount: 3 },
        { name: 'Python', color: '#3572a5', bytes: 15000, percentage: 15, repoCount: 2 },
      ],
      primaryLanguages: [{ name: 'TypeScript', color: '#3178c6', repoCount: 8 }],
    },
    pullRequests: {
      totalOpened: 50,
      merged: 44,
      open: 2,
      closedUnmerged: 4,
      mergeRate: 91.7,
    },
    issues: {
      totalOpened: 30,
      closed: 24,
      open: 6,
      closeRate: 80,
    },
    recentActivity: [],
    meta: {
      fetchedAt: '2026-12-06T08:00:00Z',
      cacheSource: 'live',
      visibility: 'public',
      includesPrivateData: false,
      rateLimit: { limit: 5000, remaining: 4990, resetAt: '2026-12-06T09:00:00Z', cost: 2 },
      timeWindows: {
        selectedYearRange: '2026-01-01 to 2026-12-06 (UTC)',
        last7DaysRange: '2026-11-29 to 2026-12-06 (UTC)',
        last30DaysRange: '2026-11-06 to 2026-12-06 (UTC)',
        allTimeRange: '2022-01-01 to 2026-12-06 (UTC)',
      },
      limitations: ['Sample limitation'],
      hasProfileRepo: true,
      profileRepoUrl: 'https://github.com/octodev/octodev',
    },
  };
}

describe('generateProfileMarkdown', () => {
  it('embeds self-hosted SVG chart URLs when a public HTTPS base URL is provided', () => {
    const stats = createFixtureSnapshot();
    const config = createDefaultMarkdownConfig(2026, 'https://ghstats.example.workers.dev');
    const result = generateProfileMarkdown(stats, config);

    expect(result.usesHostedSvgs).toBe(true);
    expect(result.warnings).toHaveLength(0);
    expect(result.sections).toHaveLength(11);
    expect(result.fullMarkdown).toContain('<!-- GHSTATS:START -->');
    expect(result.fullMarkdown).toContain('<!-- GHSTATS:END -->');
    expect(result.fullMarkdown).toContain(
      'https://ghstats.example.workers.dev/api/svg/overview.svg?theme=dark&year=2026',
    );
    // Escapes pipes in repository descriptions so Markdown tables remain valid
    expect(result.fullMarkdown).toContain('Personal GitHub analytics \\| Markdown studio');
  });

  it('warns and falls back to native Markdown when siteBaseUrl is localhost', () => {
    const stats = createFixtureSnapshot();
    const config = createDefaultMarkdownConfig(2026, 'http://localhost:4321');
    const result = generateProfileMarkdown(stats, config);

    expect(result.usesHostedSvgs).toBe(false);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.fullMarkdown).not.toContain('localhost');
    expect(result.fullMarkdown).toContain('```text');
  });

  it('respects custom section order, toggles, and compact layout', () => {
    const stats = createFixtureSnapshot();
    const config = createDefaultMarkdownConfig(2026, 'https://ghstats.example.workers.dev');
    config.layout = 'compact';
    config.includeMarkers = false;
    config.sectionOrder = ['topRepositories', 'programmingLanguages'];
    config.sections = {
      ...config.sections,
      profileOverview: false,
      generalStatistics: false,
      contributionGraph: false,
      commitStatistics: false,
      contributionStreak: false,
      pullRequestStatistics: false,
      issueStatistics: false,
      activityCharts: false,
      accountInformation: false,
      topRepositories: true,
      programmingLanguages: true,
    };

    const result = generateProfileMarkdown(stats, config);
    expect(result.sections.map((s) => s.id)).toEqual(['topRepositories', 'programmingLanguages']);
    expect(result.fullMarkdown).not.toContain('<!-- GHSTATS:START -->');
  });
});

describe('SVG card renderers', () => {
  it('renders valid XML-escaped SVGs for all 5 card types in dark and light themes', () => {
    const stats = createFixtureSnapshot();
    for (const theme of ['dark', 'light'] as const) {
      const overview = renderOverviewCardSvg(stats, { theme });
      const heatmap = renderHeatmapCardSvg(stats, { theme });
      const languages = renderLanguagesCardSvg(stats, { theme });
      const streak = renderStreakCardSvg(stats, { theme });
      const activity = renderActivityCardSvg(stats, { theme });

      for (const svg of [overview, heatmap, languages, streak, activity]) {
        expect(svg.startsWith('<svg ')).toBe(true);
        expect(svg.endsWith('</svg>')).toBe(true);
        expect(svg).not.toContain('<script');
      }

      // Ensures display name `<Dev> & Co` is safely XML-escaped
      expect(overview).toContain('Octo &lt;Dev&gt; &amp; Co');
      expect(languages).toContain('TypeScript');
      expect(streak).toContain('21d');
    }
  });
});
