import type {
  ContributionDay,
  ContributionWeek,
  LanguageStats,
  MonthlyActivity,
  PullRequestStats,
  IssueStats,
  RepositoryStats,
  RepositorySummary,
  StreakInfo,
  WeekdayActivity,
} from '@/types/github';

const WEEKDAY_META: ReadonlyArray<{ label: string; shortLabel: string }> = [
  { label: 'Sunday', shortLabel: 'Sun' },
  { label: 'Monday', shortLabel: 'Mon' },
  { label: 'Tuesday', shortLabel: 'Tue' },
  { label: 'Wednesday', shortLabel: 'Wed' },
  { label: 'Thursday', shortLabel: 'Thu' },
  { label: 'Friday', shortLabel: 'Fri' },
  { label: 'Saturday', shortLabel: 'Sat' },
];

const MONTH_META: ReadonlyArray<{ label: string; shortLabel: string }> = [
  { label: 'January', shortLabel: 'Jan' },
  { label: 'February', shortLabel: 'Feb' },
  { label: 'March', shortLabel: 'Mar' },
  { label: 'April', shortLabel: 'Apr' },
  { label: 'May', shortLabel: 'May' },
  { label: 'June', shortLabel: 'Jun' },
  { label: 'July', shortLabel: 'Jul' },
  { label: 'August', shortLabel: 'Aug' },
  { label: 'September', shortLabel: 'Sep' },
  { label: 'October', shortLabel: 'Oct' },
  { label: 'November', shortLabel: 'Nov' },
  { label: 'December', shortLabel: 'Dec' },
];

