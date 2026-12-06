import type { ContributionLevel, GitHubStatsSnapshot } from '@/types/github';
import type { MarkdownTheme } from '@/types/markdown';

export interface SvgCardOptions {
  theme: MarkdownTheme;
  compact?: boolean;
  limit?: number;
}

interface Palette {
  bgStart: string;
  bgEnd: string;
  surface: string;
  border: string;
  title: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  secondaryAccent: string;
  gridLine: string;
  heat: Record<ContributionLevel, string>;
}

const PALETTES: Record<MarkdownTheme, Palette> = {
  dark: {
    bgStart: '#0d1117',
    bgEnd: '#111827',
    surface: '#161b22',
    border: '#263042',
    title: '#f0f6fc',
    text: '#c9d1d9',
    muted: '#8b949e',
    accent: '#34d399',
    accentSoft: '#064e3b',
    secondaryAccent: '#38bdf8',
    gridLine: '#21262d',
    heat: {
      NONE: '#161b22',
      FIRST_QUARTILE: '#0e4429',
      SECOND_QUARTILE: '#006d32',
      THIRD_QUARTILE: '#26a641',
      FOURTH_QUARTILE: '#39d353',
    },
  },
  light: {
    bgStart: '#ffffff',
    bgEnd: '#f8fafc',
    surface: '#f1f5f9',
    border: '#d0d7de',
    title: '#1f2328',
    text: '#24292f',
    muted: '#57606a',
    accent: '#059669',
    accentSoft: '#d1fae5',
    secondaryAccent: '#0284c7',
    gridLine: '#e2e8f0',
    heat: {
      NONE: '#ebedf0',
      FIRST_QUARTILE: '#9be9a8',
      SECOND_QUARTILE: '#40c463',
      THIRD_QUARTILE: '#30a14e',
      FOURTH_QUARTILE: '#216e39',
    },
  },
};

const FONT_STACK = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO_STACK = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString('en-US');
}

function formatDateShort(iso: string | null): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const months = [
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
  ];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  return `${months[m] ?? parts[1]} ${d}, ${parts[0]}`;
}

function svgFrame(
  width: number,
  height: number,
  title: string,
  palette: Palette,
  body: string,
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgStart}" />
      <stop offset="100%" stop-color="${palette.bgEnd}" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${palette.accent}" />
      <stop offset="100%" stop-color="${palette.secondaryAccent}" />
    </linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="url(#bgGrad)" stroke="${palette.border}" />
  <rect x="0.5" y="0.5" width="${width - 1}" height="3" rx="1.5" fill="url(#accentGrad)" />
  ${body}
