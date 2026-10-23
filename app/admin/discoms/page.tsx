'use client';

import { FormEvent, useEffect, useState } from 'react';

interface Discom {
  id: string;
  name: string;
  officialEmailDomain: string;
}

// FR-1.6: Admin-maintained master list of recognised Discoms.
export default function AdminDiscomsPage() {
  const [discoms, setDiscoms] = useState<Discom[]>([]);
  const [form, setForm] = useState({ name: '', officialEmailDomain: '' });
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/admin/discoms');
    if (res.ok) setDiscoms((await res.json()).discoms);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/admin/discoms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setForm({ name: '', officialEmailDomain: '' });
      refresh();
    } else {
      setMessage(data.error ?? 'Could not add Discom.');
    }
  }

  async function remove(id: string) {
    await fetch(`/api/admin/discoms/${id}`, { method: 'DELETE' });
    refresh();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Recognised Discoms</h1>
      <form onSubmit={onSubmit} className="flex max-w-xl gap-2">
        <input
          placeholder="Discom name"
          required
          className="w-1/2 rounded border border-slate-300 px-3 py-2"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          placeholder="official-domain.gov.in"
          required
          className="w-1/2 rounded border border-slate-300 px-3 py-2"
          value={form.officialEmailDomain}
          onChange={(e) => setForm({ ...form, officialEmailDomain: e.target.value })}
        />
        <button className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white">Add</button>
      </form>
      {message && <p className="text-sm text-red-600">{message}</p>}
      <table className="w-full text-left text-sm">
        <tbody>
          {discoms.map((d) => (
            <tr key={d.id} className="border-b border-slate-100">
              <td className="py-2">{d.name}</td>
              <td>{d.officialEmailDomain}</td>
              <td>
                <button className="text-red-700 underline" onClick={() => remove(d.id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
