import type { APIRoute } from 'astro';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { svgQuerySchema } from '@/services/github/schemas';
import {
  renderActivityCardSvg,
  renderHeatmapCardSvg,
  renderLanguagesCardSvg,
  renderOverviewCardSvg,
  renderStreakCardSvg,
} from '@/services/markdown/svg-cards';
import { buildSecurityHeaders } from '@/services/security/auth';
import { getOrFetchGitHubStats } from '@/services/storage/cache';

const ALLOWED_CARDS = new Set(['overview', 'heatmap', 'languages', 'streak', 'activity']);

export const GET: APIRoute = async ({ params, url }) => {
  const card = params.card ?? '';
  if (!ALLOWED_CARDS.has(card)) {
    return new Response('Unknown SVG card type', {
      status: 404,
      headers: buildSecurityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
    });
  }

  const { db, secrets } = getWorkerRuntime();
  const token = secrets.GITHUB_TOKEN?.trim();
  if (!token) {
    return new Response('GITHUB_TOKEN is not configured', {
      status: 503,
      headers: buildSecurityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
    });
  }

  const parsed = svgQuerySchema.safeParse({
    theme: url.searchParams.get('theme') ?? 'dark',
    year: url.searchParams.get('year') ?? undefined,
    compact: url.searchParams.get('compact') ?? undefined,
    limit: url.searchParams.get('limit') ?? undefined,
  });

  if (!parsed.success) {
    return new Response('Invalid SVG query parameters', {
      status: 400,
      headers: buildSecurityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
    });
  }

  try {
    // Public SVG endpoints ALWAYS serve strictly public GitHub statistics
    const stats = await getOrFetchGitHubStats({
      token,
      year: parsed.data.year,
      includePrivate: false,
      forceRefresh: false,
      db,
    });

    const opts = {
      theme: parsed.data.theme,
      compact: parsed.data.compact,
      limit: parsed.data.limit,
    };

    let svg = '';
    switch (card) {
      case 'overview':
        svg = renderOverviewCardSvg(stats, opts);
        break;
      case 'heatmap':
        svg = renderHeatmapCardSvg(stats, opts);
        break;
      case 'languages':
        svg = renderLanguagesCardSvg(stats, opts);
        break;
      case 'streak':
        svg = renderStreakCardSvg(stats, opts);
        break;
      case 'activity':
        svg = renderActivityCardSvg(stats, opts);
        break;
    }

    return new Response(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=7200',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'Failed to render SVG card',
        card,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return new Response('Failed to generate SVG card', {
      status: 502,
      headers: buildSecurityHeaders({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    });
  }
};
