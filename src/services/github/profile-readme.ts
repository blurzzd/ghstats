import { GitHubApiError, verifyAuthenticatedLogin } from '@/services/github/client';

export const GHSTATS_START_MARKER = '<!-- GHSTATS:START -->';
export const GHSTATS_END_MARKER = '<!-- GHSTATS:END -->';

const USER_AGENT = 'GHStats-Personal-Analytics/1.0 (+https://github.com)';

export interface DiffLine {
  type: 'context' | 'added' | 'removed';
  lineNumberOld: number | null;
  lineNumberNew: number | null;
  content: string;
}

export interface ReadmeMergeResult {
  mergedContent: string;
  hadExistingMarkers: boolean;
  hasChanges: boolean;
  diffLines: DiffLine[];
  addedCount: number;
  removedCount: number;
}

/**
 * Safely merges generated Markdown between explicit GHSTATS markers while preserving
 * 100% of user-authored content outside the markers.
 */
export function mergeMarkedReadmeSection(
  existingReadme: string,
  generatedSection: string,
): ReadmeMergeResult {
  const normalizedExisting = existingReadme.replace(/\r\n/g, '\n');
  const trimmedGenerated = generatedSection
    .replace(/\r\n/g, '\n')
    .replace(new RegExp(`^${escapeRegExp(GHSTATS_START_MARKER)}\\s*`), '')
    .replace(new RegExp(`\\s*${escapeRegExp(GHSTATS_END_MARKER)}$`), '')
    .trim();

  const wrappedBlock = `${GHSTATS_START_MARKER}\n${trimmedGenerated}\n${GHSTATS_END_MARKER}`;

  const startIdx = normalizedExisting.indexOf(GHSTATS_START_MARKER);
  const endIdx = normalizedExisting.indexOf(GHSTATS_END_MARKER);

  let mergedContent: string;
  let hadExistingMarkers = false;

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    hadExistingMarkers = true;
    const before = normalizedExisting.slice(0, startIdx);
    const after = normalizedExisting.slice(endIdx + GHSTATS_END_MARKER.length);
    mergedContent = `${before}${wrappedBlock}${after}`;
  } else if (normalizedExisting.trim().length === 0) {
    mergedContent = `${wrappedBlock}\n`;
  } else {
    const separator = normalizedExisting.endsWith('\n\n')
      ? ''
      : normalizedExisting.endsWith('\n')
        ? '\n'
        : '\n\n';
    mergedContent = `${normalizedExisting}${separator}${wrappedBlock}\n`;
  }

  const diffLines = computeLineDiff(normalizedExisting, mergedContent);
  const addedCount = diffLines.filter((d) => d.type === 'added').length;
  const removedCount = diffLines.filter((d) => d.type === 'removed').length;

  return {
    mergedContent,
    hadExistingMarkers,
    hasChanges: normalizedExisting !== mergedContent,
    diffLines,
    addedCount,
    removedCount,
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Produces a clean LCS-based line diff for previewing README updates before publishing.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = oldText.length === 0 ? [] : oldText.split('\n');
  const newLines = newText.length === 0 ? [] : newText.split('\n');

  // Guard against huge files for O(N*M) DP; fall back to prefix/suffix diff if very large
  const maxMatrixCells = 160_000;
  if (oldLines.length * newLines.length > maxMatrixCells) {
    return computeTrimmedDiff(oldLines, newLines);
  }

  const m = oldLines.length;
  const n = newLines.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      result.push({
        type: 'context',
        lineNumberOld: i + 1,
        lineNumberNew: j + 1,
        content: oldLines[i],
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({
        type: 'removed',
        lineNumberOld: i + 1,
        lineNumberNew: null,
        content: oldLines[i],
      });
      i += 1;
    } else {
      result.push({
        type: 'added',
        lineNumberOld: null,
        lineNumberNew: j + 1,
        content: newLines[j],
      });
      j += 1;
    }
  }

  while (i < m) {
    result.push({
      type: 'removed',
      lineNumberOld: i + 1,
      lineNumberNew: null,
      content: oldLines[i],
    });
    i += 1;
  }

  while (j < n) {
    result.push({
      type: 'added',
      lineNumberOld: null,
      lineNumberNew: j + 1,
      content: newLines[j],
    });
    j += 1;
  }

  return result;
}

