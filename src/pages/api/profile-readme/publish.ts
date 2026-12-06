import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { GitHubApiError } from '@/services/github/client';
import { publishProfileReadmeViaPR } from '@/services/github/profile-readme';
import { readmePublishRequestSchema } from '@/services/github/schemas';
import { buildSecurityHeaders, evaluateAuthState } from '@/services/security/auth';
import { logReadmePublish } from '@/services/storage/cache';

export const POST: APIRoute = async ({ request }) => {
  const { db, secrets } = getWorkerRuntime();
  const auth = await evaluateAuthState(request, secrets);

  if (!auth.canPublishReadme) {
    return new Response(
      JSON.stringify({
        error: 'Owner authentication is required to open a Profile README Pull Request.',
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

  const token = secrets.GITHUB_TOKEN?.trim();
  if (!token) {
    return new Response(JSON.stringify({ error: 'GITHUB_TOKEN is not configured.' }), {
      status: 503,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    });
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

  const parsed = readmePublishRequestSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: 'Explicit confirmation and valid generated Markdown are required before publishing.',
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

  try {
    const result = await publishProfileReadmeViaPR({
      token,
      generatedMarkdown: parsed.data.generatedMarkdown,
      prTitle: parsed.data.prTitle,
      commitMessage: parsed.data.commitMessage,
    });

    await logReadmePublish(db, {
      githubLogin: result.repoFullName.split('/')[0],
      targetRepo: result.repoFullName,
      branchName: result.branchName,
      prUrl: result.prUrl,
      prNumber: result.prNumber,
    });

    return new Response(JSON.stringify({ ok: true, result }), {
      status: 201,
      headers: buildSecurityHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }),
    });
  } catch (err) {
    const isGhErr = err instanceof GitHubApiError;
    console.error(
      JSON.stringify({
        message: 'Failed to publish profile README PR',
        code: isGhErr ? err.code : 'PUBLISH_ERROR',
        error: err instanceof Error ? err.message : String(err),
      }),
    );

    return new Response(
      JSON.stringify({
        error: isGhErr ? err.message : 'Failed to create Pull Request for profile README.',
        code: isGhErr ? err.code : 'PUBLISH_ERROR',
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
