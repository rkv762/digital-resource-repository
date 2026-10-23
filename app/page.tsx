// Placeholder home page for this phase — confirms the app boots. The real,
// fully designed home page (all module tiles, FR-3.1/FR-13.1) is still a
// later phase's job. The three tiles below are the one piece this phase's
// own acceptance criteria require here: FR-7.9/FR-8.5/FR-8.8/FR-13.6 say an
// anonymous visitor must see only a tile that prompts login for the Tech
// Gallery, Experts and Go-To Discom Partner modules — never the content
// itself. Each link below goes straight to the real module route; an
// anonymous visitor who clicks it is redirected to /login by
// middleware.ts's shared guard (lib/rbac.ts), exactly the same way every
// other member-only route in this app already behaves — this page does not
// duplicate that check, it just links to the gated route.
export default function HomePage() {
  const memberOnlyModules = [
    { href: '/gallery', label: 'Technology Demonstration Gallery', fr: 'FR-7' },
    { href: '/experts', label: 'Experts', fr: 'FR-8' },
    { href: '/go-to-discom-partner', label: 'Go-To Discom Partner', fr: 'FR-8' },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Digital Resource Repository for DISCOMs</h1>
      <p className="text-slate-600">
        Scaffold phase. Member registration, admin verification, and access control (FR-1, FR-2)
        are implemented. The full public home page and content modules follow in a later phase.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {memberOnlyModules.map((m) => (
          <a
            key={m.href}
            href={m.href}
            className="block rounded border border-slate-200 p-4 hover:border-brand-400 hover:shadow-sm"
          >
            <h2 className="font-semibold text-slate-900">{m.label}</h2>
            <p className="mt-1 text-xs text-slate-500">Member/privileged login required ({m.fr}) — sign in to view.</p>
          </a>
        ))}
      </div>
    </div>
  );
}
