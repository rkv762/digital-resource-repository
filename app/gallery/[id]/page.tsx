'use client';

import { useEffect, useState } from 'react';
import MediaPlayer from '@/components/MediaPlayer';

interface GalleryFile {
  id: string;
  mimeType: string;
  originalName: string;
}

interface Listing {
  id: string;
  solutionName: string;
  providerOrganisation: string;
  subjectArea: string;
  profileText: string;
  fieldDeploymentEvidence: string | null;
  technicalValidationSummary: string | null;
  state: string;
  createdAt: string;
  files: GalleryFile[];
}

// FR-7.4/7.5/7.6/7.9: Gallery detail page. FR-7.4's two requirements are both
// structural here, not just a label: a visible paid-placement disclosure
// banner, and the provider's own claims kept in a clearly separate section
// from independently evidenced field-deployment/technical-validation facts.
export default function GalleryDetailPage({ params }: { params: { id: string } }) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/gallery/${params.id}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(await r.json())))
      .then((d) => setListing(d.listing))
      .catch((e) => setError(e?.error ?? 'Not available.'));
  }, [params.id]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!listing) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="rounded border-2 border-amber-400 bg-amber-50 p-3 text-sm font-medium text-amber-900">
        PAID PLACEMENT — this listing was entered by ITPED on behalf of the provider as part of a
        paid Technology Demonstration Gallery entry (FR-7.4). Attribution below shows the provider
        organisation, category and date of listing (FR-7.6).
      </div>

      <div>
        <h1 className="text-2xl font-bold">{listing.solutionName}</h1>
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
          <div><dt className="inline font-medium">Provider: </dt><dd className="inline">{listing.providerOrganisation}</dd></div>
          <div><dt className="inline font-medium">Category: </dt><dd className="inline">{listing.subjectArea}</dd></div>
          <div><dt className="inline font-medium">Date of listing: </dt><dd className="inline">{new Date(listing.createdAt).toLocaleDateString()}</dd></div>
        </dl>
      </div>

      <section className="rounded border border-slate-300 p-4">
        <h2 className="font-semibold text-slate-900">Provider&apos;s own claims (not independently verified)</h2>
        <p className="mt-2 whitespace-pre-wrap text-slate-700">{listing.profileText}</p>
      </section>

      {(listing.fieldDeploymentEvidence || listing.technicalValidationSummary) && (
        <section className="rounded border-2 border-green-300 bg-green-50 p-4">
          <h2 className="font-semibold text-green-900">Independently evidenced field-deployment / validation facts</h2>
          {listing.fieldDeploymentEvidence && <p className="mt-2 whitespace-pre-wrap text-green-900">{listing.fieldDeploymentEvidence}</p>}
          {listing.technicalValidationSummary && <p className="mt-2 whitespace-pre-wrap text-green-900">{listing.technicalValidationSummary}</p>}
        </section>
      )}

      {listing.files.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Demo video and supporting files</h2>
          {listing.files.map((f) => (
            <MediaPlayer
              key={f.id}
              itemId={listing.id}
              mimeType={f.mimeType}
              originalName={f.originalName}
              streamUrlOverride={`/api/gallery/${listing.id}/files/${f.id}`}
            />
          ))}
        </section>
      )}
    </div>
  );
}
