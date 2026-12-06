import type { APIRoute } from 'astro';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { sessionLoginSchema } from '@/services/github/schemas';
import {
  buildClearSessionCookieHeader,
  buildSecurityHeaders,
  buildSessionSetCookieHeader,
  createSignedSessionToken,
  evaluateAuthState,
  timingSafeEqualStrings,
} from '@/services/security/auth';

export const GET: APIRoute = async ({ request }) => {
  const { secrets } = getWorkerRuntime();
  const auth = await evaluateAuthState(request, secrets);
  return new Response(JSON.stringify({ auth }), {
    status: 200,
    headers: buildSecurityHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }),
  });
};

export const POST: APIRoute = async ({ request }) => {
  const { secrets } = getWorkerRuntime();
  const configuredToken = secrets.GHSTATS_ACCESS_TOKEN?.trim();

  if (!configuredToken) {
    return new Response(
      JSON.stringify({
        error: 'GHSTATS_ACCESS_TOKEN is not configured on this deployment.',
        code: 'ACCESS_TOKEN_NOT_CONFIGURED',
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    });
  }

  const parsed = sessionLoginSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Access token is required.' }), {
      status: 400,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    });
  }

  const matches = await timingSafeEqualStrings(parsed.data.accessToken.trim(), configuredToken);
  if (!matches) {
    return new Response(
      JSON.stringify({
        error: 'Invalid access token.',
        code: 'INVALID_ACCESS_TOKEN',
      }),
      {
        status: 401,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      },
    );
  }

  const sessionToken = await createSignedSessionToken(configuredToken);
  const setCookie = buildSessionSetCookieHeader(sessionToken, request);

  return new Response(
    JSON.stringify({
      ok: true,
      auth: {
        isOwner: true,
        authMode: 'owner-cookie',
        hasAccessTokenConfigured: true,
        canPublishReadme: true,
        canViewPrivate: true,
      },
    }),
    {
      status: 200,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Set-Cookie': setCookie,
      }),
    },
  );
};

export const DELETE: APIRoute = async ({ request }) => {
  const clearCookie = buildClearSessionCookieHeader(request);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: buildSecurityHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Set-Cookie': clearCookie,
    }),
  });
};
