'use client';

import { useEffect, useState } from 'react';

interface Synonym {
  id: string;
  term: string;
  synonyms: string[];
}

// FR-5.4/FR-5.6: Admin manages sector synonyms/abbreviations without a
// redeploy (e.g. "AT&C loss" <-> "aggregate technical and commercial loss").
export default function SearchSynonymsPage() {
  const [rows, setRows] = useState<Synonym[]>([]);
  const [term, setTerm] = useState('');
  const [synonyms, setSynonyms] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/admin/search-synonyms');
    if (res.ok) setRows((await res.json()).synonyms);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function add() {
    const list = synonyms.split(',').map((s) => s.trim()).filter(Boolean);
    if (!term.trim() || list.length === 0) {
      setMessage('Enter a term and at least one synonym/abbreviation (comma-separated).');
      return;
    }
    const res = await fetch('/api/admin/search-synonyms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ term, synonyms: list }),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? 'Saved.' : data.error ?? 'Failed.');
    if (res.ok) {
      setTerm('');
      setSynonyms('');
      refresh();
    }
  }

  async function remove(id: string) {
    await fetch(`/api/admin/search-synonyms/${id}`, { method: 'DELETE' });
    refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Search synonyms (FR-5.4)</h1>
      <p className="text-sm text-slate-600">
        Equivalent terms are OR&apos;d together during search in both directions — e.g. a search for
        &quot;AT&amp;C loss&quot; also matches content indexed only under &quot;aggregate technical and commercial loss&quot;.
      </p>
      {message && <p className="text-sm text-slate-700">{message}</p>}
      <div className="flex gap-2">
        <input
          className="rounded border border-slate-300 px-2 py-1 text-sm"
          placeholder="Canonical term, e.g. AT&C loss"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <input
          className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
          placeholder="Synonyms, comma-separated"
          value={synonyms}
          onChange={(e) => setSynonyms(e.target.value)}
        />
        <button onClick={add} className="rounded bg-brand-700 px-3 py-1 text-sm text-white">
          Add
        </button>
      </div>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="py-2">Term</th>
            <th>Synonyms</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-100">
              <td className="py-2">{row.term}</td>
              <td>{row.synonyms.join(', ')}</td>
              <td>
                <button onClick={() => remove(row.id)} className="text-xs text-red-700">
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