function computeTrimmedDiff(oldLines: string[], newLines: string[]): DiffLine[] {
  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const result: DiffLine[] = [];
  for (let i = 0; i < prefix; i += 1) {
    result.push({
      type: 'context',
      lineNumberOld: i + 1,
      lineNumberNew: i + 1,
      content: oldLines[i],
    });
  }
  for (let i = prefix; i < oldLines.length - suffix; i += 1) {
    result.push({
      type: 'removed',
      lineNumberOld: i + 1,
      lineNumberNew: null,
      content: oldLines[i],
    });
  }
  for (let j = prefix; j < newLines.length - suffix; j += 1) {
    result.push({ type: 'added', lineNumberOld: null, lineNumberNew: j + 1, content: newLines[j] });
  }
  for (let k = 0; k < suffix; k += 1) {
    const oldIdx = oldLines.length - suffix + k;
    const newIdx = newLines.length - suffix + k;
    result.push({
      type: 'context',
      lineNumberOld: oldIdx + 1,
      lineNumberNew: newIdx + 1,
      content: oldLines[oldIdx],
    });
  }
  return result;
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

export interface ProfileReadmeState {
  login: string;
  repoFullName: string;
  repoUrl: string;
  repoExists: boolean;
  defaultBranch: string;
  readmeExists: boolean;
  readmeSha: string | null;
  currentContent: string;
}

export async function fetchProfileReadmeState(token: string): Promise<ProfileReadmeState> {
  const { login } = await verifyAuthenticatedLogin(token);
  const repoFullName = `${login}/${login}`;
  const repoUrl = `https://github.com/${repoFullName}`;

  const headers = {
    Authorization: `Bearer ${token}`,
    'User-Agent': USER_AGENT,
    Accept: 'application/vnd.github+json',
  };

  const repoRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(login)}/${encodeURIComponent(login)}`,
    {
      headers,
    },
  );

  if (repoRes.status === 404) {
    return {
      login,
      repoFullName,
      repoUrl,
      repoExists: false,
      defaultBranch: 'main',
      readmeExists: false,
      readmeSha: null,
      currentContent: '',
    };
  }

  if (!repoRes.ok) {
    throw new GitHubApiError(
      `Failed to inspect profile repository ${repoFullName} (HTTP ${repoRes.status}).`,
      repoRes.status,
      'PROFILE_REPO_FETCH_FAILED',
    );
  }

  const repoJson = (await repoRes.json()) as { default_branch: string };
  const defaultBranch = repoJson.default_branch || 'main';

  const readmeRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(login)}/${encodeURIComponent(login)}/contents/README.md?ref=${encodeURIComponent(defaultBranch)}`,
    { headers },
  );

  if (readmeRes.status === 404) {
    return {
      login,
      repoFullName,
      repoUrl,
      repoExists: true,
      defaultBranch,
      readmeExists: false,
      readmeSha: null,
      currentContent: '',
    };
  }

  if (!readmeRes.ok) {
    throw new GitHubApiError(
      `Failed to read ${repoFullName}/README.md (HTTP ${readmeRes.status}).`,
      readmeRes.status,
      'PROFILE_README_FETCH_FAILED',
    );
  }

  const readmeJson = (await readmeRes.json()) as { sha: string; content: string };
  return {
    login,
    repoFullName,
    repoUrl,
    repoExists: true,
    defaultBranch,
    readmeExists: true,
    readmeSha: readmeJson.sha,
    currentContent: decodeBase64Utf8(readmeJson.content),
  };
}

export interface PublishPullRequestResult {
  repoFullName: string;
  branchName: string;
  prNumber: number;
  prUrl: string;
  baseBranch: string;
}

/**
 * Publishes an updated profile README section safely via a Pull Request.
 * Never directly commits to the default branch.
 */
