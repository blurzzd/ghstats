import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import type { AuthState } from '@/services/security/auth';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: (auth: AuthState) => void;
}

export const OwnerAuthModal: React.FC<Props> = ({ isOpen, onClose, onUnlocked }) => {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: token }),
      });
      const json = (await res.json()) as { error?: string; auth?: AuthState };
      if (!res.ok || !json.auth) {
        setError(json.error ?? 'Authentication failed.');
        return;
      }
      setToken('');
      onUnlocked(json.auth);
      onClose();
    } catch {
      setError('Network error while verifying access token.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-auth-title"
    >
      <div className="surface-card w-full max-w-md p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 id="owner-auth-title" className="text-base font-bold">
                Unlock Owner Mode
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Required for private metrics, force refresh, and README PRs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="owner-access-token"
              className="mb-1.5 block text-xs font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              GHSTATS_ACCESS_TOKEN
            </label>
            <input
              id="owner-access-token"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Enter your configured access passphrase"
              required
              autoFocus
              className="w-full rounded-lg px-3 py-2 font-mono text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3.5 py-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !token.trim()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? 'Verifying…' : 'Unlock Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
