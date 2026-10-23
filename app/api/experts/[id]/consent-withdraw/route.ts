import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { expertConsentWithdrawSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { expertPiiDeletionDeadline } from '@/lib/pii-deletion';

export const dynamic = 'force-dynamic';

// FR-8.3: consent withdrawal, recorded by Admin at any time (on the
// expert's instruction — out of band, the same way FR-8.1/8.2 consent
// itself is Admin-recorded, not self-service). Two things happen: (1) the
// profile is hidden immediately — consentWithdrawnAt set, which
// lib/expert-consent.ts treats as "no fields consented" and this route's
// sibling GETs treat as "not found" for a Member; (2) the FR-8.3 "2 working
// days" deadline (lib/pii-deletion.ts) is persisted on the row itself
// (consentWithdrawalDeletionDueAt) — lib/jobs/expert-pii-deletion-sweep.ts,
// run daily via app/api/cron/daily/route.ts, tombstones (nulls the PII
// fields on) every profile whose deadline has passed, keeping the row and
// its WorkflowEvent history as an audit-trail-safe tombstone. The deadline
// being durable on the row (rather than a one-shot delayed job) means a
// missed/delayed cron run can never cause this deadline to be missed.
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
