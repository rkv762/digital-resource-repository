import { describe, expect, it } from 'vitest';
import { calculateWorkingDaysDeadline, expertPiiDeletionDeadline, buildPiiTombstonePatch } from '../lib/pii-deletion';

// FR-8.3: "deleted within 2 working days" — working day = calendar day
// minus Saturday/Sunday, no holiday calendar modelled (documented choice).
describe('lib/pii-deletion (FR-8.3)', () => {
  it('adds 2 working days skipping a weekend in between', () => {
    // Friday 2026-10-23 + 2 working days -> Tue 2026-10-27 (Sat/Sun skipped)
    const friday = new Date('2026-10-23T10:00:00Z');
    const deadline = calculateWorkingDaysDeadline(friday, 2);
    expect(deadline.toISOString().slice(0, 10)).toBe('2026-10-27');
  });

  it('adds 2 working days with no weekend in the way', () => {
    // Monday 2026-10-19 + 2 working days -> Wednesday 2026-10-21
    const monday = new Date('2026-10-19T10:00:00Z');
    const deadline = calculateWorkingDaysDeadline(monday, 2);
    expect(deadline.toISOString().slice(0, 10)).toBe('2026-10-21');
  });

  it('expertPiiDeletionDeadline is exactly the 2-working-day rule', () => {
    const withdrawnAt = new Date('2026-10-19T10:00:00Z');
    expect(expertPiiDeletionDeadline(withdrawnAt).toISOString().slice(0, 10)).toBe('2026-10-21');
  });

  it('the tombstone patch nulls PII but never removes the row (audit-trail carve-out)', () => {
    const patch = buildPiiTombstonePatch();
    expect(patch.name).not.toContain('@'); // not a real name
    expect(patch.supportingCredentials).toBeNull();
    expect(patch.piiDeletedAt).toBeInstanceOf(Date);
  });
});
