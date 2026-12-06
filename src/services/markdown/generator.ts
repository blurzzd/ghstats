import type { GitHubStatsSnapshot } from '@/types/github';
import type {
  BadgeStyle,
  GeneratedMarkdownResult,
  GeneratedMarkdownSection,
  MarkdownConfig,
  MarkdownSectionId,
} from '@/types/markdown';
import { GHSTATS_END_MARKER, GHSTATS_START_MARKER } from '@/services/github/profile-readme';

function encodeShieldSegment(value: string): string {
  return encodeURIComponent(value.replace(/-/g, '--').replace(/_/g, '__'));
}

function buildBadgeUrl(
  label: string,
  message: string,
  color: string,
  style: BadgeStyle,
  logo?: string,
  labelColor?: string,
): string {
  const params = new URLSearchParams({ style });
  if (logo) {
    params.set('logo', logo);
    params.set('logoColor', 'white');
  }
  if (labelColor) {
    params.set('labelColor', labelColor);
  }
  return `https://img.shields.io/badge/${encodeShieldSegment(label)}-${encodeShieldSegment(message)}-${color}?${params.toString()}`;
}

function isPublicHttpsUrl(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
  } catch {
    return false;
  }
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function formatDateYmd(iso: string | null): string {
  if (!iso) return 'N/A';
  return iso.slice(0, 10);
}

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function renderProgressBar(percentage: number, width = 18): string {
  const clamped = Math.max(0, Math.min(100, percentage));
  const filled = Math.round((clamped / 100) * width);
  return `${'█'.repeat(filled)}${'░'.repeat(Math.max(0, width - filled))}`;
}

function buildSvgUrl(
  baseUrl: string,
  card: 'overview' | 'heatmap' | 'languages' | 'streak' | 'activity',
  config: MarkdownConfig,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    theme: config.theme,
    year: String(config.selectedYear),
  });
  if (config.layout === 'compact') {
    params.set('compact', 'true');
  }
  return `${cleanBase}/api/svg/${card}.svg?${params.toString()}`;
}

export function generateProfileMarkdown(
  stats: GitHubStatsSnapshot,
  config: MarkdownConfig,
): GeneratedMarkdownResult {
  const warnings: string[] = [];
  const cleanBase = config.siteBaseUrl.trim().replace(/\/+$/, '');
  const hasPublicBase = isPublicHttpsUrl(cleanBase);
  const usesHostedSvgs = config.includeSvgCharts && hasPublicBase;

  if (config.includeSvgCharts && !hasPublicBase) {
    warnings.push(
      'Custom SVG card URLs require a public HTTPS deployment URL (such as your Cloudflare Workers URL). Falling back to pure GitHub-native Markdown tables, Unicode charts, and Shields.io badges so this Markdown works immediately on GitHub.',
    );
  }

  const badgeLabelColor = config.theme === 'dark' ? '161b22' : 'f1f5f9';
  const accentColor = config.theme === 'dark' ? '10b981' : '059669';
  const secondaryColor = config.theme === 'dark' ? '0284c7' : '0369a1';
  const neutralColor = config.theme === 'dark' ? '334155' : '475569';

  const sections: GeneratedMarkdownSection[] = [];
  const enabledOrder = config.sectionOrder.filter((id) => config.sections[id]);

  for (const sectionId of enabledOrder) {
    const rendered = renderSection(sectionId, stats, config, {
      usesHostedSvgs,
      cleanBase,
      badgeLabelColor,
      accentColor,
      secondaryColor,
      neutralColor,
    });
    if (rendered) {
      sections.push(rendered);
    }
  }

  const body = sections.map((s) => s.markdown).join('\n\n---\n\n');
  const footer = `_Generated with [GHStats](${hasPublicBase ? cleanBase : stats.profile.profileUrl}) · Snapshot UTC: \`${stats.meta.fetchedAt.slice(0, 16).replace('T', ' ')}Z\`_`;

  const innerContent = body.length > 0 ? `${body}\n\n${footer}` : footer;
  const fullMarkdown = config.includeMarkers
    ? `${GHSTATS_START_MARKER}\n${innerContent}\n${GHSTATS_END_MARKER}\n`
    : `${innerContent}\n`;

  return {
    fullMarkdown,
    sections,
    usesHostedSvgs,
    warnings,
  };
}

interface RenderContext {
  usesHostedSvgs: boolean;
  cleanBase: string;
  badgeLabelColor: string;
  accentColor: string;
  secondaryColor: string;
  neutralColor: string;
}