export function flattenContributionDays(weeks: ContributionWeek[]): ContributionDay[] {
  const map = new Map<string, ContributionDay>();
  for (const week of weeks) {
    for (const day of week.days) {
      map.set(day.date, day);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export interface StreakComputationResult {
  current: StreakInfo;
  longest: StreakInfo;
  activeDaysCount: number;
  totalDaysTracked: number;
  busiestDay: { date: string; count: number } | null;
}

/**
 * Computes longest and current streaks from a sorted array of daily contribution entries.
 * Only counts dates up to `referenceDateIso` (UTC YYYY-MM-DD) so future calendar cells
 * in the current year never break streak math.
 *
 * Standard GitHub convention for current streak: if today has 0 contributions so far,
 * an ongoing streak ending yesterday is preserved as the active streak until the day ends.
 */
export function computeStreaks(
  days: ContributionDay[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10),
): StreakComputationResult {
  const validDays = days
    .filter((d) => d.date <= referenceDateIso)
    .sort((a, b) => a.date.localeCompare(b.date));

  let longest: StreakInfo = { count: 0, startDate: null, endDate: null };
  let runCount = 0;
  let runStart: string | null = null;
  let activeDaysCount = 0;
  let busiestDay: { date: string; count: number } | null = null;

  for (const day of validDays) {
    if (day.count > 0) {
      activeDaysCount += 1;
      if (!busiestDay || day.count > busiestDay.count) {
        busiestDay = { date: day.date, count: day.count };
      }
      if (runCount === 0) {
        runStart = day.date;
      }
      runCount += 1;
      if (runCount > longest.count) {
        longest = {
          count: runCount,
          startDate: runStart,
          endDate: day.date,
        };
      }
    } else {
      runCount = 0;
      runStart = null;
    }
  }

  let current: StreakInfo = { count: 0, startDate: null, endDate: null };
  if (validDays.length > 0) {
    let idx = validDays.length - 1;
    // If the final tracked day is today and currently 0, allow streak ending yesterday
    if (validDays[idx].date === referenceDateIso && validDays[idx].count === 0 && idx > 0) {
      idx -= 1;
    }

    if (validDays[idx].count > 0) {
      const endDate = validDays[idx].date;
      let startDate = endDate;
      let count = 0;
      while (idx >= 0 && validDays[idx].count > 0) {
        startDate = validDays[idx].date;
        count += 1;
        idx -= 1;
      }
      current = { count, startDate, endDate };
    }
  }

  return {
    current,
    longest,
    activeDaysCount,
    totalDaysTracked: validDays.length,
    busiestDay,
  };
}

export function computeWeekdayActivity(
  days: ContributionDay[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10),
): WeekdayActivity[] {
  const validDays = days.filter((d) => d.date <= referenceDateIso);
  const totals = new Array<number>(7).fill(0);
  const occurrences = new Array<number>(7).fill(0);

  for (const day of validDays) {
    const idx = Math.max(0, Math.min(6, day.weekday));
    totals[idx] += day.count;
    occurrences[idx] += 1;
  }

  const grandTotal = totals.reduce((acc, n) => acc + n, 0);

  return totals.map((total, idx) => ({
    weekday: idx,
    label: WEEKDAY_META[idx].label,
    shortLabel: WEEKDAY_META[idx].shortLabel,
    totalContributions: total,
    averageContributions: occurrences[idx] > 0 ? Number((total / occurrences[idx]).toFixed(2)) : 0,
    percentage: grandTotal > 0 ? Number(((total / grandTotal) * 100).toFixed(1)) : 0,
  }));
}

export function buildMonthlyActivity(
  monthsData: Array<{
    month: number;
    contributions: number;
    commits: number;
    pullRequests: number;
    issues: number;
  }>,
): MonthlyActivity[] {
  const byMonth = new Map(monthsData.map((m) => [m.month, m]));
  return MONTH_META.map((meta, index) => {
    const monthNum = index + 1;
    const found = byMonth.get(monthNum);
    return {
      month: monthNum,
      label: meta.label,
      shortLabel: meta.shortLabel,
      contributions: found?.contributions ?? 0,
      commits: found?.commits ?? 0,
      pullRequests: found?.pullRequests ?? 0,
      issues: found?.issues ?? 0,
    };
  });
}

export function aggregateLanguageStats(repositories: RepositorySummary[]): LanguageStats {
  // Exclude forks when computing authored language share to avoid skewing stats with upstream repos
  const authoredRepos = repositories.filter((repo) => !repo.isFork);
  const sourceRepos = authoredRepos.length > 0 ? authoredRepos : repositories;

  const byteMap = new Map<string, { color: string; bytes: number; repoCount: number }>();
  const primaryMap = new Map<string, { color: string; repoCount: number }>();

  for (const repo of sourceRepos) {
    if (repo.primaryLanguage) {
      const existingPrimary = primaryMap.get(repo.primaryLanguage.name);
      if (existingPrimary) {
        existingPrimary.repoCount += 1;
      } else {
        primaryMap.set(repo.primaryLanguage.name, {
          color: repo.primaryLanguage.color,
          repoCount: 1,
        });
      }
    }

    for (const edge of repo.languages) {
      if (edge.bytes <= 0) continue;
      const existing = byteMap.get(edge.name);
      if (existing) {
        existing.bytes += edge.bytes;
        existing.repoCount += 1;
      } else {
        byteMap.set(edge.name, {
          color: edge.color,
          bytes: edge.bytes,
          repoCount: 1,
        });
      }
    }
  }

  const totalBytes = Array.from(byteMap.values()).reduce((sum, entry) => sum + entry.bytes, 0);

  const languages = Array.from(byteMap.entries())
    .map(([name, info]) => ({
      name,
      color: info.color,
      bytes: info.bytes,
      percentage: totalBytes > 0 ? Number(((info.bytes / totalBytes) * 100).toFixed(2)) : 0,
      repoCount: info.repoCount,
    }))
    .sort((a, b) => b.bytes - a.bytes);

  const primaryLanguages = Array.from(primaryMap.entries())
    .map(([name, info]) => ({
      name,
      color: info.color,
      repoCount: info.repoCount,
    }))
    .sort((a, b) => b.repoCount - a.repoCount);

  return {
    totalLanguages: languages.length,
    totalBytes,
    languages,
    primaryLanguages,
  };
}

export function aggregateRepositoryStats(
  repositories: RepositorySummary[],
  commitCountsByRepo: Map<string, number>,
): RepositoryStats {
  const enriched = repositories.map((repo) => ({
    ...repo,
    commitCountInPeriod: commitCountsByRepo.get(repo.nameWithOwner.toLowerCase()) ?? null,
  }));

  const totalStars = enriched.reduce((sum, r) => sum + r.stars, 0);
  const totalForks = enriched.reduce((sum, r) => sum + r.forks, 0);
  const originalRepositories = enriched.filter((r) => !r.isFork).length;
  const forkedRepositories = enriched.filter((r) => r.isFork).length;
  const archivedRepositories = enriched.filter((r) => r.isArchived).length;

  const mostStarredRepositories = [...enriched]
    .sort(
      (a, b) => b.stars - a.stars || b.forks - a.forks || b.updatedAt.localeCompare(a.updatedAt),
    )
    .slice(0, 12);

  const mostActiveRepositories = [...enriched]
    .filter((r) => !r.isArchived)
    .sort((a, b) => {
      const commitDiff = (b.commitCountInPeriod ?? -1) - (a.commitCountInPeriod ?? -1);
      if (commitDiff !== 0) return commitDiff;
      const aPush = a.pushedAt ?? a.updatedAt;
      const bPush = b.pushedAt ?? b.updatedAt;
      return bPush.localeCompare(aPush);
    })
    .slice(0, 12);

  const recentlyUpdatedRepositories = [...enriched]
    .sort((a, b) => (b.pushedAt ?? b.updatedAt).localeCompare(a.pushedAt ?? a.updatedAt))
    .slice(0, 12);

  const yearCountMap = new Map<number, number>();
  for (const repo of enriched) {
    const year = Number(repo.createdAt.slice(0, 4));
    if (!Number.isNaN(year)) {
      yearCountMap.set(year, (yearCountMap.get(year) ?? 0) + 1);
    }
  }
  const creationTrends = Array.from(yearCountMap.entries())
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year - b.year);

  return {
    totalRepositories: enriched.length,
    originalRepositories,
    forkedRepositories,
    archivedRepositories,
    totalStars,
    totalForks,
    mostActiveRepositories,
    mostStarredRepositories,
    recentlyUpdatedRepositories,
    creationTrends,
  };
}

export function computePullRequestStats(counts: {
  totalOpened: number;
  merged: number;
  open: number;
  closedUnmerged: number;
}): PullRequestStats {
  const resolved = counts.merged + counts.closedUnmerged;
  return {
    ...counts,
    mergeRate: resolved > 0 ? Number(((counts.merged / resolved) * 100).toFixed(1)) : null,
  };
}

export function computeIssueStats(counts: {
  totalOpened: number;
  closed: number;
  open: number;
}): IssueStats {
  return {
    ...counts,
    closeRate:
      counts.totalOpened > 0
        ? Number(((counts.closed / counts.totalOpened) * 100).toFixed(1))
        : null,
  };
}
