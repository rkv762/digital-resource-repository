'use client';

import { useEffect, useState } from 'react';

interface Listing {
  id: string;
  solutionName: string;
  providerOrganisation: string;
  subjectArea: string;
  state: string;
  createdAt: string;
}

// FR-7.1/7.9: Technology Demonstration Gallery listing page — member-only
// (and privileged) per the shared guard in lib/rbac.ts / middleware.ts; an
// anonymous visitor never reaches this page or its data at all.
export default function GalleryListPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/gallery')
      .then(async (r) => (r.ok ? r.json() : Promise.reject(await r.json())))
      .then((d) => setListings(d.listings))
      .catch(() => setError('Sign in as a Member to view the Technology Demonstration Gallery.'));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Technology Demonstration Gallery</h1>
      <p className="text-sm text-slate-600">
        Every listing here is a disclosed paid placement (FR-7.4) — see each listing&apos;s page for
        the distinction between the provider&apos;s own claims and independently evidenced facts.
      </p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {listings.map((l) => (
          <a key={l.id} href={`/gallery/${l.id}`} className="block rounded border border-slate-200 p-4 hover:border-brand-400">
            <h2 className="font-semibold">{l.solutionName}</h2>
            <p className="text-sm text-slate-600">{l.providerOrganisation}</p>
            <p className="text-xs text-slate-500">{l.subjectArea}</p>
          </a>
        ))}
        {listings.length === 0 && !error && <p className="text-sm text-slate-500">No published listings yet.</p>}
      </div>
    </div>
  );
}
