'use client';

import { useEffect, useState } from 'react';
import AidaEndorsedBadge from '@/components/AidaEndorsedBadge';

interface QueueItem {
  id: string;
  module: string;
  title: string;
  summary: string | null;
  sourceOrganisationName: string;
  state: string;
  aidaEndorsedCandidate?: boolean;
  files: Array<{ id: string; originalName: string; scanStatus: string }>;
  isExternalLink?: boolean;
  externalUrl?: string | null;
}

// FR-4.4: Approver queue — confirm+publish (with/without AIDA Endorsed),
// reject, or return to Reviewer with suggestions.
export default function ApproverQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [aidaEndorsed, setAidaEndorsed] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/content/queue');
    if (res.ok) setItems((await res.json()).items);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function act(id: string, decision: 'APPROVE' | 'REJECT' | 'RETURN') {
    setMessage(null);
    const res = await fetch(`/api/content/${id}/approver-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, comment: comments[id], aidaEndorsed: !!aidaEndorsed[id] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.message ?? data.error ?? 'Action failed.');
    refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Approver queue</h1>
      {message && <p className="text-sm text-red-700">{message}</p>}
      {items.length === 0 && <p className="text-slate-600">Nothing pending approval.</p>}
      <ul className="space-y-4">
        {items.map((item) => (
          <li key={item.id} className="rounded border border-slate-200 p-4">
            <h2 className="font-semibold">{item.title}</h2>
            <p className="text-sm text-slate-600">{item.summary}</p>
            <p className="text-xs text-slate-500">Source: {item.sourceOrganisationName}</p>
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
            {item.aidaEndorsedCandidate && (
              <p className="mt-1"><AidaEndorsedBadge candidate /></p>
            )}
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!aidaEndorsed[item.id]}
                onChange={(e) => setAidaEndorsed({ ...aidaEndorsed, [item.id]: e.target.checked })}
              />
              Confirm AIDA Endorsed designation on publish (FR-9.1 — your decision alone; a
              Reviewer&apos;s candidate flag above is advisory only, you may publish without it)
            </label>
            <textarea
              placeholder="Suggestions (shown if returned to Reviewer)"
              className="mt-2 w-full rounded border border-slate-300 px-2 py-1 text-sm"
              value={comments[item.id] ?? ''}
              onChange={(e) => setComments({ ...comments, [item.id]: e.target.value })}
            />
            <div className="mt-2 flex gap-2">
              <button onClick={() => act(item.id, 'APPROVE')} className="rounded bg-slate-900 px-3 py-1 text-sm text-white">
                Confirm &amp; publish
              </button>
              <button onClick={() => act(item.id, 'RETURN')} className="rounded border border-slate-300 px-3 py-1 text-sm">
                Return to Reviewer
              </button>
              <button onClick={() => act(item.id, 'REJECT')} className="rounded border border-red-300 px-3 py-1 text-sm text-red-700">
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