function renderSection(
  id: MarkdownSectionId,
  stats: GitHubStatsSnapshot,
  config: MarkdownConfig,
  ctx: RenderContext,
): GeneratedMarkdownSection | null {
  const { profile, contributions, repositories, languages, pullRequests, issues } = stats;
  const isCompact = config.layout === 'compact';

  switch (id) {
    case 'profileOverview': {
      const displayName = profile.displayName || profile.username;
      const badges = [
        `[![GitHub Profile](${buildBadgeUrl('GitHub', `@${profile.username}`, accentColorOrFallback(ctx.accentColor), config.badgeStyle, 'github', ctx.badgeLabelColor)})](${profile.profileUrl})`,
        `[![Followers](${buildBadgeUrl('Followers', formatNumber(profile.followers), ctx.secondaryColor, config.badgeStyle, undefined, ctx.badgeLabelColor)})](${profile.profileUrl}?tab=followers)`,
        `[![Public Repos](${buildBadgeUrl('Public Repos', formatNumber(profile.publicRepoCount), ctx.neutralColor, config.badgeStyle, undefined, ctx.badgeLabelColor)})](${profile.profileUrl}?tab=repositories)`,
        `[![Stars Earned](${buildBadgeUrl('Stars', formatNumber(repositories.totalStars), 'd97706', config.badgeStyle, undefined, ctx.badgeLabelColor)})](${profile.profileUrl}?tab=repositories)`,
      ];

      const lines = [`## 👋 ${displayName} (\`@${profile.username}\`)`];
      if (profile.bio) {
        lines.push('', `> ${profile.bio}`);
      }
      lines.push('', badges.join(' '));
      if (!isCompact) {
        const metaBits: string[] = [];
        if (profile.location) metaBits.push(`📍 **${profile.location}**`);
        if (profile.company) metaBits.push(`🏢 **${profile.company}**`);
        if (profile.websiteUrl) metaBits.push(`🔗 [${profile.websiteUrl}](${profile.websiteUrl})`);
        if (metaBits.length > 0) {
          lines.push('', metaBits.join(' · '));
        }
      }

      return { id, title: 'Profile Overview', markdown: lines.join('\n') };
    }

    case 'generalStatistics': {
      const lines = [`### 📊 GitHub Statistics (${contributions.selectedYear})`];
      if (ctx.usesHostedSvgs) {
        lines.push(
          '',
          `![${profile.username} GitHub Overview](${buildSvgUrl(ctx.cleanBase, 'overview', config)})`,
        );
      }

      if (!ctx.usesHostedSvgs || !isCompact) {
        lines.push(
          '',
          '| Metric | Value | Scope |',
          '| :--- | ---: | :--- |',
          `| **Contributions (${contributions.selectedYear})** | **${formatNumber(contributions.contributionsThisYear)}** | Commits, PRs, reviews, issues & repos |`,
          `| **Commits (${contributions.selectedYear})** | **${formatNumber(contributions.commitsThisYear)}** | \`${stats.meta.timeWindows.selectedYearRange}\` |`,
          `| **All-Time Commits** | **${formatNumber(contributions.totalCommitsAllTime)}** | \`${stats.meta.timeWindows.allTimeRange}\` |`,
          `| **Repositories** | **${formatNumber(repositories.totalRepositories)}** | ${repositories.originalRepositories} original · ${repositories.forkedRepositories} forked |`,
          `| **Stars / Forks** | **${formatNumber(repositories.totalStars)} / ${formatNumber(repositories.totalForks)}** | Across owned public repositories |`,
          `| **Pull Requests Merged** | **${formatNumber(pullRequests.merged)}** | ${pullRequests.mergeRate !== null ? `${pullRequests.mergeRate}% merge rate` : `${pullRequests.totalOpened} total opened`} |`,
          `| **Issues Opened / Closed** | **${formatNumber(issues.totalOpened)} / ${formatNumber(issues.closed)}** | ${issues.open} currently open |`,
        );
      }

      return { id, title: 'General Statistics', markdown: lines.join('\n') };
    }

    case 'contributionGraph': {
      const lines = [`### 🟩 Contribution Graph (${contributions.selectedYear})`];
      if (ctx.usesHostedSvgs) {
        lines.push(
          '',
          `![${profile.username} Contribution Heatmap](${buildSvgUrl(ctx.cleanBase, 'heatmap', config)})`,
        );
      } else {
        const activeMonths = contributions.monthlyActivity.filter((m) => m.contributions > 0);
        const maxMonthly = Math.max(
          1,
          ...contributions.monthlyActivity.map((m) => m.contributions),
        );
        lines.push(
          '',
          `**${formatNumber(contributions.contributionsThisYear)}** total contributions across **${contributions.streaks.activeDaysCount}** active days in **${contributions.selectedYear}**.`,
          '',
          '```text',
          ...contributions.monthlyActivity.map(
            (m) =>
              `${m.shortLabel}  ${renderProgressBar((m.contributions / maxMonthly) * 100, 24)}  ${String(m.contributions).padStart(4, ' ')} contributions`,
          ),
          '```',
        );
        if (activeMonths.length === 0) {
          lines.push('', '_No public contributions recorded in this calendar year yet._');
        }
      }
      return { id, title: 'Contribution Graph', markdown: lines.join('\n') };
    }

    case 'commitStatistics': {
      const lines = [
        `### ⚡ Commit Velocity`,
        '',
        [
          `![Last 7 Days](${buildBadgeUrl('Commits (7d)', formatNumber(contributions.commitsLast7Days), ctx.accentColor, config.badgeStyle, 'git', ctx.badgeLabelColor)})`,
          `![Last 30 Days](${buildBadgeUrl('Commits (30d)', formatNumber(contributions.commitsLast30Days), ctx.secondaryColor, config.badgeStyle, 'git', ctx.badgeLabelColor)})`,
          `![Selected Year](${buildBadgeUrl(`Commits (${contributions.selectedYear})`, formatNumber(contributions.commitsThisYear), '7c3aed', config.badgeStyle, 'git', ctx.badgeLabelColor)})`,
          `![All Time](${buildBadgeUrl('All-Time Commits', formatNumber(contributions.totalCommitsAllTime), ctx.neutralColor, config.badgeStyle, 'git', ctx.badgeLabelColor)})`,
        ].join(' '),
      ];

      if (!isCompact) {
        lines.push(
          '',
          '| Time Window | Commits | Exact Period |',
          '| :--- | ---: | :--- |',
          `| Last 7 days | **${formatNumber(contributions.commitsLast7Days)}** | \`${stats.meta.timeWindows.last7DaysRange}\` |`,
          `| Last 30 days | **${formatNumber(contributions.commitsLast30Days)}** | \`${stats.meta.timeWindows.last30DaysRange}\` |`,
          `| ${contributions.selectedYear} | **${formatNumber(contributions.commitsThisYear)}** | \`${stats.meta.timeWindows.selectedYearRange}\` |`,
          `| All-time (sum of annual collections) | **${formatNumber(contributions.totalCommitsAllTime)}** | \`${stats.meta.timeWindows.allTimeRange}\` |`,
        );
      }

      return { id, title: 'Commit Statistics', markdown: lines.join('\n') };
    }

    case 'contributionStreak': {
      const { current, longest, activeDaysCount, totalDaysTracked } = contributions.streaks;
      const lines = [`### 🔥 Contribution Streak (${contributions.selectedYear})`];

      if (ctx.usesHostedSvgs) {
        lines.push(
          '',
          `![${profile.username} Contribution Streak](${buildSvgUrl(ctx.cleanBase, 'streak', config)})`,
        );
      }

      if (!ctx.usesHostedSvgs || !isCompact) {
        const busiest = contributions.busiestDay
          ? `\`${contributions.busiestDay.date}\` (**${contributions.busiestDay.count}** contributions)`
          : 'N/A';
        lines.push(
          '',
          '| Streak Metric | Count | Date Range |',
          '| :--- | ---: | :--- |',
          `| **Current Streak** | **${current.count} ${current.count === 1 ? 'day' : 'days'}** | ${current.count > 0 ? `\`${current.startDate}\` → \`${current.endDate}\`` : 'No active streak'} |`,
          `| **Longest Streak** | **${longest.count} ${longest.count === 1 ? 'day' : 'days'}** | ${longest.count > 0 ? `\`${longest.startDate}\` → \`${longest.endDate}\`` : 'No streak recorded'} |`,
          `| **Active Days** | **${activeDaysCount} / ${totalDaysTracked}** | Busiest day: ${busiest} |`,
        );
      }

      return { id, title: 'Contribution Streak', markdown: lines.join('\n') };
    }

    case 'programmingLanguages': {
      const lines = [`### 💻 Programming Languages`];
      if (languages.languages.length === 0) {
        lines.push('', '_No language breakdown data available for owned public repositories._');
        return { id, title: 'Programming Languages', markdown: lines.join('\n') };
      }

      if (ctx.usesHostedSvgs) {
        lines.push(
          '',
          `![${profile.username} Languages](${buildSvgUrl(ctx.cleanBase, 'languages', config)})`,
        );
      }

      const displayCount = isCompact ? 5 : 8;
      const top = languages.languages.slice(0, displayCount);

      if (!ctx.usesHostedSvgs || !isCompact) {
        lines.push(
          '',
          '| Language | Share | Distribution | Repositories |',
          '| :--- | ---: | :--- | ---: |',
          ...top.map(
            (lang) =>
              `| **${escapeTableCell(lang.name)}** | \`${lang.percentage.toFixed(1)}%\` | \`${renderProgressBar(lang.percentage, 16)}\` | ${lang.repoCount} |`,
          ),
          '',
          `_Total detected: **${languages.totalLanguages}** languages (byte-weighted via GitHub Linguist across original repositories, not lines of code)._`,
        );
      }

      return { id, title: 'Programming Languages', markdown: lines.join('\n') };
    }

    case 'topRepositories': {
      const limit = Math.max(1, Math.min(12, config.repoCount));
      const repos = repositories.mostStarredRepositories.slice(0, limit);
      const lines = [`### 🚀 Top Repositories`];

      if (repos.length === 0) {
        lines.push('', '_No public repositories available._');
        return { id, title: 'Top Repositories', markdown: lines.join('\n') };
      }

      if (isCompact) {
        lines.push(
          '',
          '| Repository | Language | Stars | Forks |',
          '| :--- | :--- | ---: | ---: |',
          ...repos.map(
            (r) =>
              `| [**${escapeTableCell(r.name)}**](${r.url}) | ${r.primaryLanguage ? escapeTableCell(r.primaryLanguage.name) : '—'} | ⭐ ${formatNumber(r.stars)} | 🍴 ${formatNumber(r.forks)} |`,
          ),
        );
      } else {
        lines.push(
          '',
          '| Repository | Description | Language | Stars | Forks | Updated |',
          '| :--- | :--- | :--- | ---: | ---: | :--- |',
          ...repos.map((r) => {
            const desc = r.description ? escapeTableCell(r.description).slice(0, 90) : '—';
            const lang = r.primaryLanguage ? escapeTableCell(r.primaryLanguage.name) : '—';
            const updated = formatDateYmd(r.pushedAt ?? r.updatedAt);
            return `| [**${escapeTableCell(r.name)}**](${r.url}) | ${desc} | \`${lang}\` | ⭐ ${formatNumber(r.stars)} | 🍴 ${formatNumber(r.forks)} | \`${updated}\` |`;
          }),
        );
      }

      return { id, title: 'Top Repositories', markdown: lines.join('\n') };
    }

    case 'pullRequestStatistics': {
      const mergeRateText = pullRequests.mergeRate !== null ? `${pullRequests.mergeRate}%` : 'N/A';
      const lines = [
        `### 🔀 Pull Request Activity`,
        '',
        [
          `![PRs Opened](${buildBadgeUrl('Opened', formatNumber(pullRequests.totalOpened), ctx.secondaryColor, config.badgeStyle, 'github', ctx.badgeLabelColor)})`,
          `![PRs Merged](${buildBadgeUrl('Merged', formatNumber(pullRequests.merged), '8b5cf6', config.badgeStyle, 'git', ctx.badgeLabelColor)})`,
          `![PRs Open](${buildBadgeUrl('Open', formatNumber(pullRequests.open), ctx.accentColor, config.badgeStyle, undefined, ctx.badgeLabelColor)})`,
          `![Merge Rate](${buildBadgeUrl('Merge Rate', mergeRateText, '0ea5e9', config.badgeStyle, undefined, ctx.badgeLabelColor)})`,
        ].join(' '),
      ];

      if (!isCompact) {
        lines.push(
          '',
          '| Metric | Count |',
          '| :--- | ---: |',
          `| Total PRs Opened | **${formatNumber(pullRequests.totalOpened)}** |`,
          `| Merged PRs | **${formatNumber(pullRequests.merged)}** |`,
          `| Currently Open PRs | **${formatNumber(pullRequests.open)}** |`,
          `| Closed (Unmerged) | **${formatNumber(pullRequests.closedUnmerged)}** |`,
          `| Merge Rate (of resolved PRs) | **${mergeRateText}** |`,
        );
      }

      return { id, title: 'Pull Request Statistics', markdown: lines.join('\n') };
    }

    case 'issueStatistics': {
      const closeRateText = issues.closeRate !== null ? `${issues.closeRate}%` : 'N/A';
      const lines = [
        `### 🎯 Issue Activity`,
        '',
        [
          `![Issues Opened](${buildBadgeUrl('Issues Opened', formatNumber(issues.totalOpened), ctx.secondaryColor, config.badgeStyle, undefined, ctx.badgeLabelColor)})`,
          `![Issues Closed](${buildBadgeUrl('Closed', formatNumber(issues.closed), ctx.accentColor, config.badgeStyle, undefined, ctx.badgeLabelColor)})`,
          `![Issues Open](${buildBadgeUrl('Open', formatNumber(issues.open), 'f59e0b', config.badgeStyle, undefined, ctx.badgeLabelColor)})`,
          `![Close Rate](${buildBadgeUrl('Resolution Rate', closeRateText, ctx.neutralColor, config.badgeStyle, undefined, ctx.badgeLabelColor)})`,
        ].join(' '),
      ];

      if (!isCompact) {
        lines.push(
          '',
          '| Metric | Count |',
          '| :--- | ---: |',
          `| Total Issues Opened | **${formatNumber(issues.totalOpened)}** |`,
          `| Closed Issues | **${formatNumber(issues.closed)}** |`,
          `| Currently Open Issues | **${formatNumber(issues.open)}** |`,
          `| Resolution Rate | **${closeRateText}** |`,
        );
      }

      return { id, title: 'Issue Statistics', markdown: lines.join('\n') };
    }

    case 'activityCharts': {
      const lines = [`### 📈 Activity Trends & Rhythm (${contributions.selectedYear})`];
      if (ctx.usesHostedSvgs) {
        lines.push(
          '',
          `![${profile.username} Monthly Activity](${buildSvgUrl(ctx.cleanBase, 'activity', config)})`,
        );
      }

      const sortedDays = [...contributions.mostActiveDays].sort(
        (a, b) => b.totalContributions - a.totalContributions,
      );
      const topDay = sortedDays[0];

      if (!isCompact) {
        lines.push(
          '',
          topDay && topDay.totalContributions > 0
            ? `Most active weekday in ${contributions.selectedYear}: **${topDay.label}** (${formatNumber(topDay.totalContributions)} contributions · ${topDay.percentage}% of annual total).`
            : `Weekday contribution rhythm for ${contributions.selectedYear}:`,
          '',
          '| Year | Contributions | Commits | PRs | Issues | Repos Created |',
          '| :---: | ---: | ---: | ---: | ---: | ---: |',
          ...contributions.yearlyActivity
            .slice()
            .reverse()
            .slice(0, 6)
            .map(
              (y) =>
                `| **${y.year}** | ${formatNumber(y.contributions)} | ${formatNumber(y.commits)} | ${formatNumber(y.pullRequests)} | ${formatNumber(y.issues)} | ${formatNumber(y.repositoriesCreated)} |`,
            ),
        );
      } else if (topDay && topDay.totalContributions > 0) {
        lines.push(
          '',
          `Peak weekday: **${topDay.label}** (${formatNumber(topDay.totalContributions)} contributions, ${topDay.percentage}%).`,
        );
      }

      return { id, title: 'Activity Charts', markdown: lines.join('\n') };
    }

    case 'accountInformation': {
      const joinedDate = formatDateYmd(profile.createdAt);
      const yearsOnGitHub = Math.max(
        0,
        new Date().getUTCFullYear() - Number(profile.createdAt.slice(0, 4)),
      );
      const lines = [
        `### 🪪 Account Information`,
        '',
        '| Field | Details |',
        '| :--- | :--- |',
        `| **GitHub Handle** | [@${profile.username}](${profile.profileUrl}) |`,
        `| **Member Since** | \`${joinedDate}\` (${yearsOnGitHub}+ ${yearsOnGitHub === 1 ? 'year' : 'years'}) |`,
        `| **Public Repositories** | ${formatNumber(profile.publicRepoCount)} |`,
        `| **Followers / Following** | ${formatNumber(profile.followers)} / ${formatNumber(profile.following)} |`,
      ];

      if (profile.location) {
        lines.push(`| **Location** | ${escapeTableCell(profile.location)} |`);
      }
      if (!isCompact) {
        lines.push(`| **Visibility Scope** | Public GitHub profile & repositories |`);
      }

      return { id, title: 'Account Information', markdown: lines.join('\n') };
    }
  }
}

function accentColorOrFallback(hex: string): string {
  return hex || '10b981';
}
