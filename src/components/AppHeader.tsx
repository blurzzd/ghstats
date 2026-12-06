import React from 'react';
import { ExternalLink, Lock, Moon, RefreshCw, ShieldCheck, Sun, Unlock } from 'lucide-react';
import type { GitHubStatsSnapshot } from '@/types/github';
import type { AuthState } from '@/services/security/auth';

export type AppTab = 'dashboard' | 'markdown' | 'readme-sync';

interface Props {
  stats: GitHubStatsSnapshot | null;
  auth: AuthState | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  selectedYear: number;
  onChangeYear: (year: number) => void;
  includePrivate: boolean;
  onTogglePrivate: () => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export const AppHeader: React.FC<Props> = ({
  stats,
  auth,
  theme,
  onToggleTheme,
  activeTab,
  onSelectTab,
  selectedYear,
  onChangeYear,
  includePrivate,
  onTogglePrivate,
  isRefreshing,
  onRefresh,
  onOpenAuthModal,
  onLogout,
}) => {
  const availableYears = stats?.contributions.availableYears ?? [selectedYear];

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-xl"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 82%, transparent)',
        borderColor: 'var(--border-default)',
      }}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Authenticated Profile */}
          <div className="flex items-center gap-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-sky-500/20 shadow-sm">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                  <rect x="3" y="13" width="4" height="8" rx="1.2" fill="#10b981" />
                  <rect x="10" y="8" width="4" height="13" rx="1.2" fill="#22d3ee" />
                  <rect x="17" y="3" width="4" height="18" rx="1.2" fill="#38bdf8" />
                </svg>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold tracking-tight">GHStats</span>
                  <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 sm:inline-block">
                    Personal Edition
                  </span>
                </div>
                {stats && (
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Updated {formatRelativeTime(stats.meta.fetchedAt)} ·{' '}
                    <span className="font-mono uppercase">{stats.meta.cacheSource}</span>
                  </p>
                )}
              </div>
            </div>

            {stats && (
              <a
                href={stats.profile.profileUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium transition-colors md:flex"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <img
                  src={stats.profile.avatarUrl}
                  alt={stats.profile.username}
                  className="h-5 w-5 rounded-full"
                />
                <span className="font-mono">@{stats.profile.username}</span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            )}
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Year Selector */}
            <label className="sr-only" htmlFor="header-year-select">
              Contribution year
            </label>
            <select
              id="header-year-select"
              value={selectedYear}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="rounded-lg px-2.5 py-1.5 font-mono text-xs font-medium outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {/* Private Scope Toggle (when owner unlocked) */}
            {auth?.canViewPrivate && (
              <button
                type="button"
                onClick={onTogglePrivate}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: includePrivate
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'var(--bg-surface)',
                  border: includePrivate
                    ? '1px solid rgba(16, 185, 129, 0.4)'
                    : '1px solid var(--border-default)',
                  color: includePrivate ? 'var(--accent-emerald)' : 'var(--text-secondary)',
                }}
                title="Toggle private repositories & restricted contributions"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {includePrivate ? 'Private: On' : 'Public Only'}
                </span>
              </button>
            )}

            {/* Owner Auth Status / Unlock */}
            {auth &&
              (auth.isOwner ? (
                auth.authMode === 'owner-cookie' ? (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-secondary)',
                    }}
                    title="Lock owner session"
                  >
                    <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Owner</span>
                  </button>
                ) : (
                  <span
                    className="hidden items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium sm:inline-flex"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--accent-emerald)',
                    }}
                    title={`Authenticated via ${auth.authMode}`}
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    {auth.authMode === 'local-dev' ? 'Local Owner' : 'CF Access'}
                  </span>
                )
              ) : auth.hasAccessTokenConfigured ? (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Unlock Owner</span>
                </button>
              ) : null)}

            {/* Refresh Button */}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-all disabled:opacity-60"
              style={{
                background: 'linear-gradient(135deg, #10b981, #0284c7)',
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Syncing…' : 'Refresh'}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Primary views">
          {(
            [
              { id: 'dashboard', label: 'Analytics Dashboard' },
              { id: 'markdown', label: 'Markdown Studio' },
              { id: 'readme-sync', label: 'Profile README Integration' },
            ] as Array<{ id: AppTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className="relative whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm"
                style={{
                  backgroundColor: active ? 'var(--bg-surface-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                {tab.label}
                {tab.id === 'markdown' && (
                  <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                    MAIN
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
