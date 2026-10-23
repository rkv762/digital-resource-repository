'use client';

import { FormEvent, useEffect, useState } from 'react';

// FR-7.2: Admin enters a Gallery listing on the provider's behalf — no
// self-service provider account exists (SRS 2.3). FR-7.8: the qualifying
// criteria is shown here as Admin-configurable guidance, not a hard
// validation (see lib/system-config.ts for why).
export default function NewGalleryListingPage() {
  const [criteria, setCriteria] = useState('');
  const [form, setForm] = useState({
    solutionName: '',
    providerOrganisation: '',
    subjectArea: '',
    profileText: '',
    fieldDeploymentEvidence: '',
    technicalValidationSummary: '',
    feeTerms: '',
  });
  const [message, setMessage] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/system-config/gallery-criteria')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setCriteria(d.criteria ?? ''))
      .catch(() => {});
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.message ?? 'Could not create the listing.');
      return;
    }
    setCreatedId(data.listing.id);
    setMessage('Listing created as a draft. Use the Admin queue to forward it for review.');
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">New Technology Demonstration Gallery entry</h1>
      {criteria && (
        <div className="rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
          <strong>Qualifying conditions (Admin guidance, FR-7.8 — revise via System Config):</strong>
          <p className="mt-1 whitespace-pre-wrap">{criteria}</p>
        </div>
      )}
      <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        FR-7.4: every Gallery listing is a <strong>paid placement</strong> and must be visibly
        disclosed as such. The detail page keeps the provider&apos;s own commercial claims and
        independently evidenced field-deployment facts in two visually distinct sections — fill
        the fields below accordingly; do not blend the two.
      </div>
      {message && <p className="text-sm text-slate-700">{message}</p>}
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm">
          Solution name
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.solutionName} onChange={(e) => setForm({ ...form, solutionName: e.target.value })} />
        </label>
        <label className="block text-sm">
          Provider organisation
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.providerOrganisation} onChange={(e) => setForm({ ...form, providerOrganisation: e.target.value })} />
        </label>
        <label className="block text-sm">
          Subject area / category (FR-7.6)
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.subjectArea} onChange={(e) => setForm({ ...form, subjectArea: e.target.value })} />
        </label>
        <label className="block text-sm">
          Provider&apos;s written profile (commercial claims — shown as "Provider&apos;s claims")
          <textarea required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" rows={4} value={form.profileText} onChange={(e) => setForm({ ...form, profileText: e.target.value })} />
        </label>
        <label className="block text-sm">
          Field-deployment evidence (independently evidenced facts)
          <textarea className="mt-1 w-full rounded border border-slate-300 px-2 py-1" rows={3} value={form.fieldDeploymentEvidence} onChange={(e) => setForm({ ...form, fieldDeploymentEvidence: e.target.value })} />
        </label>
        <label className="block text-sm">
          Technical validation summary (independently evidenced facts)
          <textarea className="mt-1 w-full rounded border border-slate-300 px-2 py-1" rows={3} value={form.technicalValidationSummary} onChange={(e) => setForm({ ...form, technicalValidationSummary: e.target.value })} />
        </label>
        <label className="block text-sm">
          Fee / paid-placement terms (internal record, disclosed generically on the public side per FR-7.4)
          <textarea className="mt-1 w-full rounded border border-slate-300 px-2 py-1" rows={2} value={form.feeTerms} onChange={(e) => setForm({ ...form, feeTerms: e.target.value })} />
        </label>
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Create draft</button>
      </form>
      {createdId && (
        <p className="text-sm text-slate-600">
          Created. Attach demo/supporting files from the listing&apos;s own page once file upload UI is wired, then
          forward it from <a className="underline" href="/admin/queue">the Admin queue</a>.
        </p>
      )}
    </div>
  );
}