</svg>`;
}

export function renderOverviewCardSvg(stats: GitHubStatsSnapshot, options: SvgCardOptions): string {
  const palette = PALETTES[options.theme];
  const compact = Boolean(options.compact);
  const width = 760;
  const height = compact ? 186 : 220;

  const displayName = stats.profile.displayName || stats.profile.username;
  const year = stats.contributions.selectedYear;

  const cards = [
    {
      label: `Contributions (${year})`,
      value: formatCompactNumber(stats.contributions.contributionsThisYear),
      sub: `${formatCompactNumber(stats.contributions.totalContributionsAllTime)} all-time`,
      accent: palette.accent,
    },
    {
      label: `Commits (${year})`,
      value: formatCompactNumber(stats.contributions.commitsThisYear),
      sub: `${formatCompactNumber(stats.contributions.commitsLast30Days)} last 30d`,
      accent: palette.secondaryAccent,
    },
    {
      label: 'Total Stars',
      value: formatCompactNumber(stats.repositories.totalStars),
      sub: `${formatCompactNumber(stats.repositories.totalForks)} forks`,
      accent: '#f59e0b',
    },
    {
      label: 'Repositories',
      value: formatCompactNumber(stats.repositories.totalRepositories),
      sub: `${stats.repositories.originalRepositories} original`,
      accent: '#a78bfa',
    },
    {
      label: 'Pull Requests',
      value: formatCompactNumber(stats.pullRequests.merged),
      sub:
        stats.pullRequests.mergeRate !== null
          ? `${stats.pullRequests.mergeRate}% merge rate`
          : `${stats.pullRequests.totalOpened} opened`,
      accent: '#ec4899',
    },
    {
      label: 'Issues',
      value: formatCompactNumber(stats.issues.totalOpened),
      sub: `${stats.issues.closed} closed · ${stats.issues.open} open`,
      accent: '#22d3ee',
    },
  ];

  const colCount = 3;
  const padX = 24;
  const gap = 12;
  const tileWidth = (width - padX * 2 - gap * (colCount - 1)) / colCount;
  const tileHeight = compact ? 54 : 68;
  const startY = compact ? 56 : 62;

  const tilesMarkup = cards
    .map((card, i) => {
      const col = i % colCount;
      const row = Math.floor(i / colCount);
      const x = padX + col * (tileWidth + gap);
      const y = startY + row * (tileHeight + 10);
      return `<g transform="translate(${x}, ${y})">
        <rect width="${tileWidth}" height="${tileHeight}" rx="10" fill="${palette.surface}" stroke="${palette.border}" />
        <rect x="12" y="12" width="3" height="${tileHeight - 24}" rx="1.5" fill="${card.accent}" />
        <text x="24" y="${compact ? 23 : 24}" font-family="${FONT_STACK}" font-size="11" font-weight="600" fill="${palette.muted}">${escapeXml(card.label)}</text>
        <text x="24" y="${compact ? 44 : 47}" font-family="${MONO_STACK}" font-size="${compact ? 18 : 21}" font-weight="700" fill="${palette.title}">${escapeXml(card.value)}</text>
        ${
          compact
            ? ''
            : `<text x="${tileWidth - 12}" y="47" text-anchor="end" font-family="${FONT_STACK}" font-size="10.5" fill="${palette.muted}">${escapeXml(card.sub)}</text>`
        }
      </g>`;
    })
    .join('\n  ');

  const body = `
  <text x="24" y="34" font-family="${FONT_STACK}" font-size="16" font-weight="700" fill="${palette.title}">${escapeXml(displayName)} · GitHub Overview</text>
  <text x="${width - 24}" y="34" text-anchor="end" font-family="${MONO_STACK}" font-size="12" fill="${palette.muted}">@${escapeXml(stats.profile.username)} · ${year}</text>
  ${tilesMarkup}
  `;

  return svgFrame(
    width,
    height,
    `${stats.profile.username} GitHub Overview (${year})`,
    palette,
    body,
  );
}

export function renderHeatmapCardSvg(stats: GitHubStatsSnapshot, options: SvgCardOptions): string {
  const palette = PALETTES[options.theme];
  const weeks = stats.contributions.calendar.weeks;
  const cellSize = 10.5;
  const cellGap = 3;
  const step = cellSize + cellGap;
  const leftMargin = 40;
  const topMargin = 62;
  const width = Math.max(760, leftMargin + weeks.length * step + 28);
  const height = 200;

  const months = [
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
  ];
  let lastMonth = -1;
  const monthLabels: string[] = [];
  const cells: string[] = [];

  weeks.forEach((week, weekIdx) => {
    const x = leftMargin + weekIdx * step;
    const firstDate = week.days[0]?.date ?? week.firstDay;
    const monthNum = Number(firstDate.slice(5, 7)) - 1;
    if (monthNum !== lastMonth && monthNum >= 0 && monthNum < 12) {
      lastMonth = monthNum;
      monthLabels.push(
        `<text x="${x}" y="${topMargin - 10}" font-family="${FONT_STACK}" font-size="10" fill="${palette.muted}">${months[monthNum]}</text>`,
      );
    }

    for (const day of week.days) {
      const y = topMargin + day.weekday * step;
      const fill = palette.heat[day.level] ?? palette.heat.NONE;
      cells.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cellSize}" height="${cellSize}" rx="2.2" fill="${fill}"><title>${escapeXml(`${day.date}: ${day.count} contributions`)}</title></rect>`,
      );
    }
  });

  const dayAxis = [
    { row: 1, text: 'Mon' },
    { row: 3, text: 'Wed' },
    { row: 5, text: 'Fri' },
  ]
    .map(
      (d) =>
        `<text x="16" y="${(topMargin + d.row * step + 8.5).toFixed(1)}" font-family="${FONT_STACK}" font-size="9.5" fill="${palette.muted}">${d.text}</text>`,
    )
    .join('\n  ');

  const levels: ContributionLevel[] = [
    'NONE',
    'FIRST_QUARTILE',
    'SECOND_QUARTILE',
    'THIRD_QUARTILE',
    'FOURTH_QUARTILE',
  ];
  const legendStartX = width - 146;
  const legendY = height - 24;
  const legendSquares = levels
    .map(
      (lvl, i) =>
        `<rect x="${legendStartX + 34 + i * 14}" y="${legendY - 9}" width="10" height="10" rx="2" fill="${palette.heat[lvl]}" />`,
    )
    .join('\n  ');

  const body = `
  <text x="24" y="32" font-family="${FONT_STACK}" font-size="15" font-weight="700" fill="${palette.title}">Contribution Activity · ${stats.contributions.selectedYear}</text>
  <text x="${width - 24}" y="32" text-anchor="end" font-family="${MONO_STACK}" font-size="12" font-weight="600" fill="${palette.accent}">${formatCompactNumber(stats.contributions.contributionsThisYear)} contributions</text>
  ${monthLabels.join('\n  ')}
  ${dayAxis}
  ${cells.join('\n  ')}
  <text x="24" y="${legendY}" font-family="${FONT_STACK}" font-size="10.5" fill="${palette.muted}">Active days: ${stats.contributions.streaks.activeDaysCount} · Longest streak: ${stats.contributions.streaks.longest.count}d</text>
  <text x="${legendStartX}" y="${legendY}" font-family="${FONT_STACK}" font-size="10" fill="${palette.muted}">Less</text>
  ${legendSquares}
  <text x="${legendStartX + 108}" y="${legendY}" font-family="${FONT_STACK}" font-size="10" fill="${palette.muted}">More</text>
  `;

  return svgFrame(
    width,
    height,
    `${stats.profile.username} Contribution Heatmap (${stats.contributions.selectedYear})`,
    palette,
    body,
  );
}

