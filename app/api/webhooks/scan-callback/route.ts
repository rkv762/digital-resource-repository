import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { notifyInPortal } from '@/lib/notify';

// FR-3.11: alternate async path for a scanner that reports back out-of-band
// (e.g. a queue-driven worker) instead of the synchronous path in
// upload/complete. Authenticated by a shared secret header, not a user
// session, since the caller is the scanning infrastructure, not a browser.
const callbackSchema = z.object({
  fileId: z.string().min(1),
  outcome: z.enum(['CLEAN', 'INFECTED', 'ERROR']),
  detail: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-scan-callback-secret');
  if (!process.env.SCAN_CALLBACK_SECRET || secret !== process.env.SCAN_CALLBACK_SECRET) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = callbackSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });

  const file = await prisma.contentFile.findUnique({ where: { id: parsed.data.fileId }, include: { contentItem: true } });
  if (!file) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const scanStatus = parsed.data.outcome === 'CLEAN' ? 'CLEAN' : 'QUARANTINED';
  await prisma.contentFile.update({ where: { id: file.id }, data: { scanStatus, scannedAt: new Date() } });

  if (scanStatus === 'QUARANTINED' && file.contentItem) {
    await notifyInPortal({
      userId: file.contentItem.submittedById,
      eventType: 'CONTENT_RETURNED',
      payload: { contentItemId: file.contentItem.id, reason: `File "${file.originalName}" was quarantined by the malware scanner.` },
    });
  }

  return NextResponse.json({ status: 'ok' });
}
