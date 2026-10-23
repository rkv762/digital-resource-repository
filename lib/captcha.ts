// FR-1.2: CAPTCHA protection on registration and password-reset requests.
//
// This is a pluggable stub. It is written against a generic
// "verify(secret, token) -> {success}" shape shared by hCaptcha and
// Cloudflare Turnstile, so swapping the real provider in later only means
// setting CAPTCHA_PROVIDER_URL/CAPTCHA_SECRET_KEY in the environment and
// removing the dev no-op below.
//
// IMPORTANT (documented per project convention, see docs/implementation-status.md):
// When CAPTCHA_SECRET_KEY is unset (e.g. local development, CI, this
// sandbox), verification always passes. This must never be true in a
// deployed environment — ops must set CAPTCHA_SECRET_KEY before go-live.

const CAPTCHA_VERIFY_URL =
  process.env.CAPTCHA_PROVIDER_URL ?? 'https://hcaptcha.com/siteverify';

export interface CaptchaVerifyResult {
  success: boolean;
  reason?: string;
}

export async function verifyCaptcha(token: string | undefined | null): Promise<CaptchaVerifyResult> {
  const secret = process.env.CAPTCHA_SECRET_KEY;

  if (!secret) {
    // Development no-op: no provider configured, so we don't block testing.
    return { success: true, reason: 'dev-no-op: CAPTCHA_SECRET_KEY unset' };
  }

  if (!token) {
    return { success: false, reason: 'missing-token' };
  }

  try {
    const body = new URLSearchParams({ secret, response: token });
    const res = await fetch(CAPTCHA_VERIFY_URL, { method: 'POST', body });
    const data = (await res.json()) as { success?: boolean };
    return { success: Boolean(data.success), reason: data.success ? undefined : 'provider-rejected' };
  } catch (err) {
    return { success: false, reason: 'verify-request-failed' };
  }
}
