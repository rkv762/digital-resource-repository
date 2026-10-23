'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

export default function ResetPasswordConfirmPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordConfirmForm />
    </Suspense>
  );
}

function ResetPasswordConfirmForm() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/auth/reset-password/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setDone(true);
    } else {
      setMessage(Array.isArray(data.details) ? data.details.join(' ') : data.error ?? 'Reset failed.');
    }
  }

  if (done) {
    return <p>Password updated. You can now sign in with your new password.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="max-w-sm space-y-4">
      <h1 className="text-xl font-bold">Choose a new password</h1>
      <label className="block text-sm font-medium">
        New password (min 12 characters, letters, numbers and symbols)
        <input
          type="password"
          required
          minLength={12}
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {message && <p className="text-sm text-red-700">{message}</p>}
      <button className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white">Update password</button>
    </form>
  );
}
