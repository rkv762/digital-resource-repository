import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createHash } from 'crypto';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { completeMultipartUpload, getObjectBuffer } from '@/lib/storage';
import { scanBuffer, scanStatusFor } from '@/lib/malware-scan';

const completeSchema = z.object({
  fileId: z.string().min(1),
  parts: z.array(z.object({ ETag: z.string(), PartNumber: z.number().int() })).optional(),
});

// FR-7.5/FR-3.11: finalizes a Gallery file upload and malware-scans it,
// parallel to app/api/content/upload/complete/route.ts.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });

  const file = await prisma.contentFile.findUnique({ where: { id: parsed.data.fileId } });
  if (!file || file.techListingId !== params.id) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  try {
    if (file.uploadId && parsed.data.parts) {
      await completeMultipartUpload(file.storageKey, file.uploadId, parsed.data.parts);
    }
    const buffer = await getObjectBuffer(file.storageKey);
    const result = await scanBuffer(buffer, file.originalName);
    const scanStatus = scanStatusFor(result.outcome);
    const checksumSha256 = createHash('sha256').update(buffer).digest('hex');
    await prisma.contentFile.update({ where: { id: file.id }, data: { scanStatus, scannedAt: new Date(), checksumSha256 } });
    return NextResponse.json({ fileId: file.id, scanStatus, scanDetail: result.detail });
  } catch (err) {
    console.error('[gallery/files/complete] failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'complete-failed', message: 'Object storage or scanner unavailable in this environment.' }, { status: 503 });
  }
}
