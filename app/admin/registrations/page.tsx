'use client';

import { useEffect, useState } from 'react';

interface PendingUser {
  id: string;
  userId: string;
  email: string;
  organisation: { name: string } | null;
  createdAt: string;
}

// FR-1.3/1.4: Admin verification queue for Member registrations.
export default function AdminRegistrationsPage() {
  const [pending, setPending] = useState<PendingUser[]>([]);

  async function refresh() {
    const res = await fetch('/api/admin/registrations');
    if (res.ok) setPending((await res.json()).pending);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function act(id: string, action: 'approve' | 'reject') {
    await fetch(`/api/admin/registrations/${id}/${action}`, { method: 'POST' });
    refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Pending Member registrations</h1>
      {pending.length === 0 && <p className="text-slate-600">No pending registrations.</p>}
      <table className="w-full text-left text-sm">
        <tbody>
          {pending.map((u) => (
            <tr key={u.id} className="border-b border-slate-100">
              <td className="py-2">{u.userId}</td>
              <td>{u.email}</td>
              <td>{u.organisation?.name}</td>
              <td className="space-x-2">
                <button className="text-green-700 underline" onClick={() => act(u.id, 'approve')}>
                  Approve
                </button>
                <button className="text-red-700 underline" onClick={() => act(u.id, 'reject')}>
                  Reject
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
