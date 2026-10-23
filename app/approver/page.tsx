// Approver landing page — final-approval, AIDA Endorsed and review-date
// countersign actions (FR-4.4, FR-4.7, FR-10.1).
export default function ApproverHomePage() {
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">Approver workspace</h1>
      <p className="text-slate-600">
        See the <a className="underline" href="/approver/queue">approval queue</a> for items pending final sign-off (FR-4.4).
      </p>
    </div>
  );
}
