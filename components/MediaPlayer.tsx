'use client';

// FR-6.6: in-browser rendering dispatch by format.
//  - PDF and images render directly in the browser (native <iframe>/<img>).
//  - MP4/MP3 stream in an embedded <video>/<audio> player against
//    app/api/items/[id]/stream, which redirects to a signed URL that
//    supports HTTP range requests — no full download required first.
//  - Office formats (DOC/DOCX/PPT/PPTX/XLS/XLSX) need a real Office-to-PDF
//    conversion step (LibreOffice/unoconv or a cloud service) that this
//    sandbox has no service for; see docs/implementation-status.md. The
//    pluggable hook is `previewPdfUrl` — when a conversion pipeline is wired
//    in, pass the converted PDF's URL and this component renders it exactly
//    like a native PDF. Until then it shows "preview unavailable" rather
//    than crashing or faking a broken embed.
export interface MediaPlayerProps {
  itemId: string;
  mimeType: string;
  originalName: string;
  previewPdfUrl?: string | null; // set once an Office-to-PDF conversion pipeline exists
  // FR-7.5: the Gallery (TechnologyListing files) streams from
  // /api/gallery/[id]/files/[fileId] rather than /api/items/[id]/stream — this
  // lets the same player serve both without a ContentItem-specific URL baked in.
  streamUrlOverride?: string;
}

const OFFICE_MIME_TYPES = new Set([
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export default function MediaPlayer({ itemId, mimeType, originalName, previewPdfUrl, streamUrlOverride }: MediaPlayerProps) {
  const streamUrl = streamUrlOverride ?? `/api/items/${itemId}/stream`;

  if (mimeType === 'application/pdf') {
    return <iframe title={originalName} src={streamUrl} className="h-[80vh] w-full rounded border border-slate-200" />;
  }

  if (mimeType.startsWith('image/')) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={streamUrl} alt={originalName} className="max-h-[80vh] w-auto rounded border border-slate-200" />;
  }

  if (mimeType === 'video/mp4') {
    return (
      <video controls className="w-full rounded border border-slate-200" preload="metadata">
        <source src={streamUrl} type="video/mp4" />
        Your browser does not support embedded video playback.
      </video>
    );
  }

  if (mimeType === 'audio/mpeg' || mimeType === 'audio/mp3') {
    return (
      <audio controls className="w-full" preload="metadata">
        <source src={streamUrl} type="audio/mpeg" />
        Your browser does not support embedded audio playback.
      </audio>
    );
  }

  if (OFFICE_MIME_TYPES.has(mimeType)) {
    if (previewPdfUrl) {
      return <iframe title={originalName} src={previewPdfUrl} className="h-[80vh] w-full rounded border border-slate-200" />;
    }
    return (
      <div className="rounded border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
        Preview unavailable for this file type in this environment (Office-to-PDF conversion is not configured —
        see docs/implementation-status.md). Please download the file instead.
      </div>
    );
  }

  return (
    <div className="rounded border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
      No in-browser preview for this file type. Please download it instead.
    </div>
  );
}
