import { Lock, ShieldCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest, setAuthToken } from '../api';
import type { AuthStatus, SessionPrincipal } from '../types';

interface AuthModalProps {
  authStatus: AuthStatus;
  onClose: () => void;
  onAuthenticated: (principal: SessionPrincipal) => void;
}

export function AuthModal({ authStatus, onClose, onAuthenticated }: AuthModalProps) {
  const showClaimMode = !authStatus.adminClaimed && !authStatus.envPasscodeActive;
  const [mode, setMode] = useState<'claim' | 'login'>(showClaimMode ? 'claim' : 'login');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'claim') {
      if (password.length < 8) {
        setError('Admin password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'claim' ? '/api/auth/claim-admin' : '/api/auth/login';
      const result = await apiRequest<{ token: string; principal: SessionPrincipal }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAuthToken(result.token);
      onAuthenticated(result.principal);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-blue-700">
              {mode === 'claim' ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="auth-dialog-title" className="text-base font-semibold text-slate-900">
                {mode === 'claim' ? 'Claim Initial Admin Access' : 'Sign In to Operations Console'}
              </h2>
              <p className="text-xs text-slate-500">
                {mode === 'claim'
                  ? 'Set the first administrator password to authorize mutations.'
                  : 'Authenticate with your Admin, Technician, or Employee account.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showClaimMode && (
          <div className="mt-4 flex rounded-md border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('claim');
                setError(null);
              }}
              className={`flex-1 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'claim' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Claim Admin Setup
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Existing Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="auth-username" className="block text-xs font-medium text-slate-700">
              Username
            </label>
            <input
              id="auth-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'claim' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'claim' ? 'Minimum 8 characters' : 'Enter password'}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          {mode === 'claim' && (
            <div>
              <label htmlFor="auth-confirm" className="block text-xs font-medium text-slate-700">
                Confirm Password
              </label>
              <input
                id="auth-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter admin password"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          )}

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              {submitting
                ? 'Verifying...'
                : mode === 'claim'
                  ? 'Claim Admin & Unlock'
                  : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
