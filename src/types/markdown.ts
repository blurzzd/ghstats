export type MarkdownSectionId =
  | 'profileOverview'
  | 'generalStatistics'
  | 'contributionGraph'
  | 'commitStatistics'
  | 'contributionStreak'
  | 'programmingLanguages'
  | 'topRepositories'
  | 'pullRequestStatistics'
  | 'issueStatistics'
  | 'activityCharts'
  | 'accountInformation';

export type MarkdownTheme = 'dark' | 'light';
export type MarkdownLayout = 'detailed' | 'compact';
export type BadgeStyle = 'flat' | 'flat-square' | 'for-the-badge' | 'plastic' | 'social';

export interface MarkdownSectionMeta {
  id: MarkdownSectionId;
  label: string;
  description: string;
}

export interface MarkdownConfig {
  sections: Record<MarkdownSectionId, boolean>;
  sectionOrder: MarkdownSectionId[];
  theme: MarkdownTheme;
  layout: MarkdownLayout;
  repoCount: number;
  selectedYear: number;
  badgeStyle: BadgeStyle;
  includeMarkers: boolean;
  includeSvgCharts: boolean;
  siteBaseUrl: string;
}

export interface GeneratedMarkdownSection {
  id: MarkdownSectionId;
  title: string;
  markdown: string;
}

export interface GeneratedMarkdownResult {
  fullMarkdown: string;
  sections: GeneratedMarkdownSection[];
  usesHostedSvgs: boolean;
  warnings: string[];
}

export const MARKDOWN_SECTION_CATALOG: MarkdownSectionMeta[] = [
  {
    id: 'profileOverview',
    label: 'Profile overview',
    description: 'Header banner, bio, location, social badges, and profile link',
  },
  {
    id: 'generalStatistics',
    label: 'General statistics',
    description: 'Executive summary card and key GitHub metric badges/table',
  },
  {
    id: 'contributionGraph',
    label: 'Contribution graph',
    description: 'GitHub-style contribution heatmap SVG and yearly total',
  },
  {
    id: 'commitStatistics',
    label: 'Commit statistics',
    description: '7-day, 30-day, selected-year, and all-time commit breakdown',
  },
  {
    id: 'contributionStreak',
    label: 'Contribution streak',
    description: 'Current streak, longest streak, active days, and busiest day',
  },
  {
    id: 'programmingLanguages',
    label: 'Programming languages',
    description: 'Byte-weighted language share chart and percentage table',
  },
  {
    id: 'topRepositories',
    label: 'Top repositories',
    description: 'Featured repositories with stars, forks, language, and descriptions',
  },
  {
    id: 'pullRequestStatistics',
    label: 'Pull request statistics',
    description: 'Opened, merged, open PRs, and merge rate summary',
  },
  {
    id: 'issueStatistics',
    label: 'Issue statistics',
    description: 'Opened, closed, open issues, and resolution ratio',
  },
  {
    id: 'activityCharts',
    label: 'Activity charts',
    description: 'Monthly activity chart, weekday rhythm, and multi-year trend',
  },
  {
    id: 'accountInformation',
    label: 'Account information',
    description: 'Account tenure, public repos, followers, and accuracy notes',
  },
];

export const DEFAULT_SECTION_ORDER: MarkdownSectionId[] = MARKDOWN_SECTION_CATALOG.map(
  (item) => item.id,
);

export function createDefaultMarkdownConfig(
  selectedYear: number,
  siteBaseUrl = '',
): MarkdownConfig {
  return {
    sections: {
      profileOverview: true,
      generalStatistics: true,
      contributionGraph: true,
      commitStatistics: true,
      contributionStreak: true,
      programmingLanguages: true,
      topRepositories: true,
      pullRequestStatistics: true,
      issueStatistics: true,
      activityCharts: true,
      accountInformation: true,
    },
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    theme: 'dark',
    layout: 'detailed',
    repoCount: 6,
    selectedYear,
    badgeStyle: 'for-the-badge',
    includeMarkers: true,
    includeSvgCharts: true,
    siteBaseUrl,
  };
}
