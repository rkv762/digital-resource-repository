'use client';

import { useEffect, useState } from 'react';

interface KpiSnapshot {
  generatedAt: string;
  launch: { totalPublishedItems: number; totalActiveMembers: number };
  usage: {
    totalViews: number;
    totalDownloads: number;
    totalSearches: number;
    zeroResultSearches: number;
    anonymousSearches: number;
    memberSearches: number;
    anonymousDownloads: number;
    memberDownloads: number;
    anonymousViews: number;
    memberViews: number;
  };
  contentQuality: { feedbackUsefulCount: number; feedbackNotUsefulCount: number; feedbackUsefulPercent: number | null };
  turnaround: { averageTotalHours: number | null; averageAdminHours: number | null; averageReviewerHours: number | null; averageApproverHours: number | null; sampleSize: number };
  storage: { totalRawBytes: number; baselineRawBytes: number; baselineWithOverheadBytes: number; percentOfRawBaseline: number | null };
  impact: Array<{ id: string; kpiName: string; value: number; unit: string | null; periodStart: string; periodEnd: string; notes: string | null }>;
}

function gb(bytes: number): string {
  return (bytes / 1_000_000_000).toFixed(2) + ' GB';
}

function hrs(h: number | null): string {
  return h === null ? '—' : `${h.toFixed(1)} h`;
}

