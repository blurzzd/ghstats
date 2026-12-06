import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSignedSessionToken,
  evaluateAuthState,
  SESSION_COOKIE_NAME,
  timingSafeEqualStrings,
  verifySignedSessionToken,
} from '@/services/security/auth';
import {
  readmePublishRequestSchema,
  statsQuerySchema,
  svgQuerySchema,
} from '@/services/github/schemas';
import { getOrFetchGitHubStats, type D1LikeDatabase } from '@/services/storage/cache';

describe('Web Crypto security & authentication', () => {
  it('compares secrets in constant time and signs/verifies owner session cookies', async () => {
    expect(await timingSafeEqualStrings('super-secret-123', 'super-secret-123')).toBe(true);
    expect(await timingSafeEqualStrings('super-secret-123', 'super-secret-124')).toBe(false);

    const token = await createSignedSessionToken('my-passphrase');
    expect(await verifySignedSessionToken(token, 'my-passphrase')).toBe(true);
    expect(await verifySignedSessionToken(token, 'wrong-passphrase')).toBe(false);
    expect(await verifySignedSessionToken(`${token}tampered`, 'my-passphrase')).toBe(false);
  });

  it('enforces public-safe mode on production requests unless owner-authenticated', async () => {
    const prodReq = new Request('https://ghstats.example.workers.dev/api/stats');
    const publicAuth = await evaluateAuthState(prodReq, {
      GHSTATS_ACCESS_TOKEN: 'secret-pass',
    });
    expect(publicAuth.isOwner).toBe(false);
    expect(publicAuth.canViewPrivate).toBe(false);
    expect(publicAuth.canPublishReadme).toBe(false);

    const signed = await createSignedSessionToken('secret-pass');
    const authedReq = new Request('https://ghstats.example.workers.dev/api/stats', {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}`,
      },
    });
    const ownerAuth = await evaluateAuthState(authedReq, {
      GHSTATS_ACCESS_TOKEN: 'secret-pass',
    });
    expect(ownerAuth.isOwner).toBe(true);
    expect(ownerAuth.authMode).toBe('owner-cookie');

    const localReq = new Request('http://localhost:4321/api/stats');
    const localAuth = await evaluateAuthState(localReq, {});
    expect(localAuth.isOwner).toBe(true);
    expect(localAuth.authMode).toBe('local-dev');
  });
});

describe('Zod request validation schemas', () => {
  it('validates stats and svg queries and requires explicit confirmPublish=true', () => {
    expect(statsQuerySchema.parse({ year: '2026', includePrivate: 'true' })).toEqual({
      year: 2026,
      includePrivate: true,
      refresh: false,
    });
    expect(svgQuerySchema.parse({ theme: 'light', compact: '1', year: '2026' })).toEqual({
      theme: 'light',
      year: 2026,
      compact: true,
      limit: 6,
    });
    expect(statsQuerySchema.safeParse({ year: '2099' }).success).toBe(false);
    expect(
      readmePublishRequestSchema.safeParse({
        generatedMarkdown: '## Valid Markdown Block',
        confirmPublish: false,
      }).success,
    ).toBe(false);
  });
});

describe('Integration: getOrFetchGitHubStats with mocked GitHub API + D1 cache', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('paginates repositories, filters private repos in public mode, and caches in D1', async () => {
    const store = new Map<string, { payload_json: string; expires_at: string }>();
    const mockDb: D1LikeDatabase = {
      prepare(query: string) {
        return {
          bind(...values: unknown[]) {
            return {
              async first<T>() {
                if (query.includes('SELECT payload_json')) {
                  const key = String(values[0]);
                  return (store.get(key) as T) ?? null;
                }
                return null;
              },
              async run() {
                if (query.includes('INSERT INTO stats_cache')) {
                  store.set(String(values[0]), {
                    payload_json: String(values[4]),
                    expires_at: String(values[6]),
                  });
                }
                return { success: true };
              },
              async all<T>() {
                return { results: [] as T[] };
              },
            };
          },
        };
      },
    };

    let fetchCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        fetchCalls += 1;
        const url = String(input);
        if (url.includes('/events')) {
          return new Response(
            JSON.stringify([
              {
                id: 'ev-1',
                type: 'PushEvent',
                public: true,
                repo: { name: 'blurzzd/ghstats' },
                created_at: '2026-12-06T07:00:00Z',
                payload: { size: 2, commits: [{ message: 'feat: initial commit' }] },
              },
            ]),
            { status: 200 },
          );
        }

        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as {
          query: string;
          variables?: { cursor?: string | null };
        };

        if (parsedBody.query.includes('query ViewerBase')) {
          return new Response(
            JSON.stringify({
              data: {
                rateLimit: {
                  limit: 5000,
                  remaining: 4998,
                  resetAt: '2026-12-06T09:00:00Z',
                  cost: 1,
                },
                viewer: {
                  login: 'blurzzd',
                  name: 'Blurzz',
                  avatarUrl: 'https://avatars.githubusercontent.com/u/153990723',
                  bio: 'Developer',
                  location: null,
                  company: null,
                  websiteUrl: null,
                  twitterUsername: null,
                  url: 'https://github.com/blurzzd',
                  createdAt: '2025-01-01T00:00:00Z',
                  followers: { totalCount: 10 },
                  following: { totalCount: 5 },
                  publicRepos: { totalCount: 2 },
                  allPullRequests: { totalCount: 6 },
                  mergedPullRequests: { totalCount: 5 },
                  openPullRequests: { totalCount: 1 },
                  closedPullRequests: { totalCount: 0 },
                  allIssues: { totalCount: 4 },
                  closedIssues: { totalCount: 3 },
                  openIssues: { totalCount: 1 },
                  last7Days: { totalCommitContributions: 8, restrictedContributionsCount: 0 },
                  last30Days: { totalCommitContributions: 22, restrictedContributionsCount: 0 },
                },
              },
            }),
            { status: 200 },
          );
        }

        if (parsedBody.query.includes('query YearlyContributions')) {
          return new Response(
            JSON.stringify({
              data: {
                viewer: {
                  y2025: {
                    totalCommitContributions: 50,
                    totalPullRequestContributions: 3,
                    totalPullRequestReviewContributions: 1,
                    totalIssueContributions: 2,
                    totalRepositoryContributions: 3,
                    restrictedContributionsCount: 5,
                    contributionCalendar: { totalContributions: 61 },
                  },
                  y2026: {
                    totalCommitContributions: 90,
                    totalPullRequestContributions: 5,
                    totalPullRequestReviewContributions: 2,
                    totalIssueContributions: 2,
                    totalRepositoryContributions: 4,
                    restrictedContributionsCount: 10,
                    contributionCalendar: { totalContributions: 113 },
                  },
                },
              },
            }),
            { status: 200 },
          );
        }

        if (parsedBody.query.includes('query SelectedYearDetail')) {
          const months: Record<string, unknown> = {};
          for (let m = 1; m <= 12; m += 1) {
            months[`m${m}`] = {
              totalCommitContributions: 5,
              totalPullRequestContributions: 1,
              totalIssueContributions: 0,
              contributionCalendar: { totalContributions: 6 },
            };
          }
          return new Response(
            JSON.stringify({
              data: {
                viewer: {
                  profileRepo: { url: 'https://github.com/blurzzd/blurzzd', isPrivate: false },
                  selectedYear: {
                    totalCommitContributions: 90,
                    totalPullRequestContributions: 5,
                    totalPullRequestReviewContributions: 2,
                    totalIssueContributions: 2,
                    totalRepositoryContributions: 4,
                    restrictedContributionsCount: 10,
                    commitContributionsByRepository: [
                      {
                        contributions: { totalCount: 40 },
                        repository: { nameWithOwner: 'blurzzd/ghstats', isPrivate: false },
                      },
                      {
                        contributions: { totalCount: 25 },
                        repository: { nameWithOwner: 'blurzzd/secret-repo', isPrivate: true },
                      },
                    ],
                    contributionCalendar: {
                      totalContributions: 113,
                      weeks: [
                        {
                          firstDay: '2026-12-06',
                          contributionDays: [
                            {
                              date: '2026-12-06',
                              contributionCount: 4,
                              weekday: 0,
                              contributionLevel: 'THIRD_QUARTILE',
                            },
                          ],
                        },
                      ],
                    },
                  },
                  ...months,
                },
              },
            }),
            { status: 200 },
          );
        }

        if (parsedBody.query.includes('query OwnedRepositories')) {
          const isSecondPage = parsedBody.variables?.cursor === 'page-2';
          return new Response(
            JSON.stringify({
              data: {
                viewer: {
                  repositories: {
                    pageInfo: {
                      hasNextPage: !isSecondPage,
                      endCursor: isSecondPage ? null : 'page-2',
                    },
                    nodes: isSecondPage
                      ? [
                          {
                            name: 'secret-repo',
                            nameWithOwner: 'blurzzd/secret-repo',
                            url: 'https://github.com/blurzzd/secret-repo',
                            description: 'Should be excluded in public mode',
                            homepageUrl: null,
                            stargazerCount: 0,
                            forkCount: 0,
                            issues: { totalCount: 0 },
                            isFork: false,
                            isArchived: false,
                            isPrivate: true,
                            createdAt: '2026-03-01T00:00:00Z',
                            updatedAt: '2026-12-01T00:00:00Z',
                            pushedAt: '2026-12-01T00:00:00Z',
                            primaryLanguage: { name: 'Rust', color: '#dea584' },
                            languages: {
                              edges: [{ size: 1000, node: { name: 'Rust', color: '#dea584' } }],
                            },
                            repositoryTopics: { nodes: [] },
                          },
                        ]
                      : [
                          {
                            name: 'ghstats',
                            nameWithOwner: 'blurzzd/ghstats',
                            url: 'https://github.com/blurzzd/ghstats',
                            description: 'Personal GitHub stats',
                            homepageUrl: null,
                            stargazerCount: 15,
                            forkCount: 2,
                            issues: { totalCount: 1 },
                            isFork: false,
                            isArchived: false,
                            isPrivate: false,
                            createdAt: '2026-01-01T00:00:00Z',
                            updatedAt: '2026-12-06T00:00:00Z',
                            pushedAt: '2026-12-06T00:00:00Z',
                            primaryLanguage: { name: 'TypeScript', color: '#3178c6' },
                            languages: {
                              edges: [
                                { size: 9000, node: { name: 'TypeScript', color: '#3178c6' } },
                              ],
                            },
                            repositoryTopics: { nodes: [{ topic: { name: 'cloudflare' } }] },
                          },
                        ],
                  },
                },
              },
            }),
            { status: 200 },
          );
        }

        throw new Error(`Unexpected fetch URL: ${url}`);
      }),
    );

    // First call hits live API and populates D1
    const first = await getOrFetchGitHubStats({
      token: 'fake-token',
      year: 2026,
      includePrivate: false,
      db: mockDb,
    });

    expect(first.meta.cacheSource).toBe('live');
    expect(first.profile.username).toBe('blurzzd');
    expect(first.repositories.totalRepositories).toBe(1); // private repo excluded!
    expect(first.repositories.mostActiveRepositories[0].commitCountInPeriod).toBe(40);
    expect(first.contributions.contributionsThisYear).toBe(103); // 113 - 10 restricted
    expect(first.contributions.restrictedContributionsCount).toBeNull();

    const callsAfterFirst = fetchCalls;

    // Second call returns cached snapshot from D1 with zero additional GitHub API calls
    const second = await getOrFetchGitHubStats({
      token: 'fake-token',
      year: 2026,
      includePrivate: false,
      db: mockDb,
    });
    expect(second.meta.cacheSource).toBe('d1');
    expect(fetchCalls).toBe(callsAfterFirst);
  });
});
