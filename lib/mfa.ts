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
