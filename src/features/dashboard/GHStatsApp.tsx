import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { GitHubStatsSnapshot } from '@/types/github';
import { createDefaultMarkdownConfig, type MarkdownConfig } from '@/types/markdown';
import type { AuthState } from '@/services/security/auth';
import { generateProfileMarkdown } from '@/services/markdown/generator';
import { AppHeader, type AppTab } from '@/components/AppHeader';
import { OwnerAuthModal } from '@/components/OwnerAuthModal';
import { DashboardOverview } from '@/features/dashboard/DashboardOverview';
import { MarkdownStudio } from '@/features/markdown-generator/MarkdownStudio';
import { ProfileReadmeSync } from '@/features/github-integration/ProfileReadmeSync';

const LOCAL_CONFIG_STORAGE_KEY = 'ghstats-markdown-config-v1';

interface StatsApiResponse {
  stats: GitHubStatsSnapshot;
  auth: AuthState;
  siteUrl: string;
}

export const GHStatsApp: React.FC<{ initialSiteUrl?: string }> = ({ initialSiteUrl = '' }) => {
  const currentYear = new Date().getUTCFullYear();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [includePrivate, setIncludePrivate] = useState<boolean>(false);

  const [stats, setStats] = useState<GitHubStatsSnapshot | null>(null);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [siteUrl, setSiteUrl] = useState<string>(initialSiteUrl);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const [mdConfig, setMdConfig] = useState<MarkdownConfig>(() =>
    createDefaultMarkdownConfig(currentYear, initialSiteUrl),
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Sync theme with <html data-theme>
  useEffect(() => {
    try {
      const stored = localStorage.getItem('ghstats-theme');
      const initial = stored === 'light' || stored === 'dark' ? stored : 'dark';
      setTheme(initial);
      document.documentElement.setAttribute('data-theme', initial);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem('ghstats-theme', next);
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  // Load saved Markdown preferences (D1 first, fallback localStorage)
  useEffect(() => {
    let cancelled = false;
    async function hydratePrefs() {
      try {
        const res = await fetch('/api/preferences');
        if (res.ok) {
          const json = (await res.json()) as { preferences: MarkdownConfig | null };
          if (!cancelled && json.preferences) {
            setMdConfig((prev) => ({
              ...prev,
              ...json.preferences,
              siteBaseUrl: json.preferences?.siteBaseUrl || prev.siteBaseUrl,
            }));
            return;
          }
        }
      } catch {
        // Fallback to localStorage
      }
      try {
        const raw = localStorage.getItem(LOCAL_CONFIG_STORAGE_KEY);
        if (!cancelled && raw) {
          const parsed = JSON.parse(raw) as Partial<MarkdownConfig>;
          setMdConfig((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // ignore invalid localStorage
      }
    }
    hydratePrefs();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateMdConfig = useCallback((next: MarkdownConfig) => {
    setMdConfig(next);
    try {
      localStorage.setItem(LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const loadStats = useCallback(
    async (opts: { year: number; includePrivate: boolean; forceRefresh?: boolean }) => {
      const isInitial = !stats;
      if (isInitial) setLoading(true);
      setRefreshing(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          year: String(opts.year),
          includePrivate: opts.includePrivate ? 'true' : 'false',
        });
        if (opts.forceRefresh) {
          params.set('refresh', 'true');
        }

        const res = await fetch(`/api/stats?${params.toString()}`);
        const json = (await res.json()) as Partial<StatsApiResponse> & {
          error?: string;
          hint?: string;
        };

        if (!res.ok || !json.stats) {
          setError({
            message: json.error ?? `Failed to load GitHub statistics (HTTP ${res.status}).`,
            hint: json.hint,
          });
          return;
        }

        setStats(json.stats);
        if (json.auth) setAuth(json.auth);
        const resolvedUrl = json.siteUrl || window.location.origin;
        setSiteUrl(resolvedUrl);

        setMdConfig((prev) => ({
          ...prev,
          selectedYear: json.stats!.contributions.selectedYear,
          siteBaseUrl: prev.siteBaseUrl || resolvedUrl,
        }));

        if (opts.forceRefresh) {
          showToast('Refreshed live GitHub statistics!');
        }
      } catch {
        setError({
          message: 'Network error while contacting GHStats API.',
          hint: 'Verify your connection or click Retry.',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [stats, showToast],
  );

  useEffect(() => {
    loadStats({ year: selectedYear, includePrivate });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, includePrivate]);

  const handleResetConfig = useCallback(() => {
    const fresh = createDefaultMarkdownConfig(selectedYear, siteUrl || window.location.origin);
    updateMdConfig(fresh);
    showToast('Reset Markdown generator customization to defaults');
  }, [selectedYear, siteUrl, updateMdConfig, showToast]);

  const handleSavePreferences = useCallback(async () => {
    try {
      const res = await fetch('/api/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mdConfig),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        showToast(json.error ?? 'Failed to save preset to Cloudflare D1');
        return;
      }
      showToast('Saved Markdown preset to Cloudflare D1!');
    } catch {
      showToast('Failed to save preset');
    }
  }, [mdConfig, showToast]);

  const handleLogout = useCallback(async () => {
    await fetch('/api/session', { method: 'DELETE' });
    setIncludePrivate(false);
    setAuth((prev) =>
      prev
        ? {
            ...prev,
            isOwner: false,
            authMode: 'public',
            canPublishReadme: false,
            canViewPrivate: false,
          }
        : null,
    );
    showToast('Locked owner session');
  }, [showToast]);

  const generatedForSync = useMemo(() => {
    if (!stats) return '';
    return generateProfileMarkdown(stats, mdConfig).fullMarkdown;
  }, [stats, mdConfig]);

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader
        stats={stats}
        auth={auth}
        theme={theme}
        onToggleTheme={toggleTheme}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedYear={selectedYear}
        onChangeYear={setSelectedYear}
        includePrivate={includePrivate}
        onTogglePrivate={() => setIncludePrivate((v) => !v)}
        isRefreshing={refreshing}
        onRefresh={() => loadStats({ year: selectedYear, includePrivate, forceRefresh: true })}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold text-rose-300">{error.message}</p>
                {error.hint && <p className="mt-1 text-xs opacity-85">{error.hint}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadStats({ year: selectedYear, includePrivate, forceRefresh: true })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {loading && !stats ? (
          <div className="space-y-6 animate-pulse">
            <div className="surface-card h-32 p-6" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="surface-card h-32 p-5" />
              ))}
            </div>
            <div className="surface-card h-64 p-5" />
          </div>
        ) : stats ? (
          <>
            {activeTab === 'dashboard' && (
              <DashboardOverview
                stats={stats}
                onSelectYear={setSelectedYear}
                onOpenMarkdownStudio={() => setActiveTab('markdown')}
              />
            )}

            {activeTab === 'markdown' && (
              <MarkdownStudio
                stats={stats}
                config={mdConfig}
                onChangeConfig={updateMdConfig}
                onChangeYear={setSelectedYear}
                onResetConfig={handleResetConfig}
                onRegenerate={() =>
                  loadStats({ year: selectedYear, includePrivate, forceRefresh: true })
                }
                onSavePreferences={handleSavePreferences}
                canSavePreferences={Boolean(auth?.isOwner)}
                onNotify={showToast}
              />
            )}

            {activeTab === 'readme-sync' && (
              <ProfileReadmeSync
                stats={stats}
                auth={auth}
                generatedMarkdown={generatedForSync}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onNotify={showToast}
              />
            )}
          </>
        ) : null}
      </main>

      <footer
        className="mt-10 border-t py-5 text-center text-xs"
        style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <span>GHStats · Personal GitHub Analytics & Profile README Studio</span>
          <span>Deployed on Cloudflare Workers + D1 · Live GitHub GraphQL & REST APIs</span>
        </div>
      </footer>

      <OwnerAuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onUnlocked={(nextAuth) => {
          setAuth(nextAuth);
          showToast('Owner mode unlocked!');
        }}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-emerald-300 shadow-2xl backdrop-blur"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};
