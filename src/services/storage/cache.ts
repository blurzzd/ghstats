import type { GitHubStatsSnapshot } from '@/types/github';
import type { MarkdownConfig } from '@/types/markdown';
import { fetchGitHubStats } from '@/services/github/client';

const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

export interface D1LikeDatabase {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<unknown>;
      all<T = unknown>(): Promise<{ results: T[] }>;
    };
  };
}

export interface StatsCacheOptions {
  token: string;
  year?: number;
  includePrivate: boolean;
  forceRefresh?: boolean;
  db?: D1LikeDatabase | null;
  ttlMs?: number;
}

function buildCacheKey(year: number | undefined, includePrivate: boolean): string {
  const yearKey = year ? String(year) : 'current';
  const visibility = includePrivate ? 'private' : 'public';
  return `ghstats:v1:${yearKey}:${visibility}`;
}

export async function getOrFetchGitHubStats(
  options: StatsCacheOptions,
): Promise<GitHubStatsSnapshot> {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const cacheKey = buildCacheKey(options.year, options.includePrivate);
  const nowIso = new Date().toISOString();

  // 1. Check D1 cache if available and not forcing refresh
  if (options.db && !options.forceRefresh) {
    try {
      const row = await options.db
        .prepare('SELECT payload_json, expires_at FROM stats_cache WHERE cache_key = ?1 LIMIT 1')
        .bind(cacheKey)
        .first<{ payload_json: string; expires_at: string }>();

      if (row && row.expires_at > nowIso) {
        const parsed = JSON.parse(row.payload_json) as GitHubStatsSnapshot;
        return {
          ...parsed,
          meta: {
            ...parsed.meta,
            cacheSource: 'd1',
          },
        };
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          message: 'D1 cache read failed; falling back to live GitHub API',
          cacheKey,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  // 2. Fetch live data from GitHub GraphQL + REST APIs
  const liveSnapshot = await fetchGitHubStats({
    token: options.token,
    year: options.year,
    includePrivate: options.includePrivate,
  });

  // 3. Persist snapshot into D1 cache
  if (options.db) {
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    try {
      await options.db
        .prepare(
          `INSERT INTO stats_cache (cache_key, github_login, year, visibility, payload_json, fetched_at, expires_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
           ON CONFLICT(cache_key) DO UPDATE SET
             github_login = excluded.github_login,
             year = excluded.year,
             visibility = excluded.visibility,
             payload_json = excluded.payload_json,
             fetched_at = excluded.fetched_at,
             expires_at = excluded.expires_at`,
        )
        .bind(
          cacheKey,
          liveSnapshot.profile.username,
          liveSnapshot.contributions.selectedYear,
          liveSnapshot.meta.visibility,
          JSON.stringify(liveSnapshot),
          liveSnapshot.meta.fetchedAt,
          expiresAt,
        )
        .run();
    } catch (err) {
      console.error(
        JSON.stringify({
          message: 'D1 cache write failed',
          cacheKey,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  return liveSnapshot;
}

export async function getSavedMarkdownPreferences(
  db: D1LikeDatabase | null | undefined,
): Promise<MarkdownConfig | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare('SELECT config_json FROM user_preferences WHERE pref_key = ?1 LIMIT 1')
      .bind('markdown_config')
      .first<{ config_json: string }>();
    if (!row) return null;
    return JSON.parse(row.config_json) as MarkdownConfig;
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'Failed to load markdown preferences from D1',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  }
}

export async function saveMarkdownPreferences(
  db: D1LikeDatabase | null | undefined,
  config: MarkdownConfig,
): Promise<boolean> {
  if (!db) return false;
  try {
    await db
      .prepare(
        `INSERT INTO user_preferences (pref_key, config_json, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(pref_key) DO UPDATE SET
           config_json = excluded.config_json,
           updated_at = excluded.updated_at`,
      )
      .bind('markdown_config', JSON.stringify(config), new Date().toISOString())
      .run();
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'Failed to save markdown preferences to D1',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return false;
  }
}

export async function logReadmePublish(
  db: D1LikeDatabase | null | undefined,
  entry: {
    githubLogin: string;
    targetRepo: string;
    branchName: string;
    prUrl: string;
    prNumber: number;
  },
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare(
        `INSERT INTO readme_publish_log (github_login, target_repo, branch_name, pr_url, pr_number, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
      )
      .bind(
        entry.githubLogin,
        entry.targetRepo,
        entry.branchName,
        entry.prUrl,
        entry.prNumber,
        new Date().toISOString(),
      )
      .run();
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'Failed to log README publish event in D1',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}