export async function publishProfileReadmeViaPR(options: {
  token: string;
  generatedMarkdown: string;
  prTitle?: string;
  commitMessage?: string;
}): Promise<PublishPullRequestResult> {
  const state = await fetchProfileReadmeState(options.token);
  if (!state.repoExists) {
    throw new GitHubApiError(
      `Profile repository ${state.repoFullName} does not exist yet. Create a public repository named "${state.login}" on GitHub first.`,
      404,
      'PROFILE_REPO_MISSING',
    );
  }

  const merged = mergeMarkedReadmeSection(state.currentContent, options.generatedMarkdown);
  if (!merged.hasChanges) {
    throw new GitHubApiError(
      'Your profile README already matches the generated GHStats section — no changes to publish.',
      409,
      'NO_README_CHANGES',
    );
  }

  const headers = {
    Authorization: `Bearer ${options.token}`,
    'User-Agent': USER_AGENT,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  const repoApiBase = `https://api.github.com/repos/${encodeURIComponent(state.login)}/${encodeURIComponent(state.login)}`;

  // 1. Resolve HEAD commit SHA of default branch
  const refRes = await fetch(
    `${repoApiBase}/git/ref/heads/${encodeURIComponent(state.defaultBranch)}`,
    {
      headers,
    },
  );
  if (!refRes.ok) {
    throw new GitHubApiError(
      `Could not read branch ref heads/${state.defaultBranch} (HTTP ${refRes.status}).`,
      refRes.status,
      'REF_READ_FAILED',
    );
  }
  const refJson = (await refRes.json()) as { object: { sha: string } };
  const baseSha = refJson.object.sha;

  // 2. Create a dedicated feature branch
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const branchName = `ghstats/update-readme-${stamp}`;
  const createBranchRes = await fetch(`${repoApiBase}/git/refs`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    }),
  });
  if (!createBranchRes.ok) {
    throw new GitHubApiError(
      `Could not create branch ${branchName} (HTTP ${createBranchRes.status}). Ensure your token has repo write permissions.`,
      createBranchRes.status,
      'BRANCH_CREATE_FAILED',
    );
  }

  // 3. Commit updated README.md to the feature branch (preserving outside markers)
  const commitMessage =
    options.commitMessage ?? 'chore(readme): update GitHub statistics via GHStats';
  const putContentBody: Record<string, unknown> = {
    message: commitMessage,
    content: encodeBase64Utf8(merged.mergedContent),
    branch: branchName,
  };
  if (state.readmeSha) {
    putContentBody.sha = state.readmeSha;
  }

  const putRes = await fetch(`${repoApiBase}/contents/README.md`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(putContentBody),
  });
  if (!putRes.ok) {
    throw new GitHubApiError(
      `Failed to commit README.md update to branch ${branchName} (HTTP ${putRes.status}).`,
      putRes.status,
      'CONTENT_UPDATE_FAILED',
    );
  }

  // 4. Open Pull Request against default branch
  const prTitle = options.prTitle ?? 'Update GitHub Profile Statistics (GHStats)';
  const prBody = [
    '## Automated Profile Statistics Update',
    '',
    'Generated by **GHStats**.',
    '',
    `- **Markers preserved**: \`${GHSTATS_START_MARKER}\` ... \`${GHSTATS_END_MARKER}\``,
    `- **Diff summary**: +${merged.addedCount} / -${merged.removedCount} lines`,
    `- **Existing content outside markers**: ${merged.hadExistingMarkers ? 'Preserved untouched' : 'Preserved (GHStats block appended safely)'}`,
    '',
    'Please review the diff carefully before merging into your profile README.',
  ].join('\n');

  const prRes = await fetch(`${repoApiBase}/pulls`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: prTitle,
      head: branchName,
      base: state.defaultBranch,
      body: prBody,
    }),
  });

  if (!prRes.ok) {
    throw new GitHubApiError(
      `Committed branch ${branchName}, but failed to open Pull Request (HTTP ${prRes.status}).`,
      prRes.status,
      'PR_CREATE_FAILED',
    );
  }

  const prJson = (await prRes.json()) as { number: number; html_url: string };
  return {
    repoFullName: state.repoFullName,
    branchName,
    prNumber: prJson.number,
    prUrl: prJson.html_url,
    baseBranch: state.defaultBranch,
  };
}
