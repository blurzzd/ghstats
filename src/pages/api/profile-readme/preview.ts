import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getWorkerRuntime } from '@/services/cloudflare/env';
import { GitHubApiError } from '@/services/github/client';
import {
  fetchProfileReadmeState,
  mergeMarkedReadmeSection,
} from '@/services/github/profile-readme';
import { readmePreviewRequestSchema } from '@/services/github/schemas';
import { buildSecurityHeaders, evaluateAuthState } from '@/services/security/auth';

export const POST: APIRoute = async ({ request }) => {
  const { secrets } = getWorkerRuntime();
  const auth = await evaluateAuthState(request, secrets);

  if (!auth.canPublishReadme) {
    return new Response(
      JSON.stringify({
        error: 'Owner authentication is required to preview profile README sync diffs.',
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

  const parsed = readmePreviewRequestSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: 'Invalid generated Markdown payload.',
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
    const state = await fetchProfileReadmeState(token);
    const merge = mergeMarkedReadmeSection(state.currentContent, parsed.data.generatedMarkdown);

    return new Response(
      JSON.stringify({
        repoFullName: state.repoFullName,
        repoUrl: state.repoUrl,
        repoExists: state.repoExists,
        defaultBranch: state.defaultBranch,
        readmeExists: state.readmeExists,
        hadExistingMarkers: merge.hadExistingMarkers,
        hasChanges: merge.hasChanges,
        addedCount: merge.addedCount,
        removedCount: merge.removedCount,
        diffLines: merge.diffLines,
        mergedContent: merge.mergedContent,
      }),
      {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        }),
      },
    );
  } catch (err) {
    const isGhErr = err instanceof GitHubApiError;
    return new Response(
      JSON.stringify({
        error: isGhErr ? err.message : 'Failed to inspect profile README.',
        code: isGhErr ? err.code : 'PREVIEW_ERROR',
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