export function renderLanguagesCardSvg(
  stats: GitHubStatsSnapshot,
  options: SvgCardOptions,
): string {
  const palette = PALETTES[options.theme];
  const limit = Math.min(Math.max(options.limit ?? 8, 3), 10);
  const topLangs = stats.languages.languages.slice(0, limit);
  const rows = Math.ceil(topLangs.length / 2);
  const width = 760;
  const height = Math.max(150, 108 + rows * 28 + 26);

  const barX = 24;
  const barY = 54;
  const barW = width - 48;
  const barH = 12;

  let cursorX = barX;
  const barSegments = topLangs
    .map((lang) => {
      const segW = Math.max(2, (lang.percentage / 100) * barW);
      const x = cursorX;
      cursorX += segW;
      return `<rect x="${x.toFixed(1)}" y="${barY}" width="${Math.min(segW, barX + barW - x).toFixed(1)}" height="${barH}" fill="${escapeXml(lang.color)}" />`;
    })
    .join('\n  ');

  const legendItems = topLangs
    .map((lang, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = col === 0 ? 28 : width / 2 + 12;
      const y = 94 + row * 28;
      return `<g transform="translate(${x}, ${y})">
        <circle cx="5" cy="-4" r="5" fill="${escapeXml(lang.color)}" />
        <text x="18" y="0" font-family="${FONT_STACK}" font-size="12.5" font-weight="600" fill="${palette.title}">${escapeXml(lang.name)}</text>
        <text x="210" y="0" font-family="${MONO_STACK}" font-size="12" fill="${palette.text}">${lang.percentage.toFixed(1)}%</text>
        <text x="${width / 2 - 48}" y="0" text-anchor="end" font-family="${FONT_STACK}" font-size="11" fill="${palette.muted}">${lang.repoCount} ${lang.repoCount === 1 ? 'repo' : 'repos'}</text>
      </g>`;
    })
    .join('\n  ');

  const body = `
  <text x="24" y="34" font-family="${FONT_STACK}" font-size="15" font-weight="700" fill="${palette.title}">Programming Languages</text>
  <text x="${width - 24}" y="34" text-anchor="end" font-family="${MONO_STACK}" font-size="12" fill="${palette.muted}">${stats.languages.totalLanguages} detected</text>
  <clipPath id="langBarClip"><rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="6" /></clipPath>
  <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="6" fill="${palette.surface}" />
  <g clip-path="url(#langBarClip)">
    ${barSegments}
  </g>
  ${
    topLangs.length > 0
      ? legendItems
      : `<text x="24" y="102" font-family="${FONT_STACK}" font-size="12.5" fill="${palette.muted}">No language byte metrics available for public repositories.</text>`
  }
  <text x="24" y="${height - 14}" font-family="${FONT_STACK}" font-size="10" fill="${palette.muted}">Weighted by GitHub Linguist repository bytes across original repositories.</text>
  `;

  return svgFrame(width, height, `${stats.profile.username} Programming Languages`, palette, body);
}

