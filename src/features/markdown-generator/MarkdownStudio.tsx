import React, { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Code,
  Copy,
  Download,
  Eye,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
} from 'lucide-react';
import type { GitHubStatsSnapshot } from '@/types/github';
import {
  MARKDOWN_SECTION_CATALOG,
  type BadgeStyle,
  type MarkdownConfig,
  type MarkdownSectionId,
} from '@/types/markdown';
import { generateProfileMarkdown } from '@/services/markdown/generator';
import {
  renderActivityCardSvg,
  renderHeatmapCardSvg,
  renderLanguagesCardSvg,
  renderOverviewCardSvg,
  renderStreakCardSvg,
} from '@/services/markdown/svg-cards';

interface Props {
  stats: GitHubStatsSnapshot;
  config: MarkdownConfig;
  onChangeConfig: (next: MarkdownConfig) => void;
  onChangeYear: (year: number) => void;
  onResetConfig: () => void;
  onRegenerate: () => void;
  onSavePreferences?: () => Promise<void>;
  canSavePreferences: boolean;
  onNotify: (message: string) => void;
}

const SECTION_LABEL_MAP = new Map(MARKDOWN_SECTION_CATALOG.map((item) => [item.id, item]));

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Lightweight deterministic Markdown line syntax highlighter for the left editor pane.
 */
function renderHighlightedMarkdownLine(line: string, index: number): React.ReactNode {
  if (line.startsWith('<!--') && line.endsWith('-->')) {
    return (
      <span key={index} className="text-slate-500 italic">
        {line}
      </span>
    );
  }
  if (/^#{1,6}\s/.test(line)) {
    return (
      <span key={index} className="font-bold text-emerald-400">
        {line}
      </span>
    );
  }
  if (line.startsWith('|')) {
    return (
      <span key={index} className="text-sky-300">
        {line}
      </span>
    );
  }
  if (line.startsWith('> ')) {
    return (
      <span key={index} className="text-amber-300">
        {line}
      </span>
    );
  }
  if (line.startsWith('![') || line.startsWith('[![')) {
    return (
      <span key={index} className="text-violet-300">
        {line}
      </span>
    );
  }
  if (line === '---' || line.startsWith('```')) {
    return (
      <span key={index} className="text-pink-400">
        {line}
      </span>
    );
  }
  return (
    <span key={index} className="text-slate-200">
      {line || ' '}
    </span>
  );
}

