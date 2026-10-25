'use client';

import { FormEvent, useEffect, useState } from 'react';
import { TurnstileWidget } from '@/components/TurnstileWidget';

// FR-1.1/1.2: Discom official email, desired User ID, complexity-checked
// password, CAPTCHA token (TurnstileWidget renders nothing, and
// captchaToken stays empty, when NEXT_PUBLIC_CAPTCHA_SITE_KEY is unset —
// lib/captcha.ts's server-side dev no-op mirrors this for local dev).
export default function RegisterPage() {
  const [form, setForm] = useState({
    organisationEmail: '',
    organisationName: '',
    userId: '',
    password: '',
    captchaToken: '',
  });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const captchaRequired = !!process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY;

  // FR-1.1: Discom name is picked from the recognised-Discom list
  // (lib/indian-discoms.ts, surfaced publicly via GET /api/discoms) rather
  // than free-typed — the actual FR-1.3 verification still matches on the
  // submitted email's domain server-side, so this is a UX improvement
  // (fewer typos/variant spellings) rather than a new validation path.
  // Falls back to a free-text input if the list fails to load or is empty,
  // so registration never gets blocked by this endpoint being unavailable.
  const [discomOptions, setDiscomOptions] = useState<string[] | null>(null);
  useEffect(() => {
    fetch('/api/discoms')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setDiscomOptions(Array.isArray(data.discoms) ? data.discoms : []))
      .catch(() => setDiscomOptions([]));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('submitting');
    setMessage(null);
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatus('done');
      setMessage('Registration submitted. It is now queued for Admin verification; you will be emailed once activated.');
    } else {
      setStatus('error');
      setMessage(Array.isArray(data.details) ? data.details.join(' ') : data.error ?? 'Registration failed.');
    }
  }

  if (status === 'done') {
    return <p className="rounded border border-green-200 bg-green-50 p-4 text-green-800">{message}</p>;
  }

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-4">
      <h1 className="text-xl font-bold">Member Registration</h1>
      <p className="text-sm text-slate-600">
        For Discom officials only. One Member login is provisioned per Discom (FR-2.2); registrations are
        verified by Admin against the recognised-Discom list before activation (FR-1.3).
      </p>
      <label className="block text-sm font-medium">
        Discom official email
        <input
          type="email"
          required
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={form.organisationEmail}
          onChange={(e) => setForm({ ...form, organisationEmail: e.target.value })}
        />
      </label>
      <label className="block text-sm font-medium">
        Discom name
        {discomOptions && discomOptions.length > 0 ? (
          <select
            required
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2"
            value={form.organisationName}
            onChange={(e) => setForm({ ...form, organisationName: e.target.value })}
          >
            <option value="" disabled>
              Select your Discom…
            </option>
            {discomOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <input
            required
            placeholder={discomOptions === null ? 'Loading…' : undefined}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={form.organisationName}
            onChange={(e) => setForm({ ...form, organisationName: e.target.value })}
          />
        )}
      </label>
      <label className="block text-sm font-medium">
        Desired User ID
        <input
          required
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={form.userId}
          onChange={(e) => setForm({ ...form, userId: e.target.value })}
        />
      </label>
      <label className="block text-sm font-medium">
        Password (min 12 characters, letters, numbers and symbols)
        <input
          type="password"
          required
          minLength={12}
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </label>
      <TurnstileWidget onVerify={(token) => setForm((f) => ({ ...f, captchaToken: token }))} />
      {message && status === 'error' && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={status === 'submitting' || (captchaRequired && !form.captchaToken)}
        className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {status === 'submitting' ? 'Submitting…' : 'Submit registration'}
      </button>
    </form>
  );
}