export function renderStreakCardSvg(stats: GitHubStatsSnapshot, options: SvgCardOptions): string {
  const palette = PALETTES[options.theme];
  const width = 760;
  const height = 178;
  const colW = width / 3;

  const { current, longest } = stats.contributions.streaks;
  const year = stats.contributions.selectedYear;

  const currentRange =
    current.count > 0
      ? `${formatDateShort(current.startDate)} – ${formatDateShort(current.endDate)}`
      : 'No active streak';
  const longestRange =
    longest.count > 0
      ? `${formatDateShort(longest.startDate)} – ${formatDateShort(longest.endDate)}`
      : 'No streak recorded';

  const body = `
  <line x1="${colW}" y1="28" x2="${colW}" y2="${height - 28}" stroke="${palette.border}" />
  <line x1="${colW * 2}" y1="28" x2="${colW * 2}" y2="${height - 28}" stroke="${palette.border}" />

  <g transform="translate(${colW / 2}, 0)">
    <text x="0" y="54" text-anchor="middle" font-family="${FONT_STACK}" font-size="12" font-weight="600" fill="${palette.muted}">Contributions (${year})</text>
    <text x="0" y="102" text-anchor="middle" font-family="${MONO_STACK}" font-size="34" font-weight="700" fill="${palette.title}">${formatCompactNumber(stats.contributions.contributionsThisYear)}</text>
    <text x="0" y="132" text-anchor="middle" font-family="${FONT_STACK}" font-size="11" fill="${palette.muted}">${stats.contributions.streaks.activeDaysCount} active days</text>
  </g>

  <g transform="translate(${colW * 1.5}, 0)">
    <circle cx="0" cy="86" r="46" fill="none" stroke="${palette.accentSoft}" stroke-width="4" />
    <circle cx="0" cy="86" r="46" fill="none" stroke="${palette.accent}" stroke-width="4" stroke-dasharray="220 90" stroke-linecap="round" />
    <text x="0" y="96" text-anchor="middle" font-family="${MONO_STACK}" font-size="30" font-weight="700" fill="${palette.accent}">${current.count}</text>
    <text x="0" y="28" text-anchor="middle" font-family="${FONT_STACK}" font-size="12" font-weight="700" fill="${palette.title}">Current Streak (days)</text>
    <text x="0" y="156" text-anchor="middle" font-family="${FONT_STACK}" font-size="10.5" fill="${palette.muted}">${escapeXml(currentRange)}</text>
  </g>

  <g transform="translate(${colW * 2.5}, 0)">
    <text x="0" y="54" text-anchor="middle" font-family="${FONT_STACK}" font-size="12" font-weight="600" fill="${palette.muted}">Longest Streak</text>
    <text x="0" y="102" text-anchor="middle" font-family="${MONO_STACK}" font-size="34" font-weight="700" fill="${palette.secondaryAccent}">${longest.count}d</text>
    <text x="0" y="132" text-anchor="middle" font-family="${FONT_STACK}" font-size="11" fill="${palette.muted}">${escapeXml(longestRange)}</text>
  </g>
  `;

  return svgFrame(
    width,
    height,
    `${stats.profile.username} Contribution Streak (${year})`,
    palette,
    body,
  );
}

