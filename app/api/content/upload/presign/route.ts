import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { uploadPresignSchema } from '@/lib/validation';
import { validateFile, mimeMatchesExtension } from '@/lib/file-validation';
import { getFileLimitsBytes } from '@/lib/system-config';
import { buildStorageKey, createMultipartUpload, planParts, presignSingleUpload, presignUploadPart } from '@/lib/storage';

// FR-3.5/FR-3.11/FR-3.12: validate format/size (and SCORM module
// restriction) and reject an over-limit file before any upload begins; for
// files over 100MB, return a resumable multipart plan instead of a single
// PUT URL. Requires a live S3-compatible bucket (MinIO locally) to actually
// exercise the presigned URLs end-to-end — see docs/implementation-status.md.
export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = uploadPresignSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  const { contentItemId, filename, sizeBytes, mimeType } = parsed.data;

  const item = await prisma.contentItem.findUnique({ where: { id: contentItemId } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  if (item.submittedById !== identity.userId && identity.loginType !== 'ADMIN' && identity.loginType !== 'REVIEWER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  if (!mimeMatchesExtension(filename, mimeType)) {
    return NextResponse.json({ error: 'mime-mismatch', message: 'Declared file type does not match its content type (FR-3.11).' }, { status: 400 });
  }

  const limits = await getFileLimitsBytes();
  const validation = validateFile({ filename, sizeBytes, module: item.module, limitsOverride: limits });
  if (!validation.ok) {
    return NextResponse.json({ error: 'validation-failed', message: validation.error }, { status: 400 });
  }

  const storageKey = buildStorageKey(contentItemId, filename);
  const file = await prisma.contentFile.create({
    data: {
      contentItemId,
      formatGroup: validation.formatGroup!,
      originalName: filename,
      mimeType,
      sizeBytes: BigInt(sizeBytes),
      storageKey,
      scanStatus: 'PENDING',
    },
  });

  try {
    if (validation.requiresChunkedUpload) {
      const { uploadId } = await createMultipartUpload(storageKey, mimeType);
      const parts = await Promise.all(
        planParts(sizeBytes).map(async (p) => ({ partNumber: p.partNumber, ...(await presignUploadPart(storageKey, uploadId, p.partNumber)) })),
      );
      await prisma.contentFile.update({ where: { id: file.id }, data: { uploadId } });
      return NextResponse.json({ fileId: file.id, mode: 'multipart', uploadId, parts });
    }

    const { url } = await presignSingleUpload(storageKey, mimeType);
    return NextResponse.json({ fileId: file.id, mode: 'single', uploadUrl: url });
  } catch (err) {
    // No live MinIO/S3 in this sandbox — real SDK call, graceful failure.
    // eslint-disable-next-line no-console
    console.error('[upload/presign] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'storage-unavailable', message: 'Object storage is not reachable; this needs a live S3/MinIO endpoint.' },
      { status: 503 },
    );
  }
}
