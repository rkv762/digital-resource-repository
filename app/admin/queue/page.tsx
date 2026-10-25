'use client';

import { FormEvent, useEffect, useState } from 'react';

interface QueueItem {
  id: string;
  module: string;
  title: string;
  summary: string | null;
  sourceOrganisationName: string;
  rightsDeclaration: boolean;
  state: string;
  files: Array<{ id: string; originalName: string; scanStatus: string }>;
  isExternalLink?: boolean;
  externalUrl?: string | null;
}

// FR-4.2: Admin queue — every submission lands here first, full view/edit
// before forwarding to Reviewer (with FR-2.9 recusal applied server-side)
// or returning to the submitter.
export default function AdminQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [moduleFilter, setModuleFilter] = useState('');
  const [comments, setComments] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const url = `/api/content/queue${moduleFilter ? `?module=${moduleFilter}` : ''}`;
    const res = await fetch(url);
    if (res.ok) setItems((await res.json()).items);
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleFilter]);

  async function act(id: string, action: 'forward' | 'return') {
    setMessage(null);
    const res = await fetch(`/api/content/${id}/admin-action?action=${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: comments[id] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.message ?? data.error ?? 'Action failed.');
    refresh();
  }

  function onFilterSubmit(e: FormEvent) {
    e.preventDefault();
    refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Admin content queue (awaiting first review)</h1>
      <form onSubmit={onFilterSubmit} className="flex gap-2">
        <input
          placeholder="Filter by module key"
          className="rounded border border-slate-300 px-3 py-1 text-sm"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
        />
      </form>
      {message && <p className="text-sm text-red-700">{message}</p>}
      {items.length === 0 && <p className="text-slate-600">Nothing awaiting first review.</p>}
      <ul className="space-y-4">
        {items.map((item) => (
          <li key={item.id} className="rounded border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{item.title}</h2>
              <span className="text-xs text-slate-500">{item.module}</span>
            </div>
            <p className="text-sm text-slate-600">{item.summary}</p>
            <p className="text-xs text-slate-500">Source: {item.sourceOrganisationName}</p>
            <p className="text-xs">
              Rights declaration: {item.rightsDeclaration ? 'confirmed' : 'MISSING'}
            </p>
            {item.isExternalLink && item.externalUrl && (
              <p className="text-xs text-slate-500">
                External link:{' '}
                <a href={item.externalUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline">
                  {item.externalUrl}
                </a>
              </p>
            )}
            {item.files?.map((f) => (
              <p key={f.id} className="text-xs text-slate-500">
                File: {f.originalName} — scan: {f.scanStatus}
                {f.scanStatus === 'CLEAN' && (
                  <>
                    {' — '}
                    <a
                      href={`/api/content/${item.id}/files/${f.id}/preview`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-brand-700 underline"
                    >
                      View file
                    </a>
                  </>
                )}
              </p>
            ))}
            <textarea
              placeholder="Comment (optional)"
              className="mt-2 w-full rounded border border-slate-300 px-2 py-1 text-sm"
              value={comments[item.id] ?? ''}
              onChange={(e) => setComments({ ...comments, [item.id]: e.target.value })}
            />
            <div className="mt-2 flex gap-2">
              <button onClick={() => act(item.id, 'forward')} className="rounded bg-slate-900 px-3 py-1 text-sm text-white">
                Forward to Reviewer
              </button>
              <button onClick={() => act(item.id, 'return')} className="rounded border border-slate-300 px-3 py-1 text-sm">
                Return to submitter
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
