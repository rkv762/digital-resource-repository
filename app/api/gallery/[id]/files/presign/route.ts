import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { uploadPresignSchema } from '@/lib/validation';
import { validateFile, mimeMatchesExtension } from '@/lib/file-validation';
import { getFileLimitsBytes } from '@/lib/system-config';
import { buildStorageKey, createMultipartUpload, planParts, presignSingleUpload, presignUploadPart } from '@/lib/storage';

// FR-7.5: demo MP4 up to 1GB (the default MEDIA limit already is 1GB —
// SystemConfig override still applies the same as FR-3.5) plus supporting
// PPT/PPTX/PDF/JPG/PNG within FR-3.5 limits, for a TechnologyListing rather
// than a ContentItem — parallel route to app/api/content/upload/presign,
// reusing the same lib/file-validation + lib/storage building blocks rather
// than re-implementing them. Admin-only: only Admin enters/attaches files to
// a Gallery listing (FR-7.2, no self-service provider account).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = uploadPresignSchema.omit({ contentItemId: true }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  const { filename, sizeBytes, mimeType } = parsed.data;

  const listing = await prisma.technologyListing.findUnique({ where: { id: params.id } });
  if (!listing) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  if (!mimeMatchesExtension(filename, mimeType)) {
    return NextResponse.json({ error: 'mime-mismatch', message: 'Declared file type does not match its content type (FR-3.11).' }, { status: 400 });
  }

  const limits = await getFileLimitsBytes();
  // module: TECH_GALLERY is the one non-document module that permits SCORM
  // zips alongside Training Material; a Gallery demo zip (if any) validates
  // the same way.
  const validation = validateFile({ filename, sizeBytes, module: 'TECH_GALLERY', limitsOverride: limits });
  if (!validation.ok) {
    return NextResponse.json({ error: 'validation-failed', message: validation.error }, { status: 400 });
  }

  const storageKey = buildStorageKey(listing.id, filename);
  const file = await prisma.contentFile.create({
    data: {
      techListingId: listing.id,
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
    console.error('[gallery/files/presign] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'storage-unavailable', message: 'Object storage is not reachable; this needs a live S3/MinIO endpoint.' }, { status: 503 });
  }
}
