import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { canPrivilegedUserPreviewFile } from '@/lib/download-auth';
import { presignDownloadUrl } from '@/lib/storage';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// FR-4.2/4.3/4.4: lets Admin/Reviewer/Approver actually open a file still
// in the governance workflow (DRAFT/SUBMITTED/UNDER_REVIEW/PENDING_APPROVAL)
// — see lib/download-auth.ts#canPrivilegedUserPreviewFile for why this is
// a separate chokepoint from the public-facing download/stream routes.
export async function GET(req: NextRequest, { params }: { params: { id: string; fileId: string } }) {
  const identity = requestIdentity(req);

  const file = await prisma.contentFile.findUnique({ where: { id: params.fileId } });
  if (!file || file.contentItemId !== params.id) {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  const decision = canPrivilegedUserPreviewFile(identity?.loginType ?? null, file);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: decision.reason },
      { status: decision.reason === 'ACCESS_DENIED' ? 403 : 409 },
    );
  }

  await recordAuditEvent({
    actorId: identity!.userId,
    action: 'content.reviewer_preview',
    targetType: 'ContentItem',
    targetId: params.id,
    result: 'SUCCESS',
  });

  try {
    const url = await presignDownloadUrl(file.storageKey, file.originalName);
    return NextResponse.redirect(url);
  } catch (err) {
    console.error('[reviewer-preview] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'storage-unavailable', message: 'Object storage is not reachable; this needs a live S3/R2 endpoint.' },
      { status: 503 },
    );
  }
}
