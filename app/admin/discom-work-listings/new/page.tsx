'use client';

import { FormEvent, useEffect, useState } from 'react';

interface Org { id: string; name: string; isDiscom: boolean }

// FR-8.9: Admin enters a Discom work listing on the Discom's behalf
// (Appendix E: Discom name, area of work, work title, point-of-contact email).
export default function NewDiscomWorkListingPage() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [form, setForm] = useState({ organisationId: '', areaOfWork: 'RESEARCH', workTitle: '', pointOfContactEmail: '' });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/organisations').then((r) => (r.ok ? r.json() : null)).then((d) => d && setOrgs(d.organisations));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/go-to-discom-partner/work-listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? 'Work listing created as a draft.' : (data.message ?? 'Could not create the listing.'));
  }

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-bold">New Discom work listing (Go-To Discom Partner)</h1>
      {message && <p className="text-sm text-slate-700">{message}</p>}
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm">Discom / member organisation
          <select required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.organisationId} onChange={(e) => setForm({ ...form, organisationId: e.target.value })}>
            <option value="">Select…</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}{o.isDiscom ? '' : ' (non-Discom member)'}</option>)}
          </select>
        </label>
        <label className="block text-sm">Area of work
          <select className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.areaOfWork} onChange={(e) => setForm({ ...form, areaOfWork: e.target.value })}>
            <option value="RESEARCH">Research</option>
            <option value="PILOT">Pilot</option>
            <option value="DEPLOYMENT">Deployment</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="block text-sm">Work title
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.workTitle} onChange={(e) => setForm({ ...form, workTitle: e.target.value })} />
        </label>
        <label className="block text-sm">Point of contact email
          <input type="email" required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.pointOfContactEmail} onChange={(e) => setForm({ ...form, pointOfContactEmail: e.target.value })} />
        </label>
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Create draft</button>
      </form>
    </div>
  );
}
