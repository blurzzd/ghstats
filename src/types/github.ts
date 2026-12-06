export interface ProfileStats {
  username: string;
  displayName: string | null;
  avatarUrl: string;
  bio: string | null;
  location: string | null;
  company: string | null;
  websiteUrl: string | null;
  twitterUsername: string | null;
  profileUrl: string;
  followers: number;
  following: number;
  createdAt: string;
  publicRepoCount: number;
}

export type ContributionLevel =
  'NONE' | 'FIRST_QUARTILE' | 'SECOND_QUARTILE' | 'THIRD_QUARTILE' | 'FOURTH_QUARTILE';

export interface ContributionDay {
  date: string;
  count: number;
  weekday: number; // 0 (Sun) - 6 (Sat)
  level: ContributionLevel;
}

export interface ContributionWeek {
  firstDay: string;
  days: ContributionDay[];
}

export interface StreakInfo {
  count: number;
  startDate: string | null;
  endDate: string | null;
}

export interface WeekdayActivity {
  weekday: number; // 0 (Sun) - 6 (Sat)
  label: string;
  shortLabel: string;
  totalContributions: number;
  averageContributions: number;
  percentage: number;
}

export interface MonthlyActivity {
  month: number; // 1 - 12
  label: string;
  shortLabel: string;
  contributions: number;
  commits: number;
  pullRequests: number;
  issues: number;
}

export interface YearlyActivity {
  year: number;
  contributions: number;
  commits: number;
  pullRequests: number;
  issues: number;
  reviews: number;
  repositoriesCreated: number;
}

export interface ContributionStats {
  selectedYear: number;
  availableYears: number[];
  totalCommitsAllTime: number;
  totalContributionsAllTime: number;
  commitsLast7Days: number;
  commitsLast30Days: number;
  commitsThisYear: number;
  contributionsThisYear: number;
  restrictedContributionsCount: number | null;
  pullRequestContributionsThisYear: number;
  pullRequestReviewContributionsThisYear: number;
  issueContributionsThisYear: number;
  repositoryContributionsThisYear: number;
  calendar: {
    totalContributions: number;
    weeks: ContributionWeek[];
  };
  streaks: {
    current: StreakInfo;
    longest: StreakInfo;
    activeDaysCount: number;
    totalDaysTracked: number;
  };
  mostActiveDays: WeekdayActivity[];
  busiestDay: {
    date: string;
    count: number;
  } | null;
  monthlyActivity: MonthlyActivity[];
  yearlyActivity: YearlyActivity[];
}

export interface RepositoryLanguageEdge {
  name: string;
  color: string;
  bytes: number;
}

export interface RepositorySummary {
  name: string;
  nameWithOwner: string;
  url: string;
  description: string | null;
  homepageUrl: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  isFork: boolean;
  isArchived: boolean;
  isPrivate: boolean;
  primaryLanguage: {
    name: string;
    color: string;
  } | null;
  languages: RepositoryLanguageEdge[];
  topics: string[];
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
  commitCountInPeriod: number | null;
}

export interface RepositoryStats {
  totalRepositories: number;
  originalRepositories: number;
  forkedRepositories: number;
  archivedRepositories: number;
  totalStars: number;
  totalForks: number;
  mostActiveRepositories: RepositorySummary[];
  mostStarredRepositories: RepositorySummary[];
  recentlyUpdatedRepositories: RepositorySummary[];
  creationTrends: {
    year: number;
    count: number;
  }[];
}

export interface LanguageStat {
  name: string;
  color: string;
  bytes: number;
  percentage: number;
  repoCount: number;
}

export interface LanguageStats {
  totalLanguages: number;
  totalBytes: number;
  languages: LanguageStat[];
  primaryLanguages: {
    name: string;
    color: string;
    repoCount: number;
  }[];
}

export interface PullRequestStats {
  totalOpened: number;
  merged: number;
  open: number;
  closedUnmerged: number;
  mergeRate: number | null;
}

export interface IssueStats {
  totalOpened: number;
  closed: number;
  open: number;
  closeRate: number | null;
}

export interface RecentActivityEvent {
  id: string;
  type: string;
  actionLabel: string;
  repoName: string;
  repoUrl: string;
  createdAt: string;
  detail: string | null;
}

export interface StatsTimeWindows {
  selectedYearRange: string;
  last7DaysRange: string;
  last30DaysRange: string;
  allTimeRange: string;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: string;
  cost: number | null;
}

export interface StatsMeta {
  fetchedAt: string;
  cacheSource: 'live' | 'd1' | 'edge-cache';
  visibility: 'public' | 'private';
  includesPrivateData: boolean;
  rateLimit: RateLimitInfo | null;
  timeWindows: StatsTimeWindows;
  limitations: string[];
  hasProfileRepo: boolean;
  profileRepoUrl: string;
}

export interface GitHubStatsSnapshot {
  profile: ProfileStats;
  contributions: ContributionStats;
  repositories: RepositoryStats;
  languages: LanguageStats;
  pullRequests: PullRequestStats;
  issues: IssueStats;
  recentActivity: RecentActivityEvent[];
  meta: StatsMeta;
}
