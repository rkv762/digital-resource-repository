'use client';

import { useEffect, useState } from 'react';

interface Expert {
  id: string;
  name?: string;
  presentOrganisation?: string;
  yearsOfExperience?: number;
  email?: string;
  areasOfExpertise?: string[];
  underUpdate: boolean;
  isDiscomOrganisation: boolean;
}

// FR-8.5: Experts module page — member-only, filterable by present
// organisation so a Discom can find its own recommended contacts per
// expertise area; a non-Discom expert is simply listed under their actual
// organisation name ("Other organisations/specific name if known" is the
// filter box itself — type any organisation, Discom or not).
export default function ExpertsPage() {
  const [experts, setExperts] = useState<Expert[]>([]);
  const [organisation, setOrganisation] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch(`/api/experts${organisation ? `?organisation=${encodeURIComponent(organisation)}` : ''}`);
    if (res.ok) setExperts((await res.json()).experts);
    else setError('Sign in as a Member to view the Experts directory.');
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Experts</h1>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <input
          placeholder="Filter by present organisation (Discom name, or any other organisation)"
          className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
          value={organisation}
          onChange={(e) => setOrganisation(e.target.value)}
        />
        <button onClick={load} className="rounded bg-slate-900 px-3 py-1 text-sm text-white">Filter</button>
      </div>
      <ul className="space-y-3">
        {experts.map((x) => (
          <li key={x.id} className="rounded border border-slate-200 p-3">
            {x.underUpdate && (
              <p className="mb-1 inline-block rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                Under update (FR-8.6) — showing the last approved version
              </p>
            )}
            {x.name && <h2 className="font-semibold">{x.name}</h2>}
            {x.presentOrganisation && <p className="text-sm text-slate-600">{x.presentOrganisation}</p>}
            {typeof x.yearsOfExperience === 'number' && <p className="text-xs text-slate-500">{x.yearsOfExperience} years of experience</p>}
            {x.email && <p className="text-xs text-slate-500">{x.email}</p>}
            {x.areasOfExpertise && <p className="text-xs text-slate-500">{x.areasOfExpertise.join(', ')}</p>}
          </li>
        ))}
        {experts.length === 0 && !error && <p className="text-sm text-slate-500">No published experts match.</p>}
      </ul>
    </div>
  );
}
