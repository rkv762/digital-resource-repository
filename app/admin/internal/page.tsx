// FR-2.6: private, Admin-only internal workspace for AIDA/ITPED-internal
// work-related data. Reachable only through the Admin login (enforced by
// middleware.ts), never linked from any public/Member/Reviewer/Approver
// screen, and never routed through the FR-4 content workflow.
//
// Stub for this phase — the InternalDocument CRUD UI ships with the content
// workflow in a later phase (see docs/implementation-status.md).
export default function AdminInternalWorkspacePage() {
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">ITPED-internal workspace</h1>
      <p className="text-slate-600">
        Admin-only, not linked elsewhere, outside the FR-4 content workflow (FR-2.6). Document management
        here is stubbed pending the FR-4 workflow phase.
      </p>
    </div>
  );
}
