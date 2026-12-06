import type {
  ContributionDay,
  ContributionLevel,
  ContributionWeek,
  GitHubStatsSnapshot,
  RateLimitInfo,
  RecentActivityEvent,
  RepositorySummary,
  YearlyActivity,
} from '@/types/github';
import {
  aggregateLanguageStats,
  aggregateRepositoryStats,
  buildMonthlyActivity,
  computeIssueStats,
  computePullRequestStats,
  computeStreaks,
  computeWeekdayActivity,
  flattenContributionDays,
} from '@/services/statistics/aggregator';

const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const GITHUB_REST_URL = 'https://api.github.com/user';
const USER_AGENT = 'GHStats-Personal-Analytics/1.0 (+https://github.com)';

export class GitHubApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly rateLimitResetAt: string | null;

  constructor(
    message: string,
    status: number,
    code: string,
    rateLimitResetAt: string | null = null,
  ) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.code = code;
    this.rateLimitResetAt = rateLimitResetAt;
  }
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string; type?: string }>;
}

async function fetchGitHubGraphQL<T>(
  token: string,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<{ data: T; rateLimit: RateLimitInfo | null }> {
  const response = await fetch(GITHUB_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      Accept: 'application/vnd.github+json',
    },
    body: JSON.stringify({ query, variables }),
  });

  const resetHeader = response.headers.get('x-ratelimit-reset');
  const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000).toISOString() : null;

  if (response.status === 401) {
    throw new GitHubApiError(
      'GitHub token is invalid or expired. Check your GITHUB_TOKEN secret.',
      401,
      'GITHUB_UNAUTHORIZED',
      resetAt,
    );
  }

  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    if (remaining === '0' || response.status === 429) {
      throw new GitHubApiError(
        `GitHub API rate limit exceeded.${resetAt ? ` Resets at ${resetAt}.` : ''}`,
        429,
        'GITHUB_RATE_LIMITED',
        resetAt,
      );
    }
    throw new GitHubApiError(
      'GitHub API rejected the request due to insufficient permissions.',
      403,
      'GITHUB_FORBIDDEN',
      resetAt,
    );
  }

  if (!response.ok) {
    throw new GitHubApiError(
      `GitHub GraphQL API failed with HTTP ${response.status}.`,
      response.status,
      'GITHUB_HTTP_ERROR',
      resetAt,
    );
  }

  const json = (await response.json()) as GraphQLResponse<T>;
  if (json.errors && json.errors.length > 0 && !json.data) {
    const firstErr = json.errors[0];
    throw new GitHubApiError(
      `GitHub GraphQL error: ${firstErr.message}`,
      502,
      firstErr.type ?? 'GITHUB_GRAPHQL_ERROR',
      resetAt,
    );
  }

  if (!json.data) {
    throw new GitHubApiError('Empty response from GitHub GraphQL API.', 502, 'GITHUB_EMPTY_DATA');
  }

  const limitHeader = response.headers.get('x-ratelimit-limit');
  const remainingHeader = response.headers.get('x-ratelimit-remaining');
  const rateLimit: RateLimitInfo | null =
    limitHeader && remainingHeader && resetAt
      ? {
          limit: Number(limitHeader),
          remaining: Number(remainingHeader),
          resetAt,
          cost: null,
        }
      : null;

  return { data: json.data, rateLimit };
}

interface ViewerBasePayload {
  rateLimit: {
    limit: number;
    remaining: number;
    resetAt: string;
    cost: number;
  };
  viewer: {
    login: string;
    name: string | null;
    avatarUrl: string;
    bio: string | null;
    location: string | null;
    company: string | null;
    websiteUrl: string | null;
    twitterUsername: string | null;
    url: string;
    createdAt: string;
    followers: { totalCount: number };
    following: { totalCount: number };
    publicRepos: { totalCount: number };
    allPullRequests: { totalCount: number };
    mergedPullRequests: { totalCount: number };
    openPullRequests: { totalCount: number };
    closedPullRequests: { totalCount: number };
    allIssues: { totalCount: number };
    closedIssues: { totalCount: number };
    openIssues: { totalCount: number };
    last7Days: {
      totalCommitContributions: number;
      restrictedContributionsCount: number;
    };
    last30Days: {
      totalCommitContributions: number;
      restrictedContributionsCount: number;
    };
  };
}

