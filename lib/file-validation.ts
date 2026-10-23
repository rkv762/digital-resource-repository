import type { FileFormatGroup, ModuleKey } from '@prisma/client';

// FR-3.5: per-format-group size limits, configurable by Admin via
// SystemConfig (key 'content.fileLimits') without a redeploy; these are
// the defaults used when no override is stored.
// FR-3.12: files over the chunked-upload threshold must use resumable
// multipart upload; files over the hard per-format limit are rejected
// before any upload begins.

export const DEFAULT_FILE_LIMITS_BYTES: Record<FileFormatGroup, number> = {
  DOCUMENT: 25 * 1024 * 1024,
  IMAGE: 20 * 1024 * 1024,
  MEDIA: 1024 * 1024 * 1024,
};

export const CHUNKED_UPLOAD_THRESHOLD_BYTES = 100 * 1024 * 1024; // FR-3.12

const DOCUMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx'];
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png'];
const MEDIA_EXTENSIONS = ['mp4', 'mp3']; // scorm handled separately below (it is also a .zip)

// FR-3.8/FR-3.5c: SCORM packages are a zip, but only permitted in the
// Training Material module or the Tech Gallery — everywhere else a .zip
// upload is rejected outright (not merely mis-classified).
const SCORM_ALLOWED_MODULES: ModuleKey[] = ['TRAINING_MATERIAL', 'TECH_GALLERY'];

export function extensionOf(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] ?? '' : '';
}

export function resolveFormatGroup(filename: string): FileFormatGroup | 'SCORM_ZIP' | null {
  const ext = extensionOf(filename);
  if (DOCUMENT_EXTENSIONS.includes(ext)) return 'DOCUMENT';
  if (IMAGE_EXTENSIONS.includes(ext)) return 'IMAGE';
  if (MEDIA_EXTENSIONS.includes(ext)) return 'MEDIA';
  if (ext === 'zip') return 'SCORM_ZIP';
  return null;
}

export interface FileValidationResult {
  ok: boolean;
  error?: string;
  formatGroup?: FileFormatGroup;
  requiresChunkedUpload?: boolean;
}

export function validateFile(params: {
  filename: string;
  sizeBytes: number;
  module: ModuleKey;
  limitsOverride?: Partial<Record<FileFormatGroup, number>>;
}): FileValidationResult {
  const { filename, sizeBytes, module, limitsOverride } = params;
  const limits = { ...DEFAULT_FILE_LIMITS_BYTES, ...limitsOverride };

  const resolved = resolveFormatGroup(filename);
  if (resolved === null) {
    return { ok: false, error: `Unsupported file type: .${extensionOf(filename)}` };
  }

  let formatGroup: FileFormatGroup;
  if (resolved === 'SCORM_ZIP') {
    if (!SCORM_ALLOWED_MODULES.includes(module)) {
      return {
        ok: false,
        error: 'SCORM packages (.zip) may only be uploaded to Training Material or the Tech Gallery.',
      };
    }
    formatGroup = 'MEDIA';
  } else {
    formatGroup = resolved;
  }

  const limit = limits[formatGroup];
  if (sizeBytes > limit) {
    return {
      ok: false,
      error: `File exceeds the ${formatGroup.toLowerCase()} size limit of ${Math.round(limit / (1024 * 1024))}MB.`,
    };
  }

  if (sizeBytes <= 0) {
    return { ok: false, error: 'File is empty.' };
  }

  return {
    ok: true,
    formatGroup,
    requiresChunkedUpload: sizeBytes > CHUNKED_UPLOAD_THRESHOLD_BYTES,
  };
}

/** Rejects a declared extension/mimeType mismatch before the file reaches the Admin queue (FR-3.11). */
const EXTENSION_MIME_MAP: Record<string, string[]> = {
  pdf: ['application/pdf'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  csv: ['text/csv', 'application/vnd.ms-excel'],
  ppt: ['application/vnd.ms-powerpoint'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  mp4: ['video/mp4'],
  mp3: ['audio/mpeg'],
  zip: ['application/zip', 'application/x-zip-compressed'],
};

export function mimeMatchesExtension(filename: string, mimeType: string): boolean {
  const ext = extensionOf(filename);
  const allowed = EXTENSION_MIME_MAP[ext];
  if (!allowed) return false;
  return allowed.includes(mimeType.toLowerCase());
}
