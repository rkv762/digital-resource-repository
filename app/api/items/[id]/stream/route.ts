import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'stream';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { canDownloadOrStream } from '@/lib/download-auth';
import { getObjectForStream } from '@/lib/storage';

export const dynamic = 'force-dynamic';

// FR-6.6: MP4/MP3 (and the SCORM package zip, fetched by components/ScormPlayer.tsx)
// stream by PROXYING bytes from the object store through this same-origin
// route (not redirecting the browser to the storage origin — see the long
// comment on lib/storage.ts's getObjectForStream for the real, confirmed
// bug that approach caused: a PDF rendered fine when downloaded directly
// but came back "This content is blocked" when the identical presigned URL
// was embedded in this page's own <iframe>). S3/MinIO's Range support is
// forwarded through so a <video>/<audio> element can still seek without
// this proxy buffering the whole file. Same RBAC gate as the download
// route, but this path does NOT increment FR-6.4's download count —
// viewing in an embedded player is not "a download" under FR-6.4/FR-6.6's
// distinction.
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
    const range = req.headers.get('range');
    const object = await getObjectForStream(file.storageKey, range);
    const headers = new Headers({
      'Content-Type': object.contentType,
      'Content-Disposition': `inline; filename="${file.originalName.replace(/"/g, '')}"`,
      'Accept-Ranges': object.acceptRanges,
      'Cache-Control': 'private, max-age=60',
    });
    if (object.contentLength != null) headers.set('Content-Length', String(object.contentLength));
    if (object.contentRange) headers.set('Content-Range', object.contentRange);

    return new NextResponse(Readable.toWeb(object.body) as unknown as ReadableStream, {
      status: object.statusCode,
      headers,
    });
  } catch (err) {
    console.error('[stream] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'storage-unavailable', message: 'Streaming needs a live S3/MinIO endpoint.' },
      { status: 503 },
    );
  }
}
