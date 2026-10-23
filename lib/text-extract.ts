// FR-5.3: extract plain text from a born-digital document at upload/publish
// time, for full-text indexing (ContentItem.searchText -> searchVector via
// the DB trigger in prisma/migrations/20261023120000_fr5_fr6_search).
//
// OCR of scanned/image-only material is explicitly out of scope (FR-5.3:
// "OCR of scanned material shall be an optional, separately scoped item") —
// a scanned PDF with no text layer simply yields an empty string here, which
// is the correct, honest result: it still indexes on metadata (title,
// summary, source organisation) via the same tsvector, just not on body
// text. The architecture doesn't preclude adding OCR later: a future OCR
// step would just populate the same `searchText` field before this module
// is called, or replace an empty result from here.

// Import the inner lib module directly, not the package's `index.js` — that
// file's top-level debug block (`if (!module.parent) { ...reads a fixture
// PDF from disk... }`) misfires under Next.js's webpack bundling (module.parent
// is undefined in a bundled module), which otherwise crashes `next build`
// trying to open a test fixture that isn't shipped. lib/pdf-parse.js itself
// has no such code.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';

const MAX_EXTRACT_CHARS = 200_000; // keep the indexed text (and DB row) bounded for very large documents

export async function extractTextFromFile(buffer: Buffer, mimeType: string): Promise<string> {
  try {
    if (mimeType === 'application/pdf') {
      const result = await pdfParse(buffer);
      return (result.text ?? '').slice(0, MAX_EXTRACT_CHARS);
    }

    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimeType === 'application/msword'
    ) {
      const result = await mammoth.extractRawText({ buffer });
      return (result.value ?? '').slice(0, MAX_EXTRACT_CHARS);
    }

    if (mimeType.startsWith('text/')) {
      return buffer.toString('utf8').slice(0, MAX_EXTRACT_CHARS);
    }

    // XLS/XLSX/PPT/PPTX and other formats: no lightweight pure-JS extractor
    // wired in this phase. Metadata (title/summary/source org) still indexes
    // via the tsvector trigger; body-text search for these formats is a
    // documented gap, not a silent failure (see implementation-status.md).
    return '';
  } catch (err) {
    // Fail open on extraction (never block an upload because text extraction
    // choked on a malformed/encrypted file) — just log and index metadata only.
    console.error('[text-extract] failed', { mimeType, err });
    return '';
  }
}
