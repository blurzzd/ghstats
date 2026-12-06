import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar,
  Code2,
  ExternalLink,
  Flame,
  FolderGit2,
  GitCommitHorizontal,
  GitFork,
  GitPullRequest,
  Info,
  MapPin,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import type { GitHubStatsSnapshot, RepositorySummary } from '@/types/github';
import { ContributionHeatmap } from '@/charts/ContributionHeatmap';
import { MonthlyActivityChart } from '@/charts/MonthlyActivityChart';
import { WeekdayActivityChart, YearlyActivityChart } from '@/charts/YearlyActivityChart';
import { LanguageDistributionChart } from '@/charts/LanguageDistributionChart';

interface Props {
  stats: GitHubStatsSnapshot;
  onSelectYear: (year: number) => void;
  onOpenMarkdownStudio: () => void;
}

type RepoTab = 'starred' | 'active' | 'updated';

export const DashboardOverview: React.FC<Props> = ({
  stats,
  onSelectYear,
  onOpenMarkdownStudio,
}) => {
  const [repoTab, setRepoTab] = useState<RepoTab>('starred');
  const { profile, contributions, repositories, languages, pullRequests, issues, recentActivity } =
    stats;

  const displayedRepos: RepositorySummary[] =
    repoTab === 'starred'
      ? repositories.mostStarredRepositories
      : repoTab === 'active'
        ? repositories.mostActiveRepositories
        : repositories.recentlyUpdatedRepositories;

  const kpiCards = [
    {
      label: `Commits (${contributions.selectedYear})`,
      value: contributions.commitsThisYear.toLocaleString(),
      sub: `${contributions.commitsLast7Days} (7d) · ${contributions.commitsLast30Days} (30d) · ${contributions.totalCommitsAllTime.toLocaleString()} all-time`,
      icon: GitCommitHorizontal,
      accent: '#38bdf8',
    },
    {
      label: `Contributions (${contributions.selectedYear})`,
      value: contributions.contributionsThisYear.toLocaleString(),
      sub:
        contributions.restrictedContributionsCount !== null
          ? `Includes ${contributions.restrictedContributionsCount} private · ${contributions.totalContributionsAllTime.toLocaleString()} all-time`
          : `${contributions.streaks.activeDaysCount} active days · ${contributions.totalContributionsAllTime.toLocaleString()} all-time`,
      icon: Activity,
      accent: '#10b981',
    },
    {
      label: 'Repositories',
      value: repositories.totalRepositories.toLocaleString(),
      sub: `${repositories.originalRepositories} original · ${repositories.forkedRepositories} forked`,
      icon: FolderGit2,
      accent: '#a78bfa',
    },
    {
      label: 'Total Stars',
      value: repositories.totalStars.toLocaleString(),
      sub: `${repositories.totalForks.toLocaleString()} total forks received`,
      icon: Star,
      accent: '#f59e0b',
    },
    {
      label: 'Pull Requests',
      value: pullRequests.totalOpened.toLocaleString(),
      sub:
        pullRequests.mergeRate !== null
          ? `${pullRequests.merged} merged (${pullRequests.mergeRate}%) · ${pullRequests.open} open`
          : `${pullRequests.merged} merged · ${pullRequests.open} open`,
      icon: GitPullRequest,
      accent: '#ec4899',
    },
    {
      label: 'Issues',
      value: issues.totalOpened.toLocaleString(),
      sub:
        issues.closeRate !== null
          ? `${issues.closed} closed (${issues.closeRate}%) · ${issues.open} open`
          : `${issues.closed} closed · ${issues.open} open`,
      icon: AlertCircle,
      accent: '#22d3ee',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Profile Hero Banner */}
      <section className="surface-card relative overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <img
              src={profile.avatarUrl}
              alt={profile.username}
              className="h-16 w-16 rounded-2xl border-2 border-emerald-500/40 object-cover shadow-lg sm:h-20 sm:w-20"
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                  {profile.displayName || profile.username}
                </h1>
                <a
                  href={profile.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  @{profile.username}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {profile.bio && (
                <p className="max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {profile.bio}
                </p>
              )}

              <div
                className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  <strong style={{ color: 'var(--text-primary)' }}>{profile.followers}</strong>{' '}
                  followers ·{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>{profile.following}</strong>{' '}
                  following
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {profile.createdAt.slice(0, 10)}
                </span>
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {profile.location}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenMarkdownStudio}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/20 transition-transform hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, #10b981, #0284c7)' }}
            >
              <Sparkles className="h-4 w-4" />
              Open Markdown Studio
            </button>
          </div>
        </div>
      </section>

      {/* Executive KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="surface-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {card.label}
                  </p>
                  <p className="mt-2 font-mono text-3xl font-extrabold tracking-tight">
                    {card.value}
                  </p>
                </div>
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: `${card.accent}1a`,
                    color: card.accent,
                  }}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {card.sub}
              </p>
            </div>
          );
        })}
      </section>

      {/* Contribution Heatmap + Streak Cards */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_320px]">
        <div className="surface-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Activity className="h-4 w-4 text-emerald-400" />
              Contribution Calendar
            </h2>
            <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              {stats.meta.timeWindows.selectedYearRange}
            </span>
          </div>
          <ContributionHeatmap
            weeks={contributions.calendar.weeks}
            year={contributions.selectedYear}
            totalContributions={contributions.contributionsThisYear}
          />
        </div>

        <div className="surface-card flex flex-col justify-between gap-4 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Flame className="h-4 w-4 text-amber-400" />
            Contribution Streaks
          </h2>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
            <div
              className="rounded-xl p-4"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-default)',
              }}
            >
              <p
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                Current Streak
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold text-emerald-400">
                {contributions.streaks.current.count}{' '}
                <span className="text-sm font-medium">days</span>
              </p>
              <p className="mt-1 font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {contributions.streaks.current.count > 0
                  ? `${contributions.streaks.current.startDate} → ${contributions.streaks.current.endDate}`
                  : 'No active streak today'}
              </p>
            </div>

            <div
              className="rounded-xl p-4"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-default)',
              }}
            >
              <p
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                Longest Streak ({contributions.selectedYear})
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold text-sky-400">
                {contributions.streaks.longest.count}{' '}
                <span className="text-sm font-medium">days</span>
              </p>
              <p className="mt-1 font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {contributions.streaks.longest.count > 0
                  ? `${contributions.streaks.longest.startDate} → ${contributions.streaks.longest.endDate}`
                  : 'No streak recorded'}
              </p>
            </div>
          </div>

          <div
            className="rounded-lg px-3 py-2 text-xs"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            {contributions.busiestDay ? (
              <>
                Busiest day:{' '}
                <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                  {contributions.busiestDay.date}
                </strong>{' '}
                ({contributions.busiestDay.count} contributions)
              </>
            ) : (
              'No contribution peak recorded for this year.'
            )}
          </div>
        </div>
      </section>

      {/* Monthly + Yearly + Weekday Analytics */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="surface-card p-5">
          <h2 className="mb-4 text-base font-bold">
            Monthly Commits & Contributions ({contributions.selectedYear})
          </h2>
          <MonthlyActivityChart
            months={contributions.monthlyActivity}
            year={contributions.selectedYear}
          />
        </div>

        <div className="surface-card grid grid-cols-1 gap-6 p-5 sm:grid-cols-2">
          <div>
            <h2 className="mb-3 text-base font-bold">Yearly Activity</h2>
            <p className="mb-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              Click any year to inspect that calendar
            </p>
            <YearlyActivityChart
              years={contributions.yearlyActivity}
              selectedYear={contributions.selectedYear}
              onSelectYear={onSelectYear}
            />
          </div>

          <div>
            <h2 className="mb-3 text-base font-bold">Most Active Days</h2>
            <p className="mb-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              Weekday rhythm in {contributions.selectedYear}
            </p>
            <WeekdayActivityChart days={contributions.mostActiveDays} />
          </div>
        </div>
      </section>

      {/* Languages + Recent Activity */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="surface-card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
            <Code2 className="h-4 w-4 text-sky-400" />
            Programming Languages
          </h2>
          <LanguageDistributionChart languages={languages} />
        </div>

        <div className="surface-card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
            <BookOpen className="h-4 w-4 text-violet-400" />
            Recent Activity
          </h2>
          {recentActivity.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              No recent events returned within GitHub&apos;s 90-day Events API window.
            </p>
          ) : (
            <ul className="space-y-3">
              {recentActivity.slice(0, 8).map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-lg p-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-default)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {ev.actionLabel}
                    </span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {ev.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <a
                    href={ev.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 block truncate font-mono text-[11px] text-sky-400 hover:underline"
                  >
                    {ev.repoName}
                  </a>
                  {ev.detail && (
                    <p
                      className="mt-1 truncate text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {ev.detail}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Repositories Showcase */}
      <section className="surface-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <FolderGit2 className="h-4 w-4 text-emerald-400" />
            Repositories
          </h2>

          <div
            className="inline-flex rounded-lg p-1"
            style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
          >
            {(
              [
                { id: 'starred', label: 'Most Starred' },
                { id: 'active', label: 'Most Active' },
                { id: 'updated', label: 'Recently Updated' },
              ] as Array<{ id: RepoTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRepoTab(t.id)}
                className="rounded-md px-3 py-1 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: repoTab === t.id ? 'var(--bg-surface)' : 'transparent',
                  color: repoTab === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {displayedRepos.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No repositories found in this visibility scope.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {displayedRepos.slice(0, 9).map((repo) => (
              <a
                key={repo.nameWithOwner}
                href={repo.url}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col justify-between rounded-xl p-4 transition-all hover:-translate-y-0.5"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-default)',
                }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate text-sm font-bold group-hover:text-emerald-400">
                      {repo.name}
                    </h3>
                    <div className="flex shrink-0 items-center gap-1">
                      {repo.isPrivate && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                          Private
                        </span>
                      )}
                      {repo.isFork && (
                        <span className="rounded bg-slate-500/20 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                          Fork
                        </span>
                      )}
                    </div>
                  </div>
                  <p
                    className="mt-1.5 line-clamp-2 min-h-[2.25rem] text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {repo.description || 'No repository description provided.'}
                  </p>
                </div>

                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]"
                  style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
                >
                  <div className="flex items-center gap-3">
                    {repo.primaryLanguage && (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: repo.primaryLanguage.color }}
                        />
                        {repo.primaryLanguage.name}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Star className="h-3 w-3 text-amber-400" />
                      {repo.stars}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <GitFork className="h-3 w-3" />
                      {repo.forks}
                    </span>
                  </div>

                  {repo.commitCountInPeriod !== null && repo.commitCountInPeriod > 0 ? (
                    <span className="font-mono text-emerald-400">
                      {repo.commitCountInPeriod} commits ({contributions.selectedYear})
                    </span>
                  ) : (
                    <span className="font-mono">
                      {(repo.pushedAt ?? repo.updatedAt).slice(0, 10)}
                    </span>
                  )}
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* API Accuracy & Transparency Disclosures */}
      <section className="surface-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Info className="h-4 w-4 text-sky-400" />
            Data Accuracy, Time Windows & GitHub API Limitations
          </h2>
          {stats.meta.rateLimit && (
            <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              GraphQL Quota: {stats.meta.rateLimit.remaining.toLocaleString()} /{' '}
              {stats.meta.rateLimit.limit.toLocaleString()} remaining
            </span>
          )}
        </div>
        <ul
          className="grid grid-cols-1 gap-2 text-xs md:grid-cols-2"
          style={{ color: 'var(--text-secondary)' }}
        >
          {stats.meta.limitations.map((note, i) => (
            <li
              key={i}
              className="rounded-lg px-3 py-2"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-default)',
              }}
            >
              {note}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
