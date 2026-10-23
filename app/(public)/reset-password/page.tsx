'use client';

import { FormEvent, useState } from 'react';
import { TurnstileWidget } from '@/components/TurnstileWidget';

// FR-1.5: self-service password reset request, CAPTCHA-protected (FR-1.2),
// no further Admin verification — see the register page's TurnstileWidget
// comment for the no-op-when-unconfigured behavior.
export default function ResetPasswordRequestPage() {
  const [email, setEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [done, setDone] = useState(false);
  const captchaRequired = !!process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await fetch('/api/auth/reset-password/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organisationEmail: email, captchaToken }),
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
      <TurnstileWidget onVerify={setCaptchaToken} />
      <button
        disabled={captchaRequired && !captchaToken}
        className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        Send reset link
      </button>
    </form>
  );
}
