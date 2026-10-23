export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <nav className="flex gap-4 border-b border-slate-200 pb-2 text-sm">
        <a href="/admin/registrations">Registrations</a>
        <a href="/admin/discoms">Recognised Discoms</a>
        <a href="/admin/accounts">Accounts</a>
        <a href="/admin/internal">Internal workspace</a>
      </nav>
      {children}
    </div>
  );
}
