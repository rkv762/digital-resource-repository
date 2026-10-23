import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { contentMinorEditSchema, contentSubstantiveEditSchema } from '@/lib/validation';
import { classifyEdit } from '@/lib/edit-classifier';
import { enforceAttributionOnEdit } from '@/lib/attribution';
import { recordAuditEvent } from '@/lib/audit';
import { applyTransition } from '@/lib/content-workflow-service';

// FR-4.9: Admin/Reviewer edits are either MINOR (applied directly,
// audit-logged) or SUBSTANTIVE (file replace, Category/Subcategory/Access
// Tier change — must re-enter FR-4.3/4.4 approval, not bypass it). A
// substantive edit to a PUBLISHED item sends it back to UNDER_REVIEW so it
// is re-approved before anything changes for end users.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || (identity.loginType !== 'ADMIN' && identity.loginType !== 'REVIEWER')) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const classification = classifyEdit(body);
  if (classification === 'NO_OP') {
    return NextResponse.json({ error: 'empty-patch' }, { status: 400 });
  }

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  if (classification === 'MINOR') {
    const parsed = contentMinorEditSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
    const { comment, ...fields } = parsed.data;
    const guarded = enforceAttributionOnEdit(identity.loginType, item.sourceOrganisationName, fields as any);
    const updated = await prisma.contentItem.update({ where: { id: item.id }, data: guarded });
    await recordAuditEvent({
      actorId: identity.userId,
      action: 'content.minorEdit',
      targetType: 'ContentItem',
      targetId: item.id,
      result: 'SUCCESS',
      metadata: { fields: Object.keys(fields), comment },
    });
    return NextResponse.json({ item: updated, classification });
  }

  // SUBSTANTIVE
  const parsed = contentSubstantiveEditSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  const { comment, fileReplaced, ...fields } = parsed.data;

  if (item.state === 'PUBLISHED') {
    // Route back through FR-4.3/4.4 rather than publish the change directly.
    const updated = await applyTransition({
      item,
      to: 'UNDER_REVIEW',
      actorId: identity.userId,
      actorRole: identity.loginType,
      comment: comment ?? `Substantive edit pending re-approval${fileReplaced ? ' (file replaced)' : ''}`,
      extraData: fields,
    });
    return NextResponse.json({ item: updated, classification, routedForReapproval: true });
  }

  // Not yet published (still mid-workflow) — apply the field change in place; the
  // existing pending approval still governs when it goes live.
  const updated = await prisma.contentItem.update({ where: { id: item.id }, data: fields });
  await recordAuditEvent({
    actorId: identity.userId,
    action: 'content.substantiveEdit',
    targetType: 'ContentItem',
    targetId: item.id,
    result: 'SUCCESS',
    metadata: { fields: Object.keys(fields), fileReplaced, comment },
  });
  return NextResponse.json({ item: updated, classification, routedForReapproval: false });
}
