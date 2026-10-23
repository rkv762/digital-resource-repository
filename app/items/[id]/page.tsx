'use client';

import { useEffect, useState } from 'react';
import ContentItemCard, { type ContentItemCardData } from '@/components/ContentItemCard';
import MediaPlayer from '@/components/MediaPlayer';
import ScormPlayer from '@/components/ScormPlayer';
import AidaEndorsedBadge from '@/components/AidaEndorsedBadge';

interface FileInfo {
  id: string;
  mimeType: string;
  originalName: string;
  scanStatus: string;
}

interface ItemDetail extends ContentItemCardData {
  isExternalLink?: boolean;
  externalUrl?: string | null;
  files?: FileInfo[];
  isTeaser?: boolean;
  teaserLabel?: string;
}

const SCORM_ZIP_MIME = 'application/zip';

// FR-6.3/FR-6.4/FR-6.6/FR-6.7: item detail page — metadata, in-browser
// viewer dispatch, download + count, useful/not-useful feedback, related items.
export default function ItemDetailPage({ params }: { params: { id: string } }) {
  const [item, setItem] = useState<ItemDetail | null>(null);
  const [related, setRelated] = useState<ContentItemCardData[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [comment, setComment] = useState('');

  useEffect(() => {
    fetch(`/api/items/${params.id}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(await r.json())))
      .then((data) => {
        setItem(data.item);
        setRelated(data.related);
      })
      .catch((e) => setError(e?.error ?? 'Failed to load item.'));
  }, [params.id]);

  async function submitFeedback(useful: boolean) {
    const res = await fetch(`/api/items/${params.id}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ useful, comment: comment || undefined }),
    });
    setFeedbackMessage(res.ok ? 'Thanks — your feedback was recorded (FR-6.7).' : 'Could not record feedback (sign in as a Member).');
  }

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!item) return <p className="text-sm text-slate-500">Loading…</p>;

  // FR-13.3: a Restricted item with publicTeaser=YES is served to an
  // anonymous visitor as a teaser — title/Category/Subcategory/source
  // organisation/year/summary only, no file/preview/download reference at
  // all (not merely hidden on this page — the API response itself never
  // includes one). Render that strictly limited view, not the full page.
  if (item.isTeaser) {
    return (
      <div className="max-w-xl space-y-4 rounded border border-dashed border-slate-300 bg-slate-50 p-6">
        <h1 className="text-2xl font-bold text-slate-800">{item.title}</h1>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
          <div><dt className="inline font-medium">Year of original publication: </dt><dd className="inline">{item.yearOfOriginalPublication}</dd></div>
          <div><dt className="inline font-medium">Source organisation: </dt><dd className="inline">{item.sourceOrganisationName}</dd></div>
        </dl>
        {item.summary && <p className="text-slate-700">{item.summary}</p>}
        <p className="font-medium text-brand-700">{item.teaserLabel ?? 'Available to member Discoms — log in'}</p>
        <a href="/login" className="inline-block rounded bg-brand-700 px-4 py-2 text-sm text-white">
          Member Login
        </a>
      </div>
    );
  }

  const file = item.files?.[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{item.title}</h1>
        {item.aidaEndorsed && <div className="mt-1"><AidaEndorsedBadge /></div>}
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
          <div><dt className="inline font-medium">Date posted: </dt><dd className="inline">{item.datePosted ? new Date(item.datePosted).toLocaleDateString() : '—'}</dd></div>
          <div><dt className="inline font-medium">Year of original publication: </dt><dd className="inline">{item.yearOfOriginalPublication}</dd></div>
          <div><dt className="inline font-medium">Source organisation: </dt><dd className="inline">{item.sourceOrganisationName}</dd></div>
          <div><dt className="inline font-medium">Downloads: </dt><dd className="inline">{item.downloadCount ?? 0}</dd></div>
        </dl>
        {item.summary && <p className="mt-3 text-slate-700">{item.summary}</p>}
      </div>

      {item.isExternalLink && item.externalUrl && (
        <a href={item.externalUrl} target="_blank" rel="noreferrer" className="text-brand-700 underline">
          Open external link
        </a>
      )}

      {file && (
        <div className="space-y-2">
          {file.mimeType === SCORM_ZIP_MIME ? (
            <ScormPlayer itemId={item.id} scormVersion="1.2" launchUrl={null} />
          ) : (
            <MediaPlayer itemId={item.id} mimeType={file.mimeType} originalName={file.originalName} />
          )}
          <a
            href={`/api/items/${item.id}/download`}
            className="inline-block rounded bg-brand-700 px-3 py-1 text-sm text-white"
          >
            Download ({item.downloadCount ?? 0} total downloads)
          </a>
        </div>
      )}

      <div className="rounded border border-slate-200 p-4">
        <h2 className="font-semibold">Was this useful? (FR-6.7)</h2>
        <textarea
          className="mt-2 w-full rounded border border-slate-300 p-2 text-sm"
          placeholder="Optional comment (visible only to Admin/Reviewer/Approver)"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="mt-2 flex gap-2">
          <button onClick={() => submitFeedback(true)} className="rounded border border-slate-300 px-3 py-1 text-sm">
            Useful
          </button>
          <button onClick={() => submitFeedback(false)} className="rounded border border-slate-300 px-3 py-1 text-sm">
            Not useful
          </button>
        </div>
        {feedbackMessage && <p className="mt-2 text-sm text-slate-600">{feedbackMessage}</p>}
      </div>

      {related.length > 0 && (
        <div>
          <h2 className="font-semibold">Related content</h2>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {related.map((r) => (
              <ContentItemCard key={r.id} item={r} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
