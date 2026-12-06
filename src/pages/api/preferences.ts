import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { markdownConfigSchema } from '@/services/github/schemas';
import { buildSecurityHeaders, evaluateAuthState } from '@/services/security/auth';
import { getSavedMarkdownPreferences, saveMarkdownPreferences } from '@/services/storage/cache';

export const GET: APIRoute = async () => {
  const { db } = getWorkerRuntime();
  const saved = await getSavedMarkdownPreferences(db);
  return new Response(JSON.stringify({ preferences: saved }), {
    status: 200,
    headers: buildSecurityHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }),
  });
};

export const PUT: APIRoute = async ({ request }) => {
  const { db, secrets } = getWorkerRuntime();
  const auth = await evaluateAuthState(request, secrets);

  if (!auth.isOwner) {
    return new Response(
      JSON.stringify({
        error: 'Owner authentication is required to persist server preferences.',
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload.' }), {
      status: 400,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    });
  }

  const parsed = markdownConfigSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: 'Invalid Markdown configuration.',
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

  const persisted = await saveMarkdownPreferences(db, parsed.data);
  return new Response(JSON.stringify({ ok: true, persisted }), {
    status: 200,
    headers: buildSecurityHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }),
  });
};
