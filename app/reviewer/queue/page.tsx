'use client';

import { useEffect, useState } from 'react';

interface QueueItem {
  id: string;
  module: string;
  title: string;
  summary: string | null;
  sourceOrganisationName: string;
  rightsDeclaration: boolean;
  state: string;
  aidaEndorsedCandidate?: boolean;
  accessTier?: string;
  publicTeaser?: string;
  files: Array<{ id: string; originalName: string; scanStatus: string }>;
  isExternalLink?: boolean;
  externalUrl?: string | null;
}

// FR-4.3: Reviewer queue (UNDER_REVIEW items assigned to this Reviewer).
// The FR-3.9 rights declaration is shown prominently before any forward.
export default function ReviewerQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [aidaCandidate, setAidaCandidate] = useState<Record<string, boolean>>({});
  const [publicTeaser, setPublicTeaser] = useState<Record<string, 'YES' | 'NO' | ''>>({});
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/content/queue');
    if (res.ok) setItems((await res.json()).items);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function act(id: string, decision: 'FORWARD' | 'RETURN') {
    setMessage(null);
    const res = await fetch(`/api/content/${id}/reviewer-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        comment: comments[id],
        ...(decision === 'FORWARD' ? { aidaEndorsedCandidate: !!aidaCandidate[id] } : {}),
        ...(decision === 'FORWARD' && publicTeaser[id] ? { publicTeaser: publicTeaser[id] } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.message ?? data.error ?? 'Action failed.');
    refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Reviewer queue</h1>
      {message && <p className="text-sm text-red-700">{message}</p>}
      {items.length === 0 && <p className="text-slate-600">Nothing assigned to you for review.</p>}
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
            <p
              className={`text-xs font-medium ${item.rightsDeclaration ? 'text-green-700' : 'text-red-700'}`}
            >
              Rights declaration (FR-3.9): {item.rightsDeclaration ? 'Confirmed by submitter' : 'NOT confirmed — do not forward'}
            </p>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!aidaCandidate[item.id]}
                onChange={(e) => setAidaCandidate({ ...aidaCandidate, [item.id]: e.target.checked })}
              />
              Flag as AIDA Endorsed candidate (FR-9.2 — advisory only; the Approver decides)
            </label>
            {item.accessTier === 'RESTRICTED' && (
              <div className="mt-2 text-sm">
                <label className="mr-2 font-medium">Public teaser (FR-13.4 — required before forwarding):</label>
                <select
                  value={publicTeaser[item.id] ?? item.publicTeaser ?? ''}
                  onChange={(e) => setPublicTeaser({ ...publicTeaser, [item.id]: e.target.value as 'YES' | 'NO' | '' })}
                  className="rounded border border-slate-300 px-2 py-1"
                >
                  <option value="">— not set —</option>
                  <option value="YES">Yes — show a teaser to anonymous visitors</option>
                  <option value="NO">No — fully hidden from anonymous visitors</option>
                </select>
              </div>
            )}
            <textarea
              placeholder="Written suggestions (shown on return)"
              className="mt-2 w-full rounded border border-slate-300 px-2 py-1 text-sm"
              value={comments[item.id] ?? ''}
              onChange={(e) => setComments({ ...comments, [item.id]: e.target.value })}
            />
            <div className="mt-2 flex gap-2">
              <button onClick={() => act(item.id, 'FORWARD')} className="rounded bg-slate-900 px-3 py-1 text-sm text-white">
                Forward to Approver
              </button>
              <button onClick={() => act(item.id, 'RETURN')} className="rounded border border-slate-300 px-3 py-1 text-sm">
                Return with suggestions
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
