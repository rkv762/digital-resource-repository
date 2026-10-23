// Reviewer landing page. Reachable by Reviewer and Admin (FR-2.4 equivalent
// edit rights), enforced by middleware.ts.
export default function ReviewerHomePage() {
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">Reviewer workspace</h1>
      <p className="text-slate-600">
        See the <a className="underline" href="/reviewer/queue">review queue</a> for items awaiting your assessment (FR-4.3).
      </p>
    </div>
  );
}
