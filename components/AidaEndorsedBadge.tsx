'use client';

import { useState } from 'react';
import { AIDA_ENDORSED_DISCLAIMER } from '@/lib/aida-endorsement';

// FR-9.3: "wherever the tag appears, show a fixed disclaimer" — built into
// one component so every place the tag is rendered (item card, item detail,
// Gallery listing) uses the exact same wording rather than it being
// re-typed per view and risking drift.
export default function AidaEndorsedBadge({ candidate = false }: { candidate?: boolean }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <span className="inline-block align-middle">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className={
          candidate
            ? 'rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-dashed border-amber-400'
            : 'rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800'
        }
        title={AIDA_ENDORSED_DISCLAIMER}
      >
        {candidate ? 'AIDA Endorsed (candidate)' : 'AIDA Endorsed'} <span aria-hidden>ⓘ</span>
      </button>
      {expanded && (
        <div className="mt-1 max-w-sm rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          {AIDA_ENDORSED_DISCLAIMER}
        </div>
      )}
    </span>
  );
}
