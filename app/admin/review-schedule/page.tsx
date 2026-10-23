'use client';

import { useEffect, useState } from 'react';

interface ScheduleItem {
  id: string;
  title: string;
  module: string;
  nextReviewDate: string | null;
  nextReviewDateCountersigned: boolean;
  due: boolean;
}

// FR-10.2: query-driven Due-for-Review view. FR-10.3: the two reassessment
// outcomes. FR-4.7/FR-10.1: a new date is proposed here (Admin) but has no
// effect until the Approver countersigns it elsewhere.
export default function ReviewSchedulePage() {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [newDates, setNewDates] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/content/review-schedule');
    if (res.ok) setItems((await res.json()).items);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function retain(id: string) {
    const date = newDates[id];
    if (!date) {
      setMessage('Pick a new next-review date first.');
      return;
    }
    const res = await fetch(`/api/content/${id}/reassess`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome: 'RETAIN_AS_CURRENT', newNextReviewDate: new Date(date).toISOString() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.message ?? data.error ?? 'Failed.');
    else setMessage('Retained as current; the new date awaits Approver countersignature (FR-4.7).');
    refresh();
  }

  async function routeForUpdate(id: string) {
    const res = await fetch(`/api/content/${id}/reassess`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome: 'ROUTE_FOR_UPDATE' }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.message ?? data.error ?? 'Failed.');
    else setMessage('Routed back into the workflow for update/republication (FR-10.3).');
    refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Scheduled content review</h1>
      {message && <p className="text-sm text-slate-700">{message}</p>}
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="py-2">Title</th>
            <th>Module</th>
            <th>Next review date</th>
            <th>Countersigned</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-slate-100 align-top">
              <td className="py-2">{item.title}</td>
              <td>{item.module}</td>
              <td>{item.nextReviewDate ? new Date(item.nextReviewDate).toLocaleDateString() : '—'}</td>
              <td>{item.nextReviewDateCountersigned ? 'Yes' : 'Pending'}</td>
              <td className={item.due ? 'font-semibold text-red-700' : 'text-slate-500'}>{item.due ? 'Overdue' : 'Upcoming'}</td>
              <td className="space-y-1">
                <div className="flex gap-1">
                  <input
                    type="date"
                    className="rounded border border-slate-300 px-1 py-0.5 text-xs"
                    value={newDates[item.id] ?? ''}
                    onChange={(e) => setNewDates({ ...newDates, [item.id]: e.target.value })}
                  />
                  <button onClick={() => retain(item.id)} className="rounded border border-slate-300 px-2 py-0.5 text-xs">
                    Retain as current
                  </button>
                </div>
                <button onClick={() => routeForUpdate(item.id)} className="rounded border border-slate-300 px-2 py-0.5 text-xs">
                  Route for update
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
