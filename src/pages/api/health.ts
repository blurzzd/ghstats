import type { APIRoute } from 'astro';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { buildSecurityHeaders, evaluateAuthState } from '@/services/security/auth';

export const GET: APIRoute = async ({ request }) => {
  const { db, secrets } = getWorkerRuntime();
  const auth = await evaluateAuthState(request, secrets);

  let d1Healthy = false;
  if (db) {
    try {
      await db.prepare('SELECT 1 AS ok').bind().first();
      d1Healthy = true;
    } catch {
      d1Healthy = false;
    }
  }

  return new Response(
    JSON.stringify({
      status: 'ok',
      service: 'ghstats',
      timestamp: new Date().toISOString(),
      githubConfigured: Boolean(secrets.GITHUB_TOKEN?.trim()),
      databaseConnected: d1Healthy,
      authMode: auth.authMode,
    }),
    {
      status: 200,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    },
  );
};
