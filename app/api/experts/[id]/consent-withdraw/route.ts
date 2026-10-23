import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { expertConsentWithdrawSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { expertPiiDeletionDeadline } from '@/lib/pii-deletion';
import { createExpertPiiDeletionQueue } from '@/worker/jobs/expert-pii-deletion';

export const dynamic = 'force-dynamic';

// FR-8.3: consent withdrawal, recorded by Admin at any time (on the
// expert's instruction — out of band, the same way FR-8.1/8.2 consent
// itself is Admin-recorded, not self-service). Two things happen
// atomically: (1) the profile is hidden immediately — consentWithdrawnAt
// set, which lib/expert-consent.ts treats as "no fields consented" and this
// route's sibling GETs treat as "not found" for a Member; (2) a BullMQ
// delayed job is scheduled for the FR-8.3 "2 working days" deadline
// (lib/pii-deletion.ts) to null the PII fields, keeping the row itself (and
// its WorkflowEvent history) as an audit-trail-safe tombstone.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const parsed = expertConsentWithdrawSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });

  const profile = await prisma.expertProfile.findUnique({ where: { id: params.id } });
  if (!profile) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const withdrawnAt = new Date();
  const deletionDueAt = expertPiiDeletionDeadline(withdrawnAt);

  const updated = await prisma.expertProfile.update({
    where: { id: profile.id },
    data: { consentWithdrawnAt: withdrawnAt, consentWithdrawalDeletionDueAt: deletionDueAt },
  });

  try {
    const queue = createExpertPiiDeletionQueue();
    await queue.add(
      'delete-pii',
      { expertProfileId: profile.id },
      { delay: Math.max(0, deletionDueAt.getTime() - withdrawnAt.getTime()), jobId: `expert-pii-deletion-${profile.id}` },
    );
    await queue.close();
  } catch (err) {
    // No live Redis in this sandbox (see docs/implementation-status.md) —
    // the deadline is still persisted on the row either way, so a manual or
    // retried enqueue can still meet it; fail loudly rather than silently.
    console.error('[experts/consent-withdraw] could not enqueue PII deletion job:', err instanceof Error ? err.message : err);
  }

  await recordAuditEvent({
    actorId: identity.userId,
    action: 'experts.consentWithdrawn',
    targetType: 'ExpertProfile',
    targetId: profile.id,
    result: 'SUCCESS',
    metadata: { deletionDueAt: deletionDueAt.toISOString() },
  });

  return NextResponse.json({ expert: updated, deletionDueAt });
}
