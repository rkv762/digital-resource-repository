import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { completeMultipartUpload, getObjectBuffer } from '@/lib/storage';
import { scanBuffer, scanStatusFor } from '@/lib/malware-scan';
import { notifyInPortal } from '@/lib/notify';

const completeSchema = z.object({
  fileId: z.string().min(1),
  parts: z.array(z.object({ ETag: z.string(), PartNumber: z.number().int() })).optional(),
});

// FR-3.12: finalizes a (possibly multipart) upload. FR-3.11: immediately
// malware-scans the uploaded object and quarantines it on failure, notifying
// the submitter rather than letting it silently sit in the Admin queue.
export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });

  const file = await prisma.contentFile.findUnique({ where: { id: parsed.data.fileId }, include: { contentItem: true } });
  if (!file) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  try {
    if (file.uploadId && parsed.data.parts) {
      await completeMultipartUpload(file.storageKey, file.uploadId, parsed.data.parts);
    }

    const buffer = await getObjectBuffer(file.storageKey);
    const result = await scanBuffer(buffer, file.originalName);
    const scanStatus = scanStatusFor(result.outcome);

    await prisma.contentFile.update({ where: { id: file.id }, data: { scanStatus, scannedAt: new Date() } });

    if (scanStatus === 'QUARANTINED' && file.contentItem) {
      await notifyInPortal({
        userId: file.contentItem.submittedById,
        eventType: 'CONTENT_RETURNED',
        payload: { contentItemId: file.contentItem.id, reason: `File "${file.originalName}" failed the malware scan and was quarantined.` },
      });
    }

    return NextResponse.json({ fileId: file.id, scanStatus, scanDetail: result.detail });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[upload/complete] failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'complete-failed', message: 'Object storage or scanner unavailable in this environment.' }, { status: 503 });
  }
}
