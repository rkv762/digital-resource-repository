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

export default function LoginPage() {
  const [deviceId, setDeviceId] = useState('');
  const [form, setForm] = useState({ userId: '', password: '' });
  const [mfa, setMfa] = useState<{ challengeId: string; code: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setDeviceId(getOrCreateDeviceId()), []);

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
      <form onSubmit={submitMfa} className="max-w-sm space-y-4">
        <h1 className="text-xl font-bold">One-time code</h1>
        <label className="block text-sm font-medium" htmlFor="mfa-code">
          One-time code (sent to your email)
          <input
            id="mfa-code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={mfa.code}
            onChange={(e) => setMfa({ ...mfa, code: e.target.value })}
          />
        </label>
        {message && (
          <p role="status" aria-live="polite" className="text-sm text-slate-600">
            {message}
          </p>
        )}
        <button disabled={busy} className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white">
          Verify
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submitPassword} className="max-w-sm space-y-4">
      <h1 className="text-xl font-bold">Sign in</h1>
      <label className="block text-sm font-medium">
        User ID
        <input
          required
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={form.userId}
          onChange={(e) => setForm({ ...form, userId: e.target.value })}
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          type="password"
          required
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </label>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
      <button disabled={busy} className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white">
        Sign in
      </button>
      <p className="text-sm">
        <a className="text-brand-700 underline" href="/reset-password">
          Forgot your password?
        </a>
      </p>
    </form>
  );
}
