import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  FileDiff,
  GitPullRequest,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import type { GitHubStatsSnapshot } from '@/types/github';
import type { AuthState } from '@/services/security/auth';
import type { DiffLine } from '@/services/github/profile-readme';
import { GHSTATS_END_MARKER, GHSTATS_START_MARKER } from '@/services/github/profile-readme';

interface Props {
  stats: GitHubStatsSnapshot;
  auth: AuthState | null;
  generatedMarkdown: string;
  onOpenAuthModal: () => void;
  onNotify: (message: string) => void;
}

interface PreviewResponse {
  repoFullName: string;
  repoUrl: string;
  repoExists: boolean;
  defaultBranch: string;
  readmeExists: boolean;
  hadExistingMarkers: boolean;
  hasChanges: boolean;
  addedCount: number;
  removedCount: number;
  diffLines: DiffLine[];
}

interface PublishResponse {
  ok: boolean;
  result: {
    repoFullName: string;
    branchName: string;
    prNumber: number;
    prUrl: string;
    baseBranch: string;
  };
}

export const ProfileReadmeSync: React.FC<Props> = ({
  stats,
  auth,
  generatedMarkdown,
  onOpenAuthModal,
  onNotify,
}) => {
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<PublishResponse['result'] | null>(null);

  const profileRepoName = `${stats.profile.username}/${stats.profile.username}`;
  const profileRepoUrl = `https://github.com/${profileRepoName}`;

  async function handlePreviewDiff() {
    setLoadingPreview(true);
    setPreviewError(null);
    setPublishResult(null);
    setConfirmChecked(false);
    try {
      const res = await fetch('/api/profile-readme/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generatedMarkdown }),
      });
      const json = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) {
        setPreviewError(json.error ?? 'Unable to fetch profile README diff.');
        return;
      }
      setPreview(json);
    } catch {
      setPreviewError('Network error while inspecting profile repository.');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handlePublishPR() {
    if (!confirmChecked) return;
    setPublishing(true);
    setPreviewError(null);
    try {
      const res = await fetch('/api/profile-readme/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          generatedMarkdown,
          confirmPublish: true,
        }),
      });
      const json = (await res.json()) as PublishResponse & { error?: string };
      if (!res.ok || !json.result) {
        setPreviewError(json.error ?? 'Failed to open Pull Request.');
        return;
      }
      setPublishResult(json.result);
      onNotify(`Opened Pull Request #${json.result.prNumber} on ${json.result.repoFullName}`);
    } catch {
      setPreviewError('Network error while creating Pull Request.');
    } finally {
      setPublishing(false);
    }
  }

  async function copyMarkersSnippet() {
    try {
      await navigator.clipboard.writeText(`${GHSTATS_START_MARKER}\n${GHSTATS_END_MARKER}`);
      onNotify('Copied GHStats markers to clipboard');
    } catch {
      onNotify('Failed to copy markers');
    }
  }

  return (
    <div className="space-y-6">
      {/* Educational Guide */}
      <section className="surface-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <h1 className="text-xl font-extrabold tracking-tight">
              GitHub Profile README Integration
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              GitHub displays a special profile README at the top of your profile page whenever you
              have a public repository named exactly after your username:{' '}
              <a
                href={profileRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-400 hover:underline"
              >
                {profileRepoName}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              .
            </p>
          </div>
          <span
            className="rounded-full px-3 py-1 font-mono text-xs font-semibold"
            style={{
              backgroundColor: stats.meta.hasProfileRepo
                ? 'rgba(16, 185, 129, 0.14)'
                : 'rgba(245, 158, 11, 0.14)',
              color: stats.meta.hasProfileRepo ? '#34d399' : '#fbbf24',
            }}
          >
            {stats.meta.hasProfileRepo
              ? `Detected ${profileRepoName}`
              : `${profileRepoName} not found`}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            className="rounded-xl p-4"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-default)',
            }}
          >
            <h2 className="text-sm font-bold text-emerald-400">
              1. Primary Workflow — Copy & Paste (Recommended)
            </h2>
            <ol
              className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              <li>
                Customize your sections and style in the <strong>Markdown Studio</strong> tab.
              </li>
              <li>
                Click <strong>Copy Markdown</strong> or <strong>Download README.md</strong>.
              </li>
              <li>
                Paste the generated block into{' '}
                <code className="font-mono">{profileRepoName}/README.md</code> — everything outside
                the markers stays completely yours.
              </li>
            </ol>
          </div>

          <div
            className="rounded-xl p-4"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-sky-400">2. Safe Marker-Based Updates</h2>
              <button
                type="button"
                onClick={copyMarkersSnippet}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-default)',
                }}
              >
                <Copy className="h-3 w-3" />
                Copy markers
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              GHStats never overwrites your entire profile README. Place these markers anywhere in{' '}
              <code className="font-mono">README.md</code> so future updates only touch the marked
              region:
            </p>
            <pre
              className="mt-2 overflow-x-auto rounded-lg p-2.5 font-mono text-xs text-emerald-300"
              style={{ backgroundColor: '#0b0f17' }}
            >{`${GHSTATS_START_MARKER}\n<!-- Your generated statistics appear here -->\n${GHSTATS_END_MARKER}`}</pre>
          </div>
        </div>
      </section>

      {/* Optional Safe PR Publisher */}
      <section className="surface-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <GitPullRequest className="h-4 w-4 text-emerald-400" />
              Optional: Publish Update via Pull Request
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Inspects <code className="font-mono">{profileRepoName}/README.md</code>, preserves all
              surrounding content, shows a line-by-line diff, and opens a reviewable Pull Request
              instead of committing directly to your default branch.
            </p>
          </div>

          {auth?.canPublishReadme ? (
            <button
              type="button"
              onClick={handlePreviewDiff}
              disabled={loadingPreview}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition-all disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #10b981, #0284c7)' }}
            >
              <FileDiff className="h-4 w-4" />
              {loadingPreview ? 'Fetching live README…' : 'Preview README Diff'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Lock className="h-4 w-4 text-amber-400" />
              Unlock Owner Mode to Preview PR
            </button>
          )}
        </div>

        {previewError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{previewError}</span>
          </div>
        )}

        {publishResult && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-200">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <p className="font-bold text-emerald-300">
                  Pull Request #{publishResult.prNumber} opened on {publishResult.repoFullName}
                </p>
                <p className="font-mono text-[11px] opacity-85">
                  Branch {publishResult.branchName} → {publishResult.baseBranch}
                </p>
              </div>
            </div>
            <a
              href={publishResult.prUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              Review PR on GitHub
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {preview && (
          <div className="mt-5 space-y-4">
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-default)',
              }}
            >
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Target: <code className="font-mono">{preview.repoFullName}/README.md</code> (base:{' '}
                  <code className="font-mono">{preview.defaultBranch}</code>)
                </p>
                <p style={{ color: 'var(--text-secondary)' }}>
                  {preview.hadExistingMarkers
                    ? 'Existing GHSTATS markers found — only content inside markers will be updated.'
                    : 'No GHSTATS markers found yet — block will be appended safely without touching existing text.'}
                </p>
              </div>
              <div className="flex items-center gap-2 font-mono font-semibold">
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-400">
                  +{preview.addedCount}
                </span>
                <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-400">
                  -{preview.removedCount}
                </span>
              </div>
            </div>

            {!preview.hasChanges ? (
              <p className="text-xs text-emerald-400">
                Your live profile README already matches this generated Markdown — no PR needed.
              </p>
            ) : (
              <>
                <div
                  className="max-h-[420px] overflow-auto rounded-xl border font-mono text-xs"
                  style={{ backgroundColor: '#0b0f17', borderColor: 'var(--border-default)' }}
                >
                  {preview.diffLines.map((line, i) => {
                    const bg =
                      line.type === 'added'
                        ? 'rgba(16, 185, 129, 0.14)'
                        : line.type === 'removed'
                          ? 'rgba(244, 63, 94, 0.14)'
                          : 'transparent';
                    const color =
                      line.type === 'added'
                        ? '#6ee7b7'
                        : line.type === 'removed'
                          ? '#fda4af'
                          : '#94a3b8';
                    const prefix =
                      line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
                    return (
                      <div
                        key={i}
                        className="grid grid-cols-[40px_40px_20px_1fr] px-3 py-0.5 whitespace-pre"
                        style={{ backgroundColor: bg, color }}
                      >
                        <span className="select-none text-right text-slate-600">
                          {line.lineNumberOld ?? ''}
                        </span>
                        <span className="select-none text-right text-slate-600">
                          {line.lineNumberNew ?? ''}
                        </span>
                        <span className="select-none text-center font-bold">{prefix}</span>
                        <span>{line.content}</span>
                      </div>
                    );
                  })}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl p-4"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="h-4 w-4 accent-emerald-500"
                    />
                    <span>
                      I have reviewed this diff and confirm creating a Pull Request on{' '}
                      <code className="font-mono">{preview.repoFullName}</code> (will not merge
                      automatically).
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handlePublishPR}
                    disabled={!confirmChecked || publishing}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-all hover:bg-emerald-500 disabled:opacity-45"
                  >
                    <GitPullRequest className="h-4 w-4" />
                    {publishing ? 'Opening Pull Request…' : 'Create Pull Request'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
