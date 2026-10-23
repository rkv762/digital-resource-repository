'use client';

import { useEffect, useState } from 'react';

interface AuditRow {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  result: string;
  ipAddress: string | null;
  createdAt: string;
}

// FR-12.1: searchable audit log over the most recent 180 days (the server
// clamps any requested range to that window — the 3-year archive beyond it is
// retained, not online-searchable, per lib/audit-retention.ts).
// FR-12.2: this page shows exactly the role-scoped slice the server returns
// (lib/raci.ts) — an Admin sees every row, a Reviewer only review-stage
// actions, an Approver only approval-stage/review-schedule actions.
export default function AuditLogPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [window, setWindowRange] = useState<{ from: string; to: string } | null>(null);
  const [loginType, setLoginType] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const params = new URLSearchParams();
    if (from) params.set('from', new Date(from).toISOString());
    if (to) params.set('to', new Date(to).toISOString());
    const res = await fetch(`/api/admin/audit-log?${params.toString()}`);
    if (!res.ok) {
      setError('Could not load the audit log (Admin/Reviewer/Approver login required).');
      return;
    }
    const data = await res.json();
    setRows(data.events);
    setWindowRange(data.window);
    setLoginType(data.loginType);
    setError(null);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Audit log (FR-12.1/FR-12.2)</h1>
      <p className="text-sm text-slate-600">
        {loginType ? `Showing the actions relevant to your role (${loginType}).` : ''} Retained at least 3 years;
        only the most recent 180 days are searchable here.
        {window && (
          <> Search window: {new Date(window.from).toLocaleDateString()} – {new Date(window.to).toLocaleDateString()}.</>
        )}
      </p>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded border border-slate-300 p-1" />
        </label>
        <label className="flex flex-col">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded border border-slate-300 p-1" />
        </label>
        <button onClick={load} className="rounded bg-brand-700 px-3 py-1 text-white">
          Search
        </button>
      </div>
      {error && <p className="text-red-700">{error}</p>}
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="py-1">When</th>
            <th>Action</th>
            <th>Target</th>
            <th>Actor</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-slate-100">
              <td className="py-1">{new Date(r.createdAt).toLocaleString()}</td>
              <td>{r.action}</td>
              <td>{r.targetType}{r.targetId ? `#${r.targetId.slice(0, 8)}` : ''}</td>
              <td>{r.actorId ? r.actorId.slice(0, 8) : 'anonymous'}</td>
              <td>{r.result}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && !error && <p className="text-sm text-slate-500">No events in this range for your role.</p>}
    </div>
  );
}
