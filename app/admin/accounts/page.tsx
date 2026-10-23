'use client';

import { FormEvent, useEffect, useState } from 'react';

interface Account {
  id: string;
  userId: string;
  email: string;
  loginType: 'ADMIN' | 'REVIEWER' | 'APPROVER';
  isActive: boolean;
  isAlternateFor: string | null;
}

// FR-2.7: Admin CRUD for named-individual Admin/Reviewer/Approver accounts.
// Reached only via the Admin login; middleware.ts enforces that.
export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [form, setForm] = useState({ loginType: 'REVIEWER', userId: '', email: '', isAlternateFor: '' });
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/admin/accounts');
    if (res.ok) setAccounts((await res.json()).accounts);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/admin/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, isAlternateFor: form.isAlternateFor || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setForm({ loginType: 'REVIEWER', userId: '', email: '', isAlternateFor: '' });
      refresh();
    } else {
      setMessage(data.error ?? 'Could not create account.');
    }
  }

  async function toggleActive(account: Account) {
    await fetch(`/api/admin/accounts/${account.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !account.isActive }),
    });
    refresh();
  }

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-bold">Admin / Reviewer / Approver accounts</h1>

      <form onSubmit={onSubmit} className="max-w-md space-y-3 rounded border border-slate-200 p-4">
        <h2 className="font-semibold">Create account</h2>
        <select
          className="w-full rounded border border-slate-300 px-3 py-2"
          value={form.loginType}
          onChange={(e) => setForm({ ...form, loginType: e.target.value })}
        >
          <option value="ADMIN">Admin</option>
          <option value="REVIEWER">Reviewer</option>
          <option value="APPROVER">Approver</option>
        </select>
        <input
          placeholder="User ID"
          required
          className="w-full rounded border border-slate-300 px-3 py-2"
          value={form.userId}
          onChange={(e) => setForm({ ...form, userId: e.target.value })}
        />
        <input
          placeholder="Named individual's email"
          type="email"
          required
          className="w-full rounded border border-slate-300 px-3 py-2"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        {form.loginType === 'REVIEWER' && (
          <input
            placeholder="Nominated alternate for (primary Reviewer's User ID, optional)"
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.isAlternateFor}
            onChange={(e) => setForm({ ...form, isAlternateFor: e.target.value })}
          />
        )}
        {message && <p className="text-sm text-red-600">{message}</p>}
        <button className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white">Create</button>
      </form>

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="py-2">User ID</th>
            <th>Type</th>
            <th>Email</th>
            <th>Alternate for</th>
            <th>Active</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.id} className="border-b border-slate-100">
              <td className="py-2">{a.userId}</td>
              <td>{a.loginType}</td>
              <td>{a.email}</td>
              <td>{a.isAlternateFor ?? '—'}</td>
              <td>{a.isActive ? 'Yes' : 'No'}</td>
              <td>
                <button className="text-brand-700 underline" onClick={() => toggleActive(a)}>
                  {a.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
