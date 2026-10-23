'use client';

import { useEffect, useState } from 'react';

// FR-13.10: a cookie notice on every public page. localStorage is a
// per-viewer convenience only (remembering the dismissal) — wrapped in
// try/catch since it can throw or be unavailable (private windows, blocked
// site data) and the banner must still render correctly without it.
const DISMISS_KEY = 'drr.cookieNoticeDismissed';

export default function CookieNotice() {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore — the session-only dismissal via React state above still works
    }
  }

  if (dismissed) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-300 bg-slate-900 px-4 py-3 text-sm text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <p>
          This site uses essential cookies for login sessions. See our{' '}
          <a href="/privacy" className="underline">
            Privacy Notice
          </a>
          .
        </p>
        <button onClick={dismiss} className="rounded bg-white px-3 py-1 text-slate-900">
          OK
        </button>
      </div>
    </div>
  );
}
