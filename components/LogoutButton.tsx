'use client';

export default function LogoutButton() {
  async function onLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/';
  }

  return (
    <button onClick={onLogout} className="text-slate-600 underline">
      Log out
    </button>
  );
}
