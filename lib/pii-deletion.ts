// FR-8.3: "personal data deleted within 2 working days [of consent
// withdrawal] unless needed for audit trail". The exact rule this codebase
// uses for "working days": calendar days minus Saturday/Sunday — no public
// holiday calendar is modelled (the SRS does not specify one, and India's
// holiday calendar varies by state/DISCOM, so hard-coding one here would be
// its own silent assumption). Document this choice wherever it matters, as
// the task asked.

const SATURDAY = 6;
const SUNDAY = 0;

/** Adds `workingDays` working days (Mon-Fri) to `from`, returning the deadline instant. */
export function calculateWorkingDaysDeadline(from: Date, workingDays: number): Date {
  const result = new Date(from.getTime());
  let added = 0;
  while (added < workingDays) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== SATURDAY && day !== SUNDAY) {
      added += 1;
    }
  }
  return result;
}

/** FR-8.3's specific 2-working-day deadline from the moment consent is withdrawn. */
export function expertPiiDeletionDeadline(withdrawnAt: Date): Date {
  return calculateWorkingDaysDeadline(withdrawnAt, 2);
}

export interface TombstoneablePiiFields {
  name: string;
  email: string;
  supportingCredentials: string | null;
}

/**
 * The patch to apply when the deletion job fires: PII fields are nulled/
 * replaced with a tombstone marker, but the row itself (and its
 * WorkflowEvent audit trail) is kept — never hard-deleted — per FR-8.3's
 * "unless needed for audit trail" carve-out.
 */
export function buildPiiTombstonePatch(): { name: string; email: string; supportingCredentials: null; piiDeletedAt: Date } {
  return {
    name: '[deleted — consent withdrawn]',
    email: 'deleted@example.invalid',
    supportingCredentials: null,
    piiDeletedAt: new Date(),
  };
}
