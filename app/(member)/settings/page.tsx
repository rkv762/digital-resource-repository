'use client';

import { useEffect, useState } from 'react';

// FR-6.8 alternate notification email + FR-6.5 per-item-alert opt-in.
export default function MemberSettingsPage() {
  const [email, setEmail] = useState('');
  const [alternate, setAlternate] = useState('');
  const [notifyPerItem, setNotifyPerItem] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setEmail(data.settings.email);
        setAlternate(data.settings.alternateNotificationEmail ?? '');
        setNotifyPerItem(data.settings.notifyPerItem);
      });
  }, []);

  async function save() {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alternateNotificationEmail: alternate || null, notifyPerItem }),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? 'Saved.' : data.error ?? 'Failed.');
  }

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-bold">Notification settings</h1>
      {message && <p className="text-sm text-slate-700">{message}</p>}
      <div>
        <label className="block text-sm font-medium">Registered email</label>
        <input className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-sm" value={email} disabled />
      </div>
      <div>
        <label className="block text-sm font-medium">Alternate notification email (optional, FR-6.8)</label>
        <input
          className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
          value={alternate}
          onChange={(e) => setAlternate(e.target.value)}
          placeholder="e.g. another-team@yourdiscom.in"
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={notifyPerItem} onChange={(e) => setNotifyPerItem(e.target.checked)} />
        Notify me immediately for each newly published item, instead of the daily digest (FR-6.5)
      </label>
      <button onClick={save} className="rounded bg-brand-700 px-3 py-1 text-sm text-white">
        Save
      </button>
    </div>
  );
}
