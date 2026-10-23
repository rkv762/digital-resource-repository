// Reviewer landing page stub — the review queue itself is part of the FR-4
// content workflow, built in a later phase. Reachable by Reviewer and Admin
// (FR-2.4 equivalent edit rights), enforced by middleware.ts.
export default function ReviewerHomePage() {
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">Reviewer workspace</h1>
      <p className="text-slate-600">Review queue ships with the FR-4 content workflow in a later phase.</p>
    </div>
  );
}
