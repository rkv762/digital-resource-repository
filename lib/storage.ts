import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

// FR-3.12: resumable chunked (multipart) upload for files over the 100MB
// threshold, against the S3-compatible object store (SeaweedFS locally, an
// India-region bucket in prod per SRS 5.3).

function s3Client() {
  return new S3Client({
    region: process.env.S3_REGION || 'us-east-1',
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    },
    // Confirmed root cause of every "upload worked but the file was never
    // actually stored" failure: by default, the SDK attaches a CRC32
    // integrity checksum to every request, including a PRESIGNED PutObject
    // URL — but since the real body doesn't exist yet at sign time, that
    // checksum is computed over an EMPTY payload (x-amz-checksum-crc32
    // ends up literally "AAAAAA==", CRC32 of nothing). A real browser PUT
    // then sends actual file bytes, and any S3-compatible server that
    // enforces that embedded checksum (SeaweedFS does; real AWS S3 is more
    // lenient about it for presigned flows, which is why this went
    // unnoticed) rejects the upload outright as a digest mismatch —
    // silently, since nothing in the upload flow checked the PUT's status
    // until a prior fix added that check. 'WHEN_REQUIRED' (the SDK's own
    // documented opt-out) stops it from attaching a default checksum to
    // requests that don't explicitly ask for one, which a presigned
    // PutObjectCommand here never does.
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
}

function bucket() {
  const b = process.env.S3_BUCKET;
  if (!b) throw new Error('S3_BUCKET is not configured.');
  return b;
}

export function buildStorageKey(contentItemId: string, originalName: string): string {
  return `content/${contentItemId}/${randomUUID()}-${originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
}

/** Small (<100MB) files: a single presigned PUT URL. */
export async function presignSingleUpload(storageKey: string, contentType: string) {
  const client = s3Client();
  const command = new PutObjectCommand({ Bucket: bucket(), Key: storageKey, ContentType: contentType });
  const url = await getSignedUrl(client, command, { expiresIn: 900 });
  return { url, method: 'PUT' as const };
}

/** FR-3.12: begin a resumable multipart upload for a large file. */
export async function createMultipartUpload(storageKey: string, contentType: string) {
  const client = s3Client();
  const result = await client.send(
    new CreateMultipartUploadCommand({ Bucket: bucket(), Key: storageKey, ContentType: contentType }),
  );
  return { uploadId: result.UploadId! };
}

const PART_SIZE_BYTES = 8 * 1024 * 1024; // 8MB parts

export function planParts(totalBytes: number): Array<{ partNumber: number; start: number; end: number }> {
  const parts = [];
  let partNumber = 1;
  for (let start = 0; start < totalBytes; start += PART_SIZE_BYTES) {
    const end = Math.min(start + PART_SIZE_BYTES, totalBytes);
    parts.push({ partNumber, start, end });
    partNumber += 1;
  }
  return parts;
}

/** Presigned URL the browser PUTs one part to directly — this is what makes the upload resumable. */
export async function presignUploadPart(storageKey: string, uploadId: string, partNumber: number) {
  const client = s3Client();
  const command = new UploadPartCommand({
    Bucket: bucket(),
    Key: storageKey,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  const url = await getSignedUrl(client, command, { expiresIn: 900 });
  return { url };
}

export async function completeMultipartUpload(
  storageKey: string,
  uploadId: string,
  parts: Array<{ ETag: string; PartNumber: number }>,
) {
  const client = s3Client();
  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket(),
      Key: storageKey,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts },
    }),
  );
}

export async function abortMultipartUpload(storageKey: string, uploadId: string) {
  const client = s3Client();
  await client.send(new AbortMultipartUploadCommand({ Bucket: bucket(), Key: storageKey, UploadId: uploadId }));
}

/**
 * FR-6.4/FR-6.6: a short-lived presigned GET URL for download or streaming.
 * S3/MinIO honour Range headers on a presigned GET natively, so redirecting
 * the browser straight to this URL is what gives MP4/MP3 "stream without a
 * full download first" (FR-6.6) without this app having to proxy bytes
 * itself — the task brief explicitly allows either a signed URL or a
 * streaming proxy route; this is the signed-URL path.
 */
export async function presignDownloadUrl(storageKey: string, filename?: string) {
  const client = s3Client();
  const command = new GetObjectCommand({
    Bucket: bucket(),
    Key: storageKey,
    ...(filename ? { ResponseContentDisposition: `inline; filename="${filename.replace(/"/g, '')}"` } : {}),
  });
  return getSignedUrl(client, command, { expiresIn: 600 });
}

/** Downloads an uploaded object so it can be handed to the malware scanner (FR-3.11). */
export async function getObjectBuffer(storageKey: string): Promise<Buffer> {
  const client = s3Client();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket(), Key: storageKey }));
  const byteArray = await result.Body!.transformToByteArray();
  return Buffer.from(byteArray);
}

/**
 * FR-6.6: fetch an object's bytes server-side so app/api/items/[id]/stream
 * and app/api/gallery/[id]/files/[fileId] can proxy them same-origin,
 * instead of redirecting the browser to the storage origin directly.
 *
 * The redirect-to-storage-origin approach (still used for the plain
 * /download routes, where it's fine — a top-level navigation triggered by
 * clicking a download link isn't subject to CSP's frame-src/img-src/
 * media-src) breaks embedding the same URL in an <iframe>/<img>/<video> on
 * this app's own page: browsers evaluate framing/embedding restrictions
 * (CSP frame-src, and in practice stricter undocumented per-browser rules
 * around framing a cross-origin PDF viewer) against the final redirect
 * target's origin, not just this app's. That surfaced as a genuine bug —
 * confirmed live against a real browser and a real SeaweedFS endpoint — as
 * a PDF that downloaded correctly but rendered as "This content is
 * blocked" inside the in-page viewer's <iframe>, even with the storage
 * origin already allow-listed in every relevant CSP directive. Proxying
 * the bytes through this same-origin route sidesteps the whole class of
 * cross-origin-embedding restrictions rather than chasing each browser's
 * specific rule.
 *
 * `range` is the incoming request's Range header (if any), forwarded to
 * S3/MinIO's own Range support so a <video>/<audio> element can still seek
 * without the proxy buffering the whole file — only the requested byte
 * range is read from storage and forwarded.
 */
export async function getObjectForStream(storageKey: string, range?: string | null) {
  const client = s3Client();
  const result = await client.send(
    new GetObjectCommand({ Bucket: bucket(), Key: storageKey, ...(range ? { Range: range } : {}) }),
  );
  return {
    body: result.Body as import('stream').Readable,
    contentType: result.ContentType ?? 'application/octet-stream',
    contentLength: result.ContentLength,
    contentRange: result.ContentRange,
    acceptRanges: result.AcceptRanges ?? 'bytes',
    statusCode: result.$metadata.httpStatusCode ?? (range ? 206 : 200),
  };
}