export const MarkdownStudio: React.FC<Props> = ({
  stats,
  config,
  onChangeConfig,
  onChangeYear,
  onResetConfig,
  onRegenerate,
  onSavePreferences,
  canSavePreferences,
  onNotify,
}) => {
  const [copiedFull, setCopiedFull] = useState(false);
  const [copiedSectionId, setCopiedSectionId] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [showSectionCopies, setShowSectionCopies] = useState(false);

  const generated = useMemo(() => generateProfileMarkdown(stats, config), [stats, config]);

  // Replace hosted `/api/svg/*.svg` URLs inside the live preview with instant client-rendered SVG data URIs
  // so the user always sees pixel-accurate card previews even before deploying!
  const previewHtml = useMemo(() => {
    const svgOpts = {
      theme: config.theme,
      compact: config.layout === 'compact',
    };
    const inlineSvgMap: Record<string, string> = {
      overview: encodeSvgDataUri(renderOverviewCardSvg(stats, svgOpts)),
      heatmap: encodeSvgDataUri(renderHeatmapCardSvg(stats, svgOpts)),
      languages: encodeSvgDataUri(renderLanguagesCardSvg(stats, svgOpts)),
      streak: encodeSvgDataUri(renderStreakCardSvg(stats, svgOpts)),
      activity: encodeSvgDataUri(renderActivityCardSvg(stats, svgOpts)),
    };

    const previewSource = generated.fullMarkdown.replace(
      /https?:\/\/[^\s)]+\/api\/svg\/(overview|heatmap|languages|streak|activity)\.svg(?:\?[^\s)]*)?/g,
      (_match, cardName: string) => inlineSvgMap[cardName] ?? _match,
    );

    const rawHtml = marked.parse(previewSource, {
      gfm: true,
      breaks: false,
      async: false,
    }) as string;

    if (typeof window === 'undefined') return rawHtml;
    return DOMPurify.sanitize(rawHtml, {
      ADD_ATTR: ['target', 'rel', 'align'],
      ALLOWED_URI_REGEXP:
        /^(?:(?:https?|mailto|data:image\/svg\+xml):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    });
  }, [generated.fullMarkdown, stats, config.theme, config.layout]);

  async function copyText(text: string, label: string, sectionId?: string) {
    try {
      await navigator.clipboard.writeText(text);
      if (sectionId) {
        setCopiedSectionId(sectionId);
        setTimeout(() => setCopiedSectionId(null), 1800);
      } else {
        setCopiedFull(true);
        setTimeout(() => setCopiedFull(false), 2000);
      }
      onNotify(label);
    } catch {
      onNotify('Clipboard write failed — please copy manually from the source panel.');
    }
  }

  function handleDownload() {
    const blob = new Blob([generated.fullMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'README.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Downloaded README.md');
  }

  function toggleSection(id: MarkdownSectionId) {
    onChangeConfig({
      ...config,
      sections: {
        ...config.sections,
        [id]: !config.sections[id],
      },
    });
  }

  function moveSection(id: MarkdownSectionId, direction: -1 | 1) {
    const idx = config.sectionOrder.indexOf(id);
    const target = idx + direction;
    if (idx === -1 || target < 0 || target >= config.sectionOrder.length) return;
    const nextOrder = [...config.sectionOrder];
    const [removed] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, removed);
    onChangeConfig({
      ...config,
      sectionOrder: nextOrder,
    });
  }

  async function handleSavePrefs() {
    if (!onSavePreferences) return;
    setSavingPrefs(true);
    try {
      await onSavePreferences();
    } finally {
      setSavingPrefs(false);
    }
  }

  const lines = generated.fullMarkdown.split('\n');
  const enabledCount = config.sectionOrder.filter((id) => config.sections[id]).length;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <section className="surface-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
            Profile README Markdown Studio
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            Customize sections, order, theme, and badge style — then copy directly into{' '}
            <code
              className="rounded px-1.5 py-0.5 font-mono text-xs"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              {stats.profile.username}/{stats.profile.username}/README.md
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              copyText(generated.fullMarkdown, 'Copied complete Markdown to clipboard!')
            }
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-500/20 transition-all hover:brightness-110"
            style={{ background: 'linear-gradient(135deg, #10b981, #0284c7)' }}
          >
            {copiedFull ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedFull ? 'Copied!' : 'Copy Markdown'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-4 w-4" />
            Download README.md
          </button>

          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-default)',
              color: 'var(--text-secondary)',
            }}
            title="Regenerate from latest GitHub statistics"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </button>

          <button
            type="button"
            onClick={onResetConfig}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          {canSavePreferences && onSavePreferences && (
            <button
              type="button"
              onClick={handleSavePrefs}
              disabled={savingPrefs}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPrefs ? 'Saving…' : 'Save Preset'}
            </button>
          )}
        </div>
      </section>

      {/* Warnings Banner (e.g., localhost SVG notice) */}
      {generated.warnings.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="space-y-1">
            {generated.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Customization Controls Grid */}
      <section className="surface-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Sliders className="h-4 w-4 text-emerald-400" />
            Generator Controls ({enabledCount} of {config.sectionOrder.length} sections active)
          </h2>

          <button
            type="button"
            onClick={() => setShowSectionCopies((v) => !v)}
            className="text-xs font-semibold text-sky-400 hover:underline"
          >
            {showSectionCopies ? 'Hide individual section copy' : 'Copy individual sections'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
          {/* Section Checkboxes + Ordering */}
          <div>
            <p
              className="mb-2.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Sections & Ordering
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {config.sectionOrder.map((sectionId, idx) => {
                const meta = SECTION_LABEL_MAP.get(sectionId);
                if (!meta) return null;
                const checked = config.sections[sectionId];
                return (
                  <div
                    key={sectionId}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2"
                    style={{
                      backgroundColor: checked
                        ? 'var(--bg-surface-elevated)'
                        : 'color-mix(in srgb, var(--bg-canvas) 60%, transparent)',
                      border: checked
                        ? '1px solid var(--border-strong)'
                        : '1px solid var(--border-default)',
                    }}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSection(sectionId)}
                        className="h-4 w-4 rounded accent-emerald-500"
                      />
                      <span
                        className="truncate text-xs font-medium"
                        style={{
                          color: checked ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                        title={meta.description}
                      >
                        {meta.label}
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveSection(sectionId, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${meta.label} up`}
                        className="rounded p-1 opacity-70 hover:opacity-100 disabled:opacity-25"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(sectionId, 1)}
                        disabled={idx === config.sectionOrder.length - 1}
                        aria-label={`Move ${meta.label} down`}
                        className="rounded p-1 opacity-70 hover:opacity-100 disabled:opacity-25"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Appearance & Formatting Options */}
          <div className="space-y-4">
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Style & Layout
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Markdown Theme
                </label>
                <div
                  className="grid grid-cols-2 gap-1 rounded-lg p-1"
                  style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
                >
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, theme: mode })}
                      className="rounded-md py-1.5 text-xs font-semibold capitalize"
                      style={{
                        backgroundColor:
                          config.theme === mode ? 'var(--bg-surface)' : 'transparent',
                        color: config.theme === mode ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Layout Density
                </label>
                <div
                  className="grid grid-cols-2 gap-1 rounded-lg p-1"
                  style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
                >
                  {(['detailed', 'compact'] as const).map((layout) => (
                    <button
                      key={layout}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, layout })}
                      className="rounded-md py-1.5 text-xs font-semibold capitalize"
                      style={{
                        backgroundColor:
                          config.layout === layout ? 'var(--bg-surface)' : 'transparent',
                        color:
                          config.layout === layout ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {layout}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="md-badge-style"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Badge Style
                </label>
                <select
                  id="md-badge-style"
                  value={config.badgeStyle}
                  onChange={(e) =>
                    onChangeConfig({ ...config, badgeStyle: e.target.value as BadgeStyle })
                  }
                  className="w-full rounded-lg px-2.5 py-2 text-xs font-medium outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="for-the-badge">for-the-badge</option>
                  <option value="flat-square">flat-square</option>
                  <option value="flat">flat</option>
                  <option value="plastic">plastic</option>
                  <option value="social">social</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="md-year-select"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Contribution Year
                </label>
                <select
                  id="md-year-select"
                  value={config.selectedYear}
                  onChange={(e) => onChangeYear(Number(e.target.value))}
                  className="w-full rounded-lg px-2.5 py-2 font-mono text-xs font-medium outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {stats.contributions.availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor="md-repo-count" style={{ color: 'var(--text-secondary)' }}>
                  Displayed Repositories
                </label>
                <span className="font-mono font-bold text-emerald-400">{config.repoCount}</span>
              </div>
              <input
                id="md-repo-count"
                type="range"
                min={1}
                max={12}
                value={config.repoCount}
                onChange={(e) => onChangeConfig({ ...config, repoCount: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={config.includeMarkers}
                  onChange={(e) => onChangeConfig({ ...config, includeMarkers: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>Include GHSTATS markers</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={config.includeSvgCharts}
                  onChange={(e) =>
                    onChangeConfig({ ...config, includeSvgCharts: e.target.checked })
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>Embed self-hosted SVG charts</span>
              </label>
            </div>

            {config.includeSvgCharts && (
              <div>
                <label
                  htmlFor="md-base-url"
                  className="mb-1 block text-[11px] font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Hosted GHStats Base URL (HTTPS required for GitHub README image embedding)
                </label>
                <input
                  id="md-base-url"
                  type="url"
                  value={config.siteBaseUrl}
                  onChange={(e) => onChangeConfig({ ...config, siteBaseUrl: e.target.value })}
                  placeholder="https://ghstats.your-subdomain.workers.dev"
                  className="w-full rounded-lg px-2.5 py-1.5 font-mono text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Individual Section Copy Bar */}
        {showSectionCopies && generated.sections.length > 0 && (
          <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border-default)' }}>
            <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Copy Individual Sections
            </p>
            <div className="flex flex-wrap gap-2">
              {generated.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => copyText(sec.markdown, `Copied "${sec.title}" section`, sec.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {copiedSectionId === sec.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 opacity-70" />
                  )}
                  {sec.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Two-Panel Live Studio: LEFT Source | RIGHT GitHub Live Preview */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* LEFT PANEL: Syntax-highlighted Markdown source */}
        <div className="surface-card flex flex-col overflow-hidden">
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <Code className="h-4 w-4 text-emerald-400" />
              <span>Generated Markdown Source</span>
              <span
                className="font-mono text-[11px] font-normal"
                style={{ color: 'var(--text-muted)' }}
              >
                ({lines.length} lines · {generated.fullMarkdown.length.toLocaleString()} chars)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyText(generated.fullMarkdown, 'Copied complete Markdown!')}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
              >
                {copiedFull ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedFull ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-3 w-3" />
                .md
              </button>
            </div>
          </div>

          <div
            className="max-h-[760px] flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed"
            style={{ backgroundColor: '#0b0f17' }}
          >
            <div className="min-w-max">
              {lines.map((line, i) => (
                <div key={i} className="grid grid-cols-[36px_1fr] gap-3 hover:bg-white/5">
                  <span className="select-none text-right text-slate-600">{i + 1}</span>
                  <span className="whitespace-pre">{renderHighlightedMarkdownLine(line, i)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: GitHub-accurate Live Preview */}
        <div className="surface-card flex flex-col overflow-hidden">
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <Eye className="h-4 w-4 text-sky-400" />
              <span>GitHub Live Preview</span>
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                {config.theme} readme
              </span>
            </div>
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {stats.profile.username}/{stats.profile.username}/README.md
            </span>
          </div>

          <div
            data-md-theme={config.theme}
            className="gh-markdown-preview max-h-[760px] flex-1 overflow-auto p-6"
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </div>
      </section>
    </div>
  );
};
