import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'stream';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { getObjectForStream } from '@/lib/storage';

export const dynamic = 'force-dynamic';

// FR-7.5/FR-7.9/FR-6.6: stream/serve a Gallery file (MP4 demo video or a
// supporting PPT/PPTX/PDF/JPG/PNG) by PROXYING bytes through this
// same-origin route, same approach (and for the same confirmed
// cross-origin-iframe-embedding bug) as app/api/items/[id]/stream/route.ts
// — see the comment on lib/storage.ts's getObjectForStream. This whole prefix
// already sits behind lib/rbac.ts's `/api/gallery` member-only guard — an
// anonymous request never reaches this handler at all (verified in
// tests/member-only-gate.test.ts and documented in
// docs/implementation-status.md's FR-7.9/8.5/8.8/13.6 section).
export async function GET(req: NextRequest, { params }: { params: { id: string; fileId: string } }) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const file = await prisma.contentFile.findUnique({ where: { id: params.fileId }, include: { techListing: true } });
  if (!file || file.techListingId !== params.id || !file.techListing) {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  const isPrivileged = identity.loginType !== 'MEMBER';
  if (!isPrivileged && file.techListing.state !== 'PUBLISHED') {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }
  if (file.scanStatus !== 'CLEAN' && !isPrivileged) {
    return NextResponse.json({ error: 'not-available' }, { status: 403 });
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
    console.error('[gallery/files/stream] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'storage-unavailable', message: 'Streaming needs a live S3/MinIO endpoint.' }, { status: 503 });
  }
}
