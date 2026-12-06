import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { GitHubApiError } from '@/services/github/client';
import { statsQuerySchema } from '@/services/github/schemas';
import { buildSecurityHeaders, evaluateAuthState } from '@/services/security/auth';
import { getOrFetchGitHubStats } from '@/services/storage/cache';

export const GET: APIRoute = async ({ request, url }) => {
  const { db, secrets } = getWorkerRuntime();
  const auth = await evaluateAuthState(request, secrets);

  const token = secrets.GITHUB_TOKEN?.trim();
  if (!token) {
    return new Response(
      JSON.stringify({
        error: 'GITHUB_TOKEN is not configured on the server.',
        code: 'MISSING_GITHUB_TOKEN',
        hint: 'Run `npm run dev:sync-auth` locally or set `wrangler secret put GITHUB_TOKEN` on Cloudflare Workers.',
      }),
      {
        status: 503,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      },
    );
  }

  const parsed = statsQuerySchema.safeParse({
    year: url.searchParams.get('year') ?? undefined,
    includePrivate: url.searchParams.get('includePrivate') ?? undefined,
    refresh: url.searchParams.get('refresh') ?? undefined,
  });

  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: 'Invalid query parameters.',
        code: 'INVALID_QUERY',
        details: z.flattenError(parsed.error).fieldErrors,
      }),
      {
        status: 400,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      },
    );
  }

  // Enforce strict privacy & rate-limit protection for unauthenticated requests
  const requestedPrivate = parsed.data.includePrivate;
  if (requestedPrivate && !auth.canViewPrivate) {
    return new Response(
      JSON.stringify({
        error:
          'Owner authentication is required to view private GitHub contributions and repositories.',
        code: 'OWNER_AUTH_REQUIRED',
      }),
      {
        status: 403,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      },
    );
  }

  const allowForceRefresh = parsed.data.refresh && auth.isOwner;
  const includePrivate = requestedPrivate && auth.canViewPrivate;

  try {
    const stats = await getOrFetchGitHubStats({
      token,
      year: parsed.data.year,
      includePrivate,
      forceRefresh: allowForceRefresh,
      db,
    });

    const cacheHeader = includePrivate
      ? 'private, no-store'
      : 'public, max-age=300, s-maxage=900, stale-while-revalidate=1800';

    return new Response(
      JSON.stringify({
        stats,
        auth,
        siteUrl: secrets.PUBLIC_SITE_URL?.trim() || url.origin,
      }),
      {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': cacheHeader,
        }),
      },
    );
  } catch (err) {
    const isGhErr = err instanceof GitHubApiError;
    console.error(
      JSON.stringify({
        message: 'Failed to load GitHub statistics',
        code: isGhErr ? err.code : 'INTERNAL_ERROR',
        status: isGhErr ? err.status : 500,
        error: err instanceof Error ? err.message : String(err),
      }),
    );

    return new Response(
      JSON.stringify({
        error: isGhErr ? err.message : 'Unexpected error while collecting GitHub statistics.',
        code: isGhErr ? err.code : 'INTERNAL_ERROR',
        rateLimitResetAt: isGhErr ? err.rateLimitResetAt : null,
      }),
      {
        status: isGhErr ? err.status : 500,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      },
    );
  }
};
