'use client';

import { useEffect, useState } from 'react';

interface WorkListing {
  id: string;
  areaOfWork: string;
  workTitle: string;
  pointOfContactEmail: string;
  organisation?: { name: string };
}

interface WebsiteLink {
  id: string;
  organisationName: string;
  websiteUrl: string;
}

// FR-8.7/8.8/8.9: Go-To Discom Partner module page — member-only directory
// of website links to every member Discom/organisation, plus published
// Discom work listings (research/pilot/deployment/other).
export default function GoToDiscomPartnerPage() {
  const [links, setLinks] = useState<WebsiteLink[]>([]);
  const [listings, setListings] = useState<WorkListing[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/go-to-discom-partner/website-links').then((r) => (r.ok ? r.json() : Promise.reject())),
      fetch('/api/go-to-discom-partner/work-listings').then((r) => (r.ok ? r.json() : Promise.reject())),
    ])
      .then(([l, w]) => {
        setLinks(l.links);
        setListings(w.listings);
      })
      .catch(() => setError('Sign in as a Member to view Go-To Discom Partner.'));
  }, []);

  if (error) return <p className="text-sm text-red-700">{error}</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Go-To Discom Partner</h1>
        <p className="text-sm text-slate-600">Direct links to every member Discom and other member organisation.</p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {links.map((l) => (
            <li key={l.id} className="rounded border border-slate-200 p-2 text-sm">
              <a href={l.websiteUrl} target="_blank" rel="noreferrer" className="underline">{l.organisationName}</a>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="text-lg font-semibold">Discom work listings</h2>
        <ul className="mt-2 space-y-2">
          {listings.map((w) => (
            <li key={w.id} className="rounded border border-slate-200 p-3 text-sm">
              <p className="font-medium">{w.workTitle}</p>
              <p className="text-slate-600">{w.organisation?.name} — {w.areaOfWork}</p>
              <p className="text-xs text-slate-500">Contact: {w.pointOfContactEmail}</p>
            </li>
          ))}
          {listings.length === 0 && <p className="text-sm text-slate-500">No published work listings yet.</p>}
        </ul>
      </div>
    </div>
  );
}