interface YearSummaryPayload {
  viewer: Record<
    string,
    {
      totalCommitContributions: number;
      totalPullRequestContributions: number;
      totalPullRequestReviewContributions: number;
      totalIssueContributions: number;
      totalRepositoryContributions: number;
      restrictedContributionsCount: number;
      contributionCalendar: {
        totalContributions: number;
      };
    }
  >;
}

interface SelectedYearDetailPayload {
  viewer: {
    profileRepo: { url: string; isPrivate: boolean } | null;
    selectedYear: {
      totalCommitContributions: number;
      totalPullRequestContributions: number;
      totalPullRequestReviewContributions: number;
      totalIssueContributions: number;
      totalRepositoryContributions: number;
      restrictedContributionsCount: number;
      commitContributionsByRepository: Array<{
        contributions: { totalCount: number };
        repository: {
          nameWithOwner: string;
          isPrivate: boolean;
        };
      }>;
      contributionCalendar: {
        totalContributions: number;
        weeks: Array<{
          firstDay: string;
          contributionDays: Array<{
            date: string;
            contributionCount: number;
            weekday: number;
            contributionLevel: ContributionLevel;
          }>;
        }>;
      };
    };
  } & Record<
    string,
    {
      totalCommitContributions: number;
      totalPullRequestContributions: number;
      totalIssueContributions: number;
      contributionCalendar: {
        totalContributions: number;
      };
    }
  >;
}

interface RepoPagePayload {
  viewer: {
    repositories: {
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string | null;
      };
      nodes: Array<{
        name: string;
        nameWithOwner: string;
        url: string;
        description: string | null;
        homepageUrl: string | null;
        stargazerCount: number;
        forkCount: number;
        issues: { totalCount: number };
        isFork: boolean;
        isArchived: boolean;
        isPrivate: boolean;
        createdAt: string;
        updatedAt: string;
        pushedAt: string | null;
        primaryLanguage: { name: string; color: string | null } | null;
        languages: {
          edges: Array<{
            size: number;
            node: { name: string; color: string | null };
          }>;
        };
        repositoryTopics: {
          nodes: Array<{ topic: { name: string } }>;
        };
      }>;
    };
  };
}

interface RawGitHubEvent {
  id: string;
  type: string;
  public: boolean;
  repo: { name: string };
  created_at: string;
  payload?: {
    action?: string;
    ref?: string;
    ref_type?: string;
    size?: number;
    commits?: Array<{ message?: string }>;
    pull_request?: { title?: string; number?: number; merged?: boolean };
    issue?: { title?: string; number?: number };
    release?: { tag_name?: string; name?: string };
  };
}

function buildYearIsoRange(year: number, now: Date): { from: string; to: string; label: string } {
  const currentYear = now.getUTCFullYear();
  const from = `${year}-01-01T00:00:00Z`;
  const to = year === currentYear ? now.toISOString() : `${year}-12-31T23:59:59Z`;
  const label = `${year}-01-01 to ${to.slice(0, 10)} (UTC)`;
  return { from, to, label };
}

function buildMonthIsoRange(year: number, month: number, now: Date): { from: string; to: string } {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59));
  const clampedEnd = end > now ? now : end;
  const clampedStart = start > clampedEnd ? clampedEnd : start;
  return {
    from: clampedStart.toISOString(),
    to: clampedEnd.toISOString(),
  };
}

function formatEventSummary(event: RawGitHubEvent): RecentActivityEvent {
  const repoName = event.repo?.name ?? 'unknown';
  const repoUrl = `https://github.com/${repoName}`;
  const payload = event.payload ?? {};

  let actionLabel = event.type.replace(/Event$/, '');
  let detail: string | null = null;

  switch (event.type) {
    case 'PushEvent': {
      const count = payload.size ?? payload.commits?.length ?? 0;
      actionLabel =
        count > 0 ? `Pushed ${count} commit${count === 1 ? '' : 's'}` : 'Pushed commits';
      detail = payload.commits?.[0]?.message?.split('\n')[0] ?? null;
      break;
    }
    case 'PullRequestEvent': {
      const verb =
        payload.action === 'closed' && payload.pull_request?.merged
          ? 'merged'
          : (payload.action ?? 'updated');
      actionLabel = `Pull request ${verb}`;
      detail = payload.pull_request?.title
        ? `#${payload.pull_request.number ?? ''} ${payload.pull_request.title}`.trim()
        : null;
      break;
    }
    case 'IssuesEvent': {
      actionLabel = `Issue ${payload.action ?? 'updated'}`;
      detail = payload.issue?.title
        ? `#${payload.issue.number ?? ''} ${payload.issue.title}`.trim()
        : null;
      break;
    }
    case 'CreateEvent': {
      actionLabel = `Created ${payload.ref_type ?? 'resource'}`;
      detail = payload.ref ?? null;
      break;
    }
    case 'ReleaseEvent': {
      actionLabel = `Published release`;
      detail = payload.release?.tag_name ?? payload.release?.name ?? null;
      break;
    }
    case 'WatchEvent': {
      actionLabel = 'Starred repository';
      break;
    }
    case 'ForkEvent': {
      actionLabel = 'Forked repository';
      break;
    }
    case 'IssueCommentEvent': {
      actionLabel = 'Commented on issue';
      detail = payload.issue?.title ?? null;
      break;
    }
    case 'PullRequestReviewEvent': {
      actionLabel = 'Reviewed pull request';
      detail = payload.pull_request?.title ?? null;
      break;
    }
    default:
      break;
  }

  return {
    id: event.id,
    type: event.type,
    actionLabel,
    repoName,
    repoUrl,
    createdAt: event.created_at,
    detail,
  };
}