// FR-11.3: launch/usage/content-quality/impact KPIs + storage-utilisation
// trend vs. the SRS 6.1 Year-1 baseline, with manual-entry impact KPIs shown
// alongside the computed ones. FR-13.8: usage is split public vs. Member.
export default function KpiDashboardPage() {
  const [snapshot, setSnapshot] = useState<KpiSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ kpiName: '', value: '', unit: '', periodStart: '', periodEnd: '', notes: '' });
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const res = await fetch('/api/admin/kpi');
    if (!res.ok) {
      setError('Could not load KPI data (Admin login required).');
      return;
    }
    setSnapshot(await res.json());
    setError(null);
  }

  useEffect(() => {
    load();
  }, []);

  async function submitManualEntry() {
    const res = await fetch('/api/admin/kpi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kpiName: form.kpiName,
        value: Number(form.value),
        unit: form.unit || undefined,
        periodStart: new Date(form.periodStart).toISOString(),
        periodEnd: new Date(form.periodEnd).toISOString(),
        notes: form.notes || undefined,
      }),
    });
    setMessage(res.ok ? 'Manual KPI entry recorded.' : 'Could not record entry — check the fields.');
    if (res.ok) {
      setForm({ kpiName: '', value: '', unit: '', periodStart: '', periodEnd: '', notes: '' });
      load();
    }
  }

  if (error) return <p className="text-red-700">{error}</p>;
  if (!snapshot) return <p className="text-slate-500">Loading…</p>;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">KPI dashboard (FR-11)</h1>
        <a href="/api/admin/kpi/export" className="rounded bg-brand-700 px-3 py-1 text-sm text-white">
          Export CSV (FR-11.4)
        </a>
      </div>

      <section>
        <h2 className="font-semibold">Launch</h2>
        <dl className="mt-1 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-slate-500">Published items</dt><dd className="text-lg">{snapshot.launch.totalPublishedItems}</dd></div>
          <div><dt className="text-slate-500">Active Members</dt><dd className="text-lg">{snapshot.launch.totalActiveMembers}</dd></div>
        </dl>
      </section>

      <section>
        <h2 className="font-semibold">Usage — public vs. Member (FR-13.8)</h2>
        <table className="mt-1 w-full max-w-xl text-left text-sm">
          <thead><tr><th></th><th>Public (anonymous)</th><th>Member</th><th>Total</th></tr></thead>
          <tbody>
            <tr><td>Searches</td><td>{snapshot.usage.anonymousSearches}</td><td>{snapshot.usage.memberSearches}</td><td>{snapshot.usage.totalSearches}</td></tr>
            <tr><td>Views</td><td>{snapshot.usage.anonymousViews}</td><td>{snapshot.usage.memberViews}</td><td>{snapshot.usage.totalViews}</td></tr>
            <tr><td>Downloads</td><td>{snapshot.usage.anonymousDownloads}</td><td>{snapshot.usage.memberDownloads}</td><td>{snapshot.usage.totalDownloads}</td></tr>
          </tbody>
        </table>
        <p className="mt-1 text-xs text-slate-500">Zero-result searches (FR-11.1): {snapshot.usage.zeroResultSearches}</p>
      </section>

      <section>
        <h2 className="font-semibold">Content quality — relevance feedback (FR-6.7)</h2>
        <p className="text-sm">
          {snapshot.contentQuality.feedbackUsefulCount} useful / {snapshot.contentQuality.feedbackNotUsefulCount} not useful
          {snapshot.contentQuality.feedbackUsefulPercent !== null && ` (${snapshot.contentQuality.feedbackUsefulPercent.toFixed(1)}% useful)`}
        </p>
      </section>

      <section>
        <h2 className="font-semibold">Admin/Reviewer/Approver turnaround (FR-11.2)</h2>
        <dl className="mt-1 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-slate-500">Total (submit→decision)</dt><dd>{hrs(snapshot.turnaround.averageTotalHours)}</dd></div>
          <div><dt className="text-slate-500">Admin stage</dt><dd>{hrs(snapshot.turnaround.averageAdminHours)}</dd></div>
          <div><dt className="text-slate-500">Reviewer stage</dt><dd>{hrs(snapshot.turnaround.averageReviewerHours)}</dd></div>
          <div><dt className="text-slate-500">Approver stage</dt><dd>{hrs(snapshot.turnaround.averageApproverHours)}</dd></div>
        </dl>
        <p className="mt-1 text-xs text-slate-500">Sample size: {snapshot.turnaround.sampleSize} decided items.</p>
      </section>

      <section>
        <h2 className="font-semibold">Storage utilisation vs. Year-1 baseline (SRS 6.1)</h2>
        <p className="text-sm">
          {gb(snapshot.storage.totalRawBytes)} raw of an estimated {gb(snapshot.storage.baselineRawBytes)} Year-1 baseline
          ({snapshot.storage.percentOfRawBaseline?.toFixed(1)}%) — {gb(snapshot.storage.baselineWithOverheadBytes)} with backup/replication overhead.
        </p>
      </section>

      <section>
        <h2 className="font-semibold">Impact KPIs — manual entry (FR-11.3)</h2>
        <table className="mt-1 w-full text-left text-sm">
          <thead><tr><th>KPI</th><th>Value</th><th>Period</th><th>Notes</th></tr></thead>
          <tbody>
            {snapshot.impact.map((e) => (
              <tr key={e.id}>
                <td>{e.kpiName}</td>
                <td>{e.value}{e.unit ? ` ${e.unit}` : ''}</td>
                <td>{new Date(e.periodStart).toLocaleDateString()} – {new Date(e.periodEnd).toLocaleDateString()}</td>
                <td>{e.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 grid max-w-xl gap-2 sm:grid-cols-2">
          <input placeholder="KPI name (e.g. hours saved per month)" value={form.kpiName} onChange={(e) => setForm({ ...form, kpiName: e.target.value })} className="rounded border border-slate-300 p-1 text-sm" />
          <input placeholder="Value" type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="rounded border border-slate-300 p-1 text-sm" />
          <input placeholder="Unit (optional)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="rounded border border-slate-300 p-1 text-sm" />
          <input type="date" value={form.periodStart} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} className="rounded border border-slate-300 p-1 text-sm" />
          <input type="date" value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} className="rounded border border-slate-300 p-1 text-sm" />
          <input placeholder="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="rounded border border-slate-300 p-1 text-sm sm:col-span-2" />
        </div>
        <button onClick={submitManualEntry} className="mt-2 rounded bg-brand-700 px-3 py-1 text-sm text-white">
          Record manual KPI entry
        </button>
        {message && <p className="mt-1 text-sm text-slate-600">{message}</p>}
      </section>
    </div>
  );
}
