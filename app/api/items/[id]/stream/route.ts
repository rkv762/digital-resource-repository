import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { canDownloadOrStream } from '@/lib/download-auth';
import { presignDownloadUrl } from '@/lib/storage';

export const dynamic = 'force-dynamic';

// FR-6.6: MP4/MP3 (and the SCORM package zip, fetched by components/ScormPlayer.tsx)
// stream via a redirect to a short-lived signed URL rather than this app
// buffering the whole file — S3/MinIO serve Range requests on a presigned
// GET natively, which is what lets a <video>/<audio> element seek without
// downloading the full file first. Same RBAC gate as the download route,
// but this path does NOT increment FR-6.4's download count — viewing in an
// embedded player is not "a download" under FR-6.4/FR-6.6's distinction.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = await optionalIdentity(req);
  const viewer = { loginType: identity?.loginType ?? null };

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

  try {
    const url = await presignDownloadUrl(file.storageKey, file.originalName);
    return NextResponse.redirect(url);
  } catch (err) {
    console.error('[stream] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'storage-unavailable', message: 'Streaming needs a live S3/MinIO endpoint.' },
      { status: 503 },
    );
  }
}
