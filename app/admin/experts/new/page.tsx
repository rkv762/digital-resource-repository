'use client';

import { FormEvent, useState } from 'react';

const CONSENTABLE = ['name', 'presentOrganisation', 'yearsOfExperience', 'email', 'areasOfExpertise', 'supportingCredentials'];

// FR-8.1/8.2: Admin enters the expert's profile on their behalf and records
// which fields the expert consented to display — only those fields will
// ever appear on the published profile (enforced at render time, see
// lib/expert-consent.ts), regardless of what's captured here.
export default function NewExpertPage() {
  const [form, setForm] = useState({
    name: '', presentOrganisation: '', isDiscomOrganisation: false, yearsOfExperience: 0,
    email: '', areasOfExpertise: '', supportingCredentials: '',
  });
  const [consentFields, setConsentFields] = useState<string[]>(CONSENTABLE);
  const [message, setMessage] = useState<string | null>(null);

  function toggleConsent(field: string) {
    setConsentFields((prev) => (prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/experts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        yearsOfExperience: Number(form.yearsOfExperience),
        areasOfExpertise: form.areasOfExpertise.split(',').map((s) => s.trim()).filter(Boolean),
        consentFields,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? 'Expert profile created as a draft.' : (data.message ?? 'Could not create the profile.'));
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">New Expert profile</h1>
      {message && <p className="text-sm text-slate-700">{message}</p>}
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm">Name
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="block text-sm">Present organisation
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.presentOrganisation} onChange={(e) => setForm({ ...form, presentOrganisation: e.target.value })} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isDiscomOrganisation} onChange={(e) => setForm({ ...form, isDiscomOrganisation: e.target.checked })} />
          Present organisation is a Discom
        </label>
        <label className="block text-sm">Years of experience
          <input type="number" min={0} required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.yearsOfExperience} onChange={(e) => setForm({ ...form, yearsOfExperience: Number(e.target.value) })} />
        </label>
        <label className="block text-sm">Email
          <input type="email" required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="block text-sm">Area(s) of expertise (comma-separated, Appendix B)
          <input required className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.areasOfExpertise} onChange={(e) => setForm({ ...form, areasOfExpertise: e.target.value })} />
        </label>
        <label className="block text-sm">Supporting credentials (optional)
          <textarea className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={form.supportingCredentials} onChange={(e) => setForm({ ...form, supportingCredentials: e.target.value })} />
        </label>

        <fieldset className="rounded border border-slate-200 p-3">
          <legend className="text-sm font-medium">Fields the expert consented to display (FR-8.2)</legend>
          {CONSENTABLE.map((f) => (
            <label key={f} className="mt-1 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={consentFields.includes(f)} onChange={() => toggleConsent(f)} />
              {f}
            </label>
          ))}
        </fieldset>

        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Create draft</button>
      </form>
    </div>
  );
}
