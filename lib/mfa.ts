import { authenticator } from 'otplib';
import { randomInt } from 'crypto';

// FR-2.8: MFA required for every Admin/Reviewer/Approver sign-in — email
// one-time code, or an authenticator app (TOTP). Optional for Member.

export function generateEmailOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function generateTotpSecret(): string {
  return authenticator.generateSecret();
}

export function verifyTotp(token: string, secret: string): boolean {
  try {
    return authenticator.check(token, secret);
  } catch {
    return false;
  }
}

export function mfaRequiredForLoginType(loginType: string): boolean {
  return loginType === 'ADMIN' || loginType === 'REVIEWER' || loginType === 'APPROVER';
}

/**
 * Temporary, explicit, reversible kill switch for FR-2.8's mandatory MFA —
 * requested operationally while the email-OTP delivery path (Resend domain
 * verification) is still being sorted out, with the stated intent to flip
 * it back once confirmed working. Defaults to MFA fully enforced (false)
 * unless MFA_DISABLED is explicitly set to the literal string "true" on
 * the deployment — never on by accident, and every bypass is still
 * audit-logged (see app/api/auth/login/route.ts) so there's a record of
 * exactly when this was in effect.
 */
export function isMfaGloballyDisabled(): boolean {
  return process.env.MFA_DISABLED === 'true';
}
