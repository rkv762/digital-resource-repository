// FR-1.3/FR-1.6: match a registration's official email against the
// Admin-maintained RecognisedDiscom master list.

export function extractEmailDomain(email: string): string {
  return email.trim().toLowerCase().split('@')[1] ?? '';
}

export function emailMatchesDomain(email: string, officialEmailDomain: string): boolean {
  return extractEmailDomain(email) === officialEmailDomain.trim().toLowerCase();
}