async function fetchRecentEvents(
  token: string,
  username: string,
  includePrivate: boolean,
): Promise<RecentActivityEvent[]> {
  const endpoint = includePrivate
    ? `https://api.github.com/users/${encodeURIComponent(username)}/events?per_page=20`
    : `https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=20`;

  try {
    const res = await fetch(endpoint, {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent': USER_AGENT,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) return [];
    const raw = (await res.json()) as RawGitHubEvent[];
    return raw
      .filter((ev) => (includePrivate ? true : ev.public))
      .slice(0, 12)
      .map(formatEventSummary);
  } catch {
    return [];
  }
}

async function fetchAllOwnedRepositories(
  token: string,
  includePrivate: boolean,
): Promise<RepositorySummary[]> {
  const privacyFilter = includePrivate ? '' : ', privacy: PUBLIC';
  const query = `
    query OwnedRepositories($cursor: String) {
      viewer {
        repositories(
          first: 100
          after: $cursor
          ownerAffiliations: OWNER
          orderBy: { field: UPDATED_AT, direction: DESC }
          ${privacyFilter}
        ) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            name
            nameWithOwner
            url
            description
            homepageUrl
            stargazerCount
            forkCount
            issues(states: OPEN) { totalCount }
            isFork
            isArchived
            isPrivate
            createdAt
            updatedAt
            pushedAt
            primaryLanguage { name color }
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node { name color }
              }
            }
            repositoryTopics(first: 6) {
              nodes { topic { name } }
            }
          }
        }
      }
    }
  `;

  const collected: RepositorySummary[] = [];
  let cursor: string | null = null;
  const maxPages = 10;

  for (let page = 0; page < maxPages; page += 1) {
    const response: { data: RepoPagePayload; rateLimit: RateLimitInfo | null } =
      await fetchGitHubGraphQL<RepoPagePayload>(token, query, { cursor });
    const repoConnection: RepoPagePayload['viewer']['repositories'] =
      response.data.viewer.repositories;
    for (const node of repoConnection.nodes) {
      if (!includePrivate && node.isPrivate) continue;
      collected.push({
        name: node.name,
        nameWithOwner: node.nameWithOwner,
        url: node.url,
        description: node.description,
        homepageUrl: node.homepageUrl,
        stars: node.stargazerCount,
        forks: node.forkCount,
        openIssues: node.issues.totalCount,
        isFork: node.isFork,
        isArchived: node.isArchived,
        isPrivate: node.isPrivate,
        primaryLanguage: node.primaryLanguage
          ? {
              name: node.primaryLanguage.name,
              color: node.primaryLanguage.color ?? '#8b949e',
            }
          : null,
        languages: node.languages.edges.map((edge) => ({
          name: edge.node.name,
          color: edge.node.color ?? '#8b949e',
          bytes: edge.size,
        })),
        topics: node.repositoryTopics.nodes.map((t) => t.topic.name),
        createdAt: node.createdAt,
        updatedAt: node.updatedAt,
        pushedAt: node.pushedAt,
        commitCountInPeriod: null,
      });
    }

    if (!repoConnection.pageInfo.hasNextPage || !repoConnection.pageInfo.endCursor) {
      break;
    }
    cursor = repoConnection.pageInfo.endCursor;
  }

  return collected;
}

export async function verifyAuthenticatedLogin(token: string): Promise<{
  login: string;
  name: string | null;
  scopes: string[];
}> {
  const response = await fetch(GITHUB_REST_URL, {
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': USER_AGENT,
      Accept: 'application/vnd.github+json',
    },
  });

  if (!response.ok) {
    throw new GitHubApiError(
      'Unable to identify authenticated GitHub account.',
      response.status,
      'GITHUB_IDENTITY_FAILED',
    );
  }

  const scopesHeader = response.headers.get('x-oauth-scopes') ?? '';
  const scopes = scopesHeader
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const user = (await response.json()) as { login: string; name?: string | null };
  return { login: user.login, name: user.name ?? null, scopes };
}

export interface FetchStatsOptions {
  token: string;
  year?: number;
  includePrivate?: boolean;
  now?: Date;
}

export async function fetchGitHubStats(options: FetchStatsOptions): Promise<GitHubStatsSnapshot> {
  const now = options.now ?? new Date();
  const currentYear = now.getUTCFullYear();
  const includePrivate = Boolean(options.includePrivate);

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // 1. Fetch authenticated viewer base profile + rolling 7d/30d commits + PR/Issue totals
  const baseQuery = `
    query ViewerBase($from7d: DateTime!, $from30d: DateTime!, $now: DateTime!) {
      rateLimit { limit remaining resetAt cost }
      viewer {
        login
        name
        avatarUrl(size: 256)
        bio
        location
        company
        websiteUrl
        twitterUsername
        url
        createdAt
        followers { totalCount }
        following { totalCount }
        publicRepos: repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
        allPullRequests: pullRequests { totalCount }
        mergedPullRequests: pullRequests(states: MERGED) { totalCount }
        openPullRequests: pullRequests(states: OPEN) { totalCount }
        closedPullRequests: pullRequests(states: CLOSED) { totalCount }
        allIssues: issues { totalCount }
        closedIssues: issues(states: CLOSED) { totalCount }
        openIssues: issues(states: OPEN) { totalCount }
        last7Days: contributionsCollection(from: $from7d, to: $now) {
          totalCommitContributions
          restrictedContributionsCount
        }
        last30Days: contributionsCollection(from: $from30d, to: $now) {
          totalCommitContributions
          restrictedContributionsCount
        }
      }
    }
  `;

  const baseRes = await fetchGitHubGraphQL<ViewerBasePayload>(options.token, baseQuery, {
    from7d: sevenDaysAgo.toISOString(),
    from30d: thirtyDaysAgo.toISOString(),
    now: now.toISOString(),
  });

  const viewer = baseRes.data.viewer;
  const createdYear = Number(viewer.createdAt.slice(0, 4)) || currentYear;
  const availableYears: number[] = [];
  for (let y = currentYear; y >= createdYear; y -= 1) {
    availableYears.push(y);
  }

  const selectedYear =
    options.year && options.year >= createdYear && options.year <= currentYear
      ? options.year
      : currentYear;

  // 2. Build batched yearly contributions query (1 call for all years since account creation)
  const yearlyAliases = availableYears
    .slice()
    .reverse()
    .map((y) => {
      const range = buildYearIsoRange(y, now);
      return `
        y${y}: contributionsCollection(from: "${range.from}", to: "${range.to}") {
          totalCommitContributions
          totalPullRequestContributions
          totalPullRequestReviewContributions
          totalIssueContributions
          totalRepositoryContributions
          restrictedContributionsCount
          contributionCalendar {
            totalContributions
          }
        }
      `;
    })
    .join('\n');

  const yearlyQuery = `query YearlyContributions { viewer { ${yearlyAliases} } }`;

  // 3. Build selected-year detail + 12 monthly slices in 1 batched GraphQL query
  const selectedRange = buildYearIsoRange(selectedYear, now);
  const maxMonth = selectedYear === currentYear ? now.getUTCMonth() + 1 : 12;
  const monthlyAliases: string[] = [];
  for (let m = 1; m <= maxMonth; m += 1) {
    const mRange = buildMonthIsoRange(selectedYear, m, now);
    monthlyAliases.push(`
      m${m}: contributionsCollection(from: "${mRange.from}", to: "${mRange.to}") {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
        }
      }
    `);
  }

  const selectedYearQuery = `
    query SelectedYearDetail($login: String!, $from: DateTime!, $to: DateTime!) {
      viewer {
        profileRepo: repository(name: $login) {
          url
          isPrivate
        }
        selectedYear: contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          totalPullRequestContributions
          totalPullRequestReviewContributions
          totalIssueContributions
          totalRepositoryContributions
          restrictedContributionsCount
          commitContributionsByRepository(maxRepositories: 40) {
            contributions { totalCount }
            repository {
              nameWithOwner
              isPrivate
            }
          }
          contributionCalendar {
            totalContributions
            weeks {
              firstDay
              contributionDays {
                date
                contributionCount
                weekday
                contributionLevel
              }
            }
          }
        }
        ${monthlyAliases.join('\n')}
      }
    }
  `;

  // Run yearly summary, selected year detail, paginated repositories, and recent events in parallel
  const [yearlyRes, selectedRes, allRepos, recentActivity] = await Promise.all([
    fetchGitHubGraphQL<YearSummaryPayload>(options.token, yearlyQuery),
    fetchGitHubGraphQL<SelectedYearDetailPayload>(options.token, selectedYearQuery, {
      login: viewer.login,
      from: selectedRange.from,
      to: selectedRange.to,
    }),
    fetchAllOwnedRepositories(options.token, includePrivate),
    fetchRecentEvents(options.token, viewer.login, includePrivate),
  ]);

  // Assemble yearly activity trends
  const yearlyActivity: YearlyActivity[] = availableYears
    .slice()
    .reverse()
    .map((y) => {
      const slice = yearlyRes.data.viewer[`y${y}`];
      const restricted = slice?.restrictedContributionsCount ?? 0;
      const calendarTotal = slice?.contributionCalendar.totalContributions ?? 0;
      const adjustedContributions = includePrivate
        ? calendarTotal
        : Math.max(0, calendarTotal - restricted);
      return {
        year: y,
        contributions: adjustedContributions,
        commits: slice?.totalCommitContributions ?? 0,
        pullRequests: slice?.totalPullRequestContributions ?? 0,
        issues: slice?.totalIssueContributions ?? 0,
        reviews: slice?.totalPullRequestReviewContributions ?? 0,
        repositoriesCreated: slice?.totalRepositoryContributions ?? 0,
      };
    });

  const totalCommitsAllTime = yearlyActivity.reduce((sum, y) => sum + y.commits, 0);
  const totalContributionsAllTime = yearlyActivity.reduce((sum, y) => sum + y.contributions, 0);

  // Assemble calendar & streak math
  const selectedCollection = selectedRes.data.viewer.selectedYear;
  const weeks: ContributionWeek[] = selectedCollection.contributionCalendar.weeks.map((week) => ({
    firstDay: week.firstDay,
    days: week.contributionDays.map((day): ContributionDay => ({
      date: day.date,
      count: day.contributionCount,
      weekday: day.weekday,
      level: day.contributionLevel,
    })),
  }));

  const referenceDateIso =
    selectedYear === currentYear ? now.toISOString().slice(0, 10) : `${selectedYear}-12-31`;
  const flatDays = flattenContributionDays(weeks);
  const streakResult = computeStreaks(flatDays, referenceDateIso);
  const weekdayActivity = computeWeekdayActivity(flatDays, referenceDateIso);

  // Assemble monthly activity
  const rawMonths = [];
  for (let m = 1; m <= maxMonth; m += 1) {
    const slice = selectedRes.data.viewer[`m${m}`];
    if (slice) {
      rawMonths.push({
        month: m,
        contributions: slice.contributionCalendar.totalContributions,
        commits: slice.totalCommitContributions,
        pullRequests: slice.totalPullRequestContributions,
        issues: slice.totalIssueContributions,
      });
    }
  }
  const monthlyActivity = buildMonthlyActivity(rawMonths);

  // Build commit counts map per repository (respecting visibility filter)
  const commitCountsByRepo = new Map<string, number>();
  for (const item of selectedCollection.commitContributionsByRepository) {
    if (!includePrivate && item.repository.isPrivate) continue;
    commitCountsByRepo.set(
      item.repository.nameWithOwner.toLowerCase(),
      item.contributions.totalCount,
    );
  }

  const repositoryStats = aggregateRepositoryStats(allRepos, commitCountsByRepo);
  const languageStats = aggregateLanguageStats(allRepos);
  const pullRequestStats = computePullRequestStats({
    totalOpened: viewer.allPullRequests.totalCount,
    merged: viewer.mergedPullRequests.totalCount,
    open: viewer.openPullRequests.totalCount,
    closedUnmerged: viewer.closedPullRequests.totalCount,
  });
  const issueStats = computeIssueStats({
    totalOpened: viewer.allIssues.totalCount,
    closed: viewer.closedIssues.totalCount,
    open: viewer.openIssues.totalCount,
  });

  const restrictedThisYear = selectedCollection.restrictedContributionsCount;
  const contributionsThisYear = includePrivate
    ? selectedCollection.contributionCalendar.totalContributions
    : Math.max(0, selectedCollection.contributionCalendar.totalContributions - restrictedThisYear);

  const finalRateLimit: RateLimitInfo = {
    limit: baseRes.data.rateLimit.limit,
    remaining: Math.min(
      baseRes.data.rateLimit.remaining,
      selectedRes.rateLimit?.remaining ?? baseRes.data.rateLimit.remaining,
    ),
    resetAt: baseRes.data.rateLimit.resetAt,
    cost: baseRes.data.rateLimit.cost,
  };

  const limitations: string[] = [
    'GitHub contributions include commits to default/gh-pages branches, opened PRs, PR reviews, issues, and repository creations — they are distinct from raw commit totals.',
    'Language percentages are calculated from GitHub Linguist byte counts across your original (non-fork) owned repositories, not lines of code (LOC is not used as a productivity metric).',
    'Commits are aggregated via GitHub GraphQL contributionsCollection across calendar slices to prevent double-counting commits across forks or shared histories.',
    'GitHub REST Events API only retains recent activity from the last 90 days (up to 300 events).',
    includePrivate
      ? 'Owner private view is active: private repositories and restricted private contributions are included where token permissions allow.'
      : 'Public-safe mode is active: private repositories and private-only event details are excluded. Unlock Owner Mode to inspect private contribution counts.',
  ];

  const profileRepo = selectedRes.data.viewer.profileRepo;
  const hasProfileRepo = Boolean(profileRepo && (includePrivate || !profileRepo.isPrivate));

  return {
    profile: {
      username: viewer.login,
      displayName: viewer.name,
      avatarUrl: viewer.avatarUrl,
      bio: viewer.bio,
      location: viewer.location,
      company: viewer.company,
      websiteUrl: viewer.websiteUrl,
      twitterUsername: viewer.twitterUsername,
      profileUrl: viewer.url,
      followers: viewer.followers.totalCount,
      following: viewer.following.totalCount,
      createdAt: viewer.createdAt,
      publicRepoCount: viewer.publicRepos.totalCount,
    },
    contributions: {
      selectedYear,
      availableYears,
      totalCommitsAllTime,
      totalContributionsAllTime,
      commitsLast7Days: viewer.last7Days.totalCommitContributions,
      commitsLast30Days: viewer.last30Days.totalCommitContributions,
      commitsThisYear: selectedCollection.totalCommitContributions,
      contributionsThisYear,
      restrictedContributionsCount: includePrivate ? restrictedThisYear : null,
      pullRequestContributionsThisYear: selectedCollection.totalPullRequestContributions,
      pullRequestReviewContributionsThisYear:
        selectedCollection.totalPullRequestReviewContributions,
      issueContributionsThisYear: selectedCollection.totalIssueContributions,
      repositoryContributionsThisYear: selectedCollection.totalRepositoryContributions,
      calendar: {
        totalContributions: selectedCollection.contributionCalendar.totalContributions,
        weeks,
      },
      streaks: {
        current: streakResult.current,
        longest: streakResult.longest,
        activeDaysCount: streakResult.activeDaysCount,
        totalDaysTracked: streakResult.totalDaysTracked,
      },
      mostActiveDays: weekdayActivity,
      busiestDay: streakResult.busiestDay,
      monthlyActivity,
      yearlyActivity,
    },
    repositories: repositoryStats,
    languages: languageStats,
    pullRequests: pullRequestStats,
    issues: issueStats,
    recentActivity,
    meta: {
      fetchedAt: now.toISOString(),
      cacheSource: 'live',
      visibility: includePrivate ? 'private' : 'public',
      includesPrivateData: includePrivate,
      rateLimit: finalRateLimit,
      timeWindows: {
        selectedYearRange: selectedRange.label,
        last7DaysRange: `${sevenDaysAgo.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)} (UTC)`,
        last30DaysRange: `${thirtyDaysAgo.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)} (UTC)`,
        allTimeRange: `${createdYear}-01-01 to ${now.toISOString().slice(0, 10)} (UTC)`,
      },
      limitations,
      hasProfileRepo,
      profileRepoUrl: `https://github.com/${viewer.login}/${viewer.login}`,
    },
  };
}
