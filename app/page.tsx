// Placeholder home page for this phase — confirms the app boots.
// The real home page (six module tiles + Technology Demonstration Gallery,
// FR-3.1, FR-13.1) is built in a later phase.
export default function HomePage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Digital Resource Repository for DISCOMs</h1>
      <p className="text-slate-600">
        Scaffold phase. Member registration, admin verification, and access control (FR-1, FR-2)
        are implemented. The public home page and content modules follow in a later phase.
      </p>
    </div>
  );
}
