import { describe, expect, it } from 'vitest';
import { categorizeAuditAction, isAuditEventVisibleToRole, filterAuditEventsForRole } from '../lib/raci';

// FR-12.2: role-based reporting views aligned to the documented RACI mapping
// in lib/raci.ts (a reasonable stand-in for the external Inception Report
// RACI matrix the SRS references but this build does not have access to).
describe('lib/raci (FR-12.2)', () => {
  it('categorizes known action prefixes correctly', () => {
    expect(categorizeAuditAction('login.success')).toBe('SECURITY_LOGIN');
    expect(categorizeAuditAction('registration.approved')).toBe('REGISTRATION_ACCOUNTS');
    expect(categorizeAuditAction('content.admin.forward')).toBe('CONTENT_INTAKE');
    expect(categorizeAuditAction('content.review.forward')).toBe('CONTENT_REVIEW');
    expect(categorizeAuditAction('content.reviewer.minorEdit')).toBe('CONTENT_REVIEW');
    expect(categorizeAuditAction('content.approval.publish')).toBe('CONTENT_APPROVAL');
    expect(categorizeAuditAction('content.reviewDate.countersigned')).toBe('REVIEW_SCHEDULE');
    expect(categorizeAuditAction('content.reassessed.retained')).toBe('REVIEW_SCHEDULE');
    expect(categorizeAuditAction('discom.created')).toBe('SYSTEM_CONFIG');
    expect(categorizeAuditAction('gallery.create')).toBe('MODULE_MANAGEMENT');
    expect(categorizeAuditAction('content.download')).toBe('USAGE');
    expect(categorizeAuditAction('something.unrecognised')).toBe('OTHER');
  });

  it('ADMIN sees every category', () => {
    const actions = ['login.success', 'content.review.forward', 'content.approval.publish', 'discom.created', 'gallery.create'];
    for (const action of actions) {
      expect(isAuditEventVisibleToRole(action, 'ADMIN')).toBe(true);
    }
  });

  it('REVIEWER sees only CONTENT_REVIEW actions', () => {
    expect(isAuditEventVisibleToRole('content.review.forward', 'REVIEWER')).toBe(true);
    expect(isAuditEventVisibleToRole('content.reviewer.minorEdit', 'REVIEWER')).toBe(true);
    expect(isAuditEventVisibleToRole('content.approval.publish', 'REVIEWER')).toBe(false);
    expect(isAuditEventVisibleToRole('login.success', 'REVIEWER')).toBe(false);
    expect(isAuditEventVisibleToRole('discom.created', 'REVIEWER')).toBe(false);
  });

  it('APPROVER sees only CONTENT_APPROVAL and REVIEW_SCHEDULE actions', () => {
    expect(isAuditEventVisibleToRole('content.approval.publish', 'APPROVER')).toBe(true);
    expect(isAuditEventVisibleToRole('content.reviewDate.countersigned', 'APPROVER')).toBe(true);
    expect(isAuditEventVisibleToRole('content.review.forward', 'APPROVER')).toBe(false);
    expect(isAuditEventVisibleToRole('login.success', 'APPROVER')).toBe(false);
  });

  it('MEMBER never sees any administrative action in this view', () => {
    expect(isAuditEventVisibleToRole('login.success', 'MEMBER')).toBe(false);
    expect(isAuditEventVisibleToRole('content.review.forward', 'MEMBER')).toBe(false);
  });

  it('filterAuditEventsForRole narrows a mixed list per role', () => {
    const events = [
      { id: '1', action: 'login.success' },
      { id: '2', action: 'content.review.forward' },
      { id: '3', action: 'content.approval.publish' },
      { id: '4', action: 'content.reviewDate.countersigned' },
      { id: '5', action: 'discom.created' },
    ];
    expect(filterAuditEventsForRole(events, 'ADMIN').map((e) => e.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(filterAuditEventsForRole(events, 'REVIEWER').map((e) => e.id)).toEqual(['2']);
    expect(filterAuditEventsForRole(events, 'APPROVER').map((e) => e.id)).toEqual(['3', '4']);
  });
});
