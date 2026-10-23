import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { canDownloadOrStream } from '@/lib/download-auth';
import { presignDownloadUrl } from '@/lib/storage';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

const RETRY_DEDUPE_WINDOW_MS = 10_000;

// FR-6.4: log every download and keep a visible total count; FR-6.6: Public
// items downloadable by anyone, Restricted only by an authenticated login —
// gated by lib/download-auth.ts, which reuses the FR-3.3/FR-13 visibility
// chokepoint rather than re-deciding access here.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = await optionalIdentity(req);
  const viewer = { loginType: identity?.loginType ?? null };
  const ipAddress = req.headers.get('x-forwarded-for') ?? req.ip ?? null;

  const item = await prisma.contentItem.findUnique({
    where: { id: params.id },
    include: { files: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  const file = item.files[0];
  if (!file) return NextResponse.json({ error: 'no-file' }, { status: 404 });

  const decision = canDownloadOrStream(viewer, item, file);
  if (!decision.allowed) {
    return NextResponse.json({ error: decision.reason }, { status: decision.reason === 'NOT_PUBLISHED' ? 404 : 403 });
  }

  // Never double-count a client retry of the same download within a short
  // window (same item, same actor/IP) — a network retry must not inflate
  // the FR-6.4 visible count.
  const recentDuplicate = await prisma.auditEvent.findFirst({
    where: {
      action: 'content.download',
      targetId: item.id,
      actorId: identity?.userId ?? null,
      ipAddress: identity ? undefined : ipAddress,
      createdAt: { gte: new Date(Date.now() - RETRY_DEDUPE_WINDOW_MS) },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!recentDuplicate) {
    await prisma.contentItem.update({ where: { id: item.id }, data: { downloadCount: { increment: 1 } } });
    await recordAuditEvent({
      actorId: identity?.userId ?? null,
      action: 'content.download',
      targetType: 'ContentItem',
      targetId: item.id,
      result: 'SUCCESS',
      ipAddress: ipAddress ?? undefined,
    });
  }

  try {
    const url = await presignDownloadUrl(file.storageKey, file.originalName);
    return NextResponse.redirect(url);
  } catch (err) {
    console.error('[download] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'storage-unavailable', message: 'Object storage is not reachable; this needs a live S3/MinIO endpoint.' },
      { status: 503 },
    );
  }
}
