import { describe, expect, it } from 'vitest';
import {
  CHUNKED_UPLOAD_THRESHOLD_BYTES,
  mimeMatchesExtension,
  resolveFormatGroup,
  validateFile,
} from '../lib/file-validation';

const MB = 1024 * 1024;

describe('lib/file-validation (FR-3.5, FR-3.8, FR-3.11, FR-3.12)', () => {
  it('resolves format groups by extension', () => {
    expect(resolveFormatGroup('report.pdf')).toBe('DOCUMENT');
    expect(resolveFormatGroup('photo.PNG')).toBe('IMAGE');
    expect(resolveFormatGroup('training.mp4')).toBe('MEDIA');
    expect(resolveFormatGroup('package.zip')).toBe('SCORM_ZIP');
    expect(resolveFormatGroup('virus.exe')).toBeNull();
  });

  it('accepts a document under its 25MB limit', () => {
    const result = validateFile({ filename: 'report.pdf', sizeBytes: 24 * MB, module: 'BEST_PRACTICES' });
    expect(result.ok).toBe(true);
    expect(result.formatGroup).toBe('DOCUMENT');
  });

  it('rejects a document over its 25MB limit', () => {
    const result = validateFile({ filename: 'report.pdf', sizeBytes: 26 * MB, module: 'BEST_PRACTICES' });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/document size limit/);
  });

  it('rejects an image over its 20MB limit', () => {
    const result = validateFile({ filename: 'photo.jpg', sizeBytes: 21 * MB, module: 'BEST_PRACTICES' });
    expect(result.ok).toBe(false);
  });

  it('accepts media under its 1GB limit', () => {
    const result = validateFile({ filename: 'training.mp4', sizeBytes: 900 * MB, module: 'TRAINING_MATERIAL' });
    expect(result.ok).toBe(true);
    expect(result.formatGroup).toBe('MEDIA');
  });

  it('FR-3.8: SCORM .zip only allowed in Training Material or Tech Gallery', () => {
    expect(validateFile({ filename: 'course.zip', sizeBytes: 10 * MB, module: 'TRAINING_MATERIAL' }).ok).toBe(true);
    expect(validateFile({ filename: 'course.zip', sizeBytes: 10 * MB, module: 'TECH_GALLERY' }).ok).toBe(true);
    const rejected = validateFile({ filename: 'course.zip', sizeBytes: 10 * MB, module: 'BEST_PRACTICES' });
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toMatch(/SCORM/);
  });

  it('rejects unsupported file types', () => {
    const result = validateFile({ filename: 'virus.exe', sizeBytes: 1 * MB, module: 'BEST_PRACTICES' });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Unsupported/);
  });

  it('rejects empty files', () => {
    expect(validateFile({ filename: 'a.pdf', sizeBytes: 0, module: 'BEST_PRACTICES' }).ok).toBe(false);
  });

  it('respects Admin-configured limit overrides (FR-3.5 configurability)', () => {
    const result = validateFile({
      filename: 'report.pdf',
      sizeBytes: 30 * MB,
      module: 'BEST_PRACTICES',
      limitsOverride: { DOCUMENT: 40 * MB },
    });
    expect(result.ok).toBe(true);
  });

  it('FR-3.12: flags files over the chunked-upload threshold', () => {
    const result = validateFile({
      filename: 'training.mp4',
      sizeBytes: CHUNKED_UPLOAD_THRESHOLD_BYTES + 1,
      module: 'TRAINING_MATERIAL',
    });
    expect(result.ok).toBe(true);
    expect(result.requiresChunkedUpload).toBe(true);
  });

  it('FR-3.11: mime type must match the declared extension', () => {
    expect(mimeMatchesExtension('report.pdf', 'application/pdf')).toBe(true);
    expect(mimeMatchesExtension('report.pdf', 'image/png')).toBe(false);
  });
});