export function renderActivityCardSvg(stats: GitHubStatsSnapshot, options: SvgCardOptions): string {
  const palette = PALETTES[options.theme];
  const width = 760;
  const height = 220;
  const months = stats.contributions.monthlyActivity;
  const maxVal = Math.max(1, ...months.map((m) => Math.max(m.contributions, m.commits)));

  const chartX = 48;
  const chartY = 58;
  const chartW = width - 76;
  const chartH = 116;
  const groupW = chartW / months.length;

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const y = chartY + chartH - ratio * chartH;
      const val = Math.round(maxVal * ratio);
      return `<line x1="${chartX}" y1="${y.toFixed(1)}" x2="${chartX + chartW}" y2="${y.toFixed(1)}" stroke="${palette.gridLine}" stroke-dasharray="3 3" />
      <text x="${chartX - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-family="${MONO_STACK}" font-size="10" fill="${palette.muted}">${val}</text>`;
    })
    .join('\n  ');

  const bars = months
    .map((m, i) => {
      const xCenter = chartX + i * groupW + groupW / 2;
      const contribH = (m.contributions / maxVal) * chartH;
      const commitH = (m.commits / maxVal) * chartH;
      const barW = Math.min(16, groupW * 0.34);

      return `<g>
        <rect x="${(xCenter - barW - 1.5).toFixed(1)}" y="${(chartY + chartH - contribH).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, contribH).toFixed(1)}" rx="3" fill="${palette.accent}" opacity="0.9"><title>${m.label}: ${m.contributions} contributions</title></rect>
        <rect x="${(xCenter + 1.5).toFixed(1)}" y="${(chartY + chartH - commitH).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, commitH).toFixed(1)}" rx="3" fill="${palette.secondaryAccent}" opacity="0.9"><title>${m.label}: ${m.commits} commits</title></rect>
        <text x="${xCenter.toFixed(1)}" y="${chartY + chartH + 16}" text-anchor="middle" font-family="${FONT_STACK}" font-size="10.5" fill="${palette.muted}">${m.shortLabel}</text>
      </g>`;
    })
    .join('\n  ');

  const body = `
  <text x="24" y="34" font-family="${FONT_STACK}" font-size="15" font-weight="700" fill="${palette.title}">Monthly Activity Breakdown · ${stats.contributions.selectedYear}</text>
  <rect x="${width - 216}" y="23" width="10" height="10" rx="2" fill="${palette.accent}" />
  <text x="${width - 201}" y="32" font-family="${FONT_STACK}" font-size="11" fill="${palette.muted}">Contributions</text>
  <rect x="${width - 110}" y="23" width="10" height="10" rx="2" fill="${palette.secondaryAccent}" />
  <text x="${width - 95}" y="32" font-family="${FONT_STACK}" font-size="11" fill="${palette.muted}">Commits</text>
  ${gridLines}
  ${bars}
  <text x="24" y="${height - 10}" font-family="${FONT_STACK}" font-size="10" fill="${palette.muted}">Contributions include commits, PRs, reviews, issues, and repository creation events.</text>
  `;

  return svgFrame(
    width,
    height,
    `${stats.profile.username} Monthly Activity (${stats.contributions.selectedYear})`,
    palette,
    body,
  );
}
