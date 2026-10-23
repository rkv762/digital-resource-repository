'use client';

import { FormEvent, useEffect, useState } from 'react';

interface Subcategory {
  id: string;
  module: string;
  name: string;
  isActive: boolean;
}

const MODULES = [
  'RESEARCH_STUDY_REPORTS',
  'BEST_PRACTICES',
  'CASE_STUDIES',
  'TRAINING_MATERIAL',
  'EXPERTS',
  'GO_TO_DISCOM_PARTNER',
  'TECH_GALLERY',
];

const ALL_FUNCTIONAL_GROUPS = [
  'ASSET_OPERATIONS',
  'NETWORK_OPERATIONS',
  'SYSTEM_OPERATIONS',
  'BUSINESS_OPERATIONS',
  'CUSTOMER_EXPERIENCE',
  'CYBERSECURITY',
];

// FR-3.10: Subcategory CRUD (add/rename/retire) without a redeploy, plus the
// Functional Group "offered values" config and FR-3.5 file size limits —
// all Admin-settable SystemConfig, grouped on one page since they're the
// same kind of taxonomy administration.
export default function SubcategoriesAdminPage() {
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [newSub, setNewSub] = useState({ module: MODULES[0], name: '' });
  const [offered, setOffered] = useState<string[]>(ALL_FUNCTIONAL_GROUPS);
  const [limits, setLimits] = useState<{ DOCUMENT?: number; IMAGE?: number; MEDIA?: number }>({});
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const [subsRes, fgRes, limitsRes] = await Promise.all([
      fetch('/api/admin/subcategories'),
      fetch('/api/admin/functional-groups'),
      fetch('/api/admin/file-limits'),
    ]);
    if (subsRes.ok) setSubcategories((await subsRes.json()).subcategories);
    if (fgRes.ok) setOffered((await fgRes.json()).offered);
    if (limitsRes.ok) setLimits((await limitsRes.json()).limits);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function addSubcategory(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/subcategories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSub),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.error ?? 'Could not create subcategory.');
    else setNewSub({ module: MODULES[0], name: '' });
    refresh();
  }

  async function rename(id: string, name: string) {
    await fetch(`/api/admin/subcategories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    refresh();
  }

  async function toggleRetired(sub: Subcategory) {
    await fetch(`/api/admin/subcategories/${sub.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !sub.isActive }),
    });
    refresh();
  }

  async function saveOffered() {
    await fetch('/api/admin/functional-groups', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groups: offered }),
    });
    setMessage('Functional Group offered values saved.');
  }

  async function saveLimits() {
    await fetch('/api/admin/file-limits', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(limits),
    });
    setMessage('File size limits saved.');
  }

  return (
    <div className="space-y-10">
      <h1 className="text-xl font-bold">Taxonomy administration</h1>
      {message && <p className="text-sm text-slate-700">{message}</p>}

      <section className="space-y-3">
        <h2 className="font-semibold">Subcategories</h2>
        <form onSubmit={addSubcategory} className="flex gap-2">
          <select
            className="rounded border border-slate-300 px-2 py-1 text-sm"
            value={newSub.module}
            onChange={(e) => setNewSub({ ...newSub, module: e.target.value })}
          >
            {MODULES.map((m) => (
              <option key={m} value={m}>{m.replaceAll('_', ' ')}</option>
            ))}
          </select>
          <input
            placeholder="Subcategory name"
            required
            className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
            value={newSub.name}
            onChange={(e) => setNewSub({ ...newSub, name: e.target.value })}
          />
          <button className="rounded bg-slate-900 px-3 py-1 text-sm text-white">Add</button>
        </form>
        <table className="w-full text-left text-sm">
          <tbody>
            {subcategories.map((sub) => (
              <tr key={sub.id} className="border-b border-slate-100">
                <td className="py-1 text-xs text-slate-500">{sub.module}</td>
                <td>
                  <input
                    defaultValue={sub.name}
                    onBlur={(e) => e.target.value !== sub.name && rename(sub.id, e.target.value)}
                    className="rounded border border-transparent px-1 py-0.5 hover:border-slate-300"
                  />
                </td>
                <td>{sub.isActive ? 'Active' : 'Retired'}</td>
                <td>
                  <button onClick={() => toggleRetired(sub)} className="rounded border border-slate-300 px-2 py-0.5 text-xs">
                    {sub.isActive ? 'Retire' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Functional Group — offered values</h2>
        <p className="text-xs text-slate-500">
          FunctionalGroup is a fixed enum (changing its values needs a migration); this controls which of the
          fixed values are currently offered on the submission form.
        </p>
        {ALL_FUNCTIONAL_GROUPS.map((g) => (
          <label key={g} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={offered.includes(g)}
              onChange={(e) =>
                setOffered(e.target.checked ? [...offered, g] : offered.filter((x) => x !== g))
              }
            />
            {g.replaceAll('_', ' ')}
          </label>
        ))}
        <button onClick={saveOffered} className="rounded bg-slate-900 px-3 py-1 text-sm text-white">Save</button>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">File size limits (bytes)</h2>
        {(['DOCUMENT', 'IMAGE', 'MEDIA'] as const).map((group) => (
          <div key={group} className="flex items-center gap-2 text-sm">
            <label className="w-24">{group}</label>
            <input
              type="number"
              className="rounded border border-slate-300 px-2 py-1"
              value={limits[group] ?? ''}
              onChange={(e) => setLimits({ ...limits, [group]: Number(e.target.value) })}
            />
          </div>
        ))}
        <button onClick={saveLimits} className="rounded bg-slate-900 px-3 py-1 text-sm text-white">Save</button>
      </section>
    </div>
  );
}
