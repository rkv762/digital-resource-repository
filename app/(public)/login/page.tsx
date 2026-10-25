'use client';

import { FormEvent, useEffect, useState } from 'react';

// Single sign-in form for all four login types (FR-2.1). FR-2.8 MFA step
// appears inline once the password step succeeds for a privileged login.
function getOrCreateDeviceId(): string {
  const key = 'drr_device_id';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    window.localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

// "Remember me" only remembers the Login ID for next time (prefilled from
// localStorage below) — it deliberately does NOT extend the session/token
// lifetime itself. FR-1.7's 12-hour absolute session cap (lib/session.ts's
// SESSION_TTL_SECONDS) is a deliberate security requirement, not an
// oversight to "fix" via a long-lived cookie just because a checkbox says
// "remember me".
const REMEMBERED_LOGIN_ID_KEY = 'drr_remembered_login_id';

export default function LoginPage() {
  const [deviceId, setDeviceId] = useState('');
  const [form, setForm] = useState({ userId: '', password: '' });
  const [rememberMe, setRememberMe] = useState(false);
  const [mfa, setMfa] = useState<{ challengeId: string; code: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDeviceId(getOrCreateDeviceId());
    try {
      const remembered = window.localStorage.getItem(REMEMBERED_LOGIN_ID_KEY);
      if (remembered) {
        setForm((f) => ({ ...f, userId: remembered }));
        setRememberMe(true);
      }
    } catch {
      // localStorage unavailable (private browsing, blocked) — not fatal.
    }
  }, []);

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, deviceId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      try {
        if (rememberMe) window.localStorage.setItem(REMEMBERED_LOGIN_ID_KEY, form.userId);
        else window.localStorage.removeItem(REMEMBERED_LOGIN_ID_KEY);
      } catch {
        // Not fatal — "remember me" is a convenience, not a requirement.
      }
    }
    if (res.ok && data.status === 'mfa-required') {
      setMfa({ challengeId: data.challengeId, code: '' });
      setMessage('Enter the one-time code just emailed to you.');
      return;
    }
    if (res.ok) {
      window.location.href = '/';
      return;
    }
    setMessage(data.error ?? 'Sign-in failed.');
  }

  async function submitMfa(e: FormEvent) {
    e.preventDefault();
    if (!mfa) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/auth/mfa/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: mfa.challengeId, code: mfa.code, deviceId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      window.location.href = '/';
      return;
    }
    setMessage(data.error ?? 'Code verification failed.');
  }

  if (mfa) {
    return (
      <div className="flex justify-center py-8">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg sm:p-10">
          <h1 className="text-center text-xl font-bold text-slate-900">One-time code</h1>
          <form onSubmit={submitMfa} className="mt-6 space-y-5">
            <label className="block" htmlFor="mfa-code">
              <span className="text-sm font-medium text-slate-700">One-time code (sent to your email)</span>
              <input
                id="mfa-code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                value={mfa.code}
                onChange={(e) => setMfa({ ...mfa, code: e.target.value })}
              />
            </label>
            {message && (
              <p role="status" aria-live="polite" className="text-sm text-slate-600">
                {message}
              </p>
            )}
            <button
              disabled={busy}
              className="w-full rounded-lg bg-brand-600 py-3 text-sm font-bold uppercase tracking-wide text-white hover:bg-brand-700 disabled:opacity-60"
            >
              Verify
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-center py-8">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg sm:p-10">
        <h1 className="text-center text-2xl font-extrabold uppercase tracking-wide text-orange-500">
          Welcome to AIDA Digital Resource Repository
        </h1>
        <h2 className="mt-1 text-center text-2xl font-extrabold uppercase tracking-wide text-brand-600">
          Member Login Portal
        </h2>
        <form onSubmit={submitPassword} className="mt-8 space-y-5">
          <label className="block" htmlFor="login-id">
            <span className="text-sm font-medium text-slate-700">Login ID</span>
            <input
              id="login-id"
              required
              placeholder="Username"
              autoComplete="username"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              value={form.userId}
              onChange={(e) => setForm({ ...form, userId: e.target.value })}
            />
          </label>
          <label className="block" htmlFor="login-password">
            <span className="text-sm font-medium text-slate-700">Password</span>
            <input
              id="login-password"
              type="password"
              required
              placeholder="Password"
              autoComplete="current-password"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Remember me
          </label>
          {message && (
            <p role="alert" className="text-sm text-red-700">
              {message}
            </p>
          )}
          <button
            disabled={busy}
            className="w-full rounded-lg bg-brand-600 py-3 text-sm font-bold uppercase tracking-wide text-white hover:bg-brand-700 disabled:opacity-60"
          >
            Login
          </button>
          <p className="text-center text-sm">
            <a className="text-brand-700 underline" href="/reset-password">
              Forgot your password?
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
