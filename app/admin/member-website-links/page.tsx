'use client';

import { FormEvent, useEffect, useState } from 'react';

interface Link { id: string; organisationName: string; websiteUrl: string }

// FR-8.7: direct website link to every member Discom + every other member
// organisation, Admin-maintained. Immediate CRUD — no FR-4 review workflow
// on this list (see the GET route's comment for why).
export default function MemberWebsiteLinksAdminPage() {
  const [links, setLinks] = useState<Link[]>([]);
  const [form, setForm] = useState({ organisationName: '', websiteUrl: '' });
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/go-to-discom-partner/website-links');
    if (res.ok) setLinks((await res.json()).links);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/go-to-discom-partner/website-links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.message ?? 'Could not add the link.');
    setForm({ organisationName: '', websiteUrl: '' });
    refresh();
  }

  async function remove(id: string) {
    await fetch(`/api/go-to-discom-partner/website-links/${id}`, { method: 'DELETE' });
    refresh();
  }

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-bold">Member website links</h1>
      {message && <p className="text-sm text-red-700">{message}</p>}
      <form onSubmit={add} className="flex gap-2">
        <input placeholder="Organisation name" required className="rounded border border-slate-300 px-2 py-1 text-sm" value={form.organisationName} onChange={(e) => setForm({ ...form, organisationName: e.target.value })} />
        <input placeholder="https://…" type="url" required className="rounded border border-slate-300 px-2 py-1 text-sm" value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} />
        <button type="submit" className="rounded bg-slate-900 px-3 py-1 text-sm text-white">Add</button>
      </form>
      <ul className="space-y-1">
        {links.map((l) => (
          <li key={l.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-sm">
            <span>{l.organisationName} — <a className="underline" href={l.websiteUrl} target="_blank" rel="noreferrer">{l.websiteUrl}</a></span>
            <button onClick={() => remove(l.id)} className="text-xs text-red-700">Remove</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
