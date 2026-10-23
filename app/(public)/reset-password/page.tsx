'use client';

import { FormEvent, useState } from 'react';

// FR-1.5: self-service password reset request, CAPTCHA-protected (FR-1.2),
// no further Admin verification. captchaToken left blank — see register page comment.
export default function ResetPasswordRequestPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await fetch('/api/auth/reset-password/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organisationEmail: email }),
    });
    setDone(true); // always shown, regardless of whether the email matched an account
  }

  if (done) {
    return <p>If that email is registered, a reset link has been sent. It is valid for one hour.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="max-w-sm space-y-4">
      <h1 className="text-xl font-bold">Reset your password</h1>
      <label className="block text-sm font-medium">
        Registered email
        <input
          type="email"
          required
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <button className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white">Send reset link</button>
    </form>
  );
}
