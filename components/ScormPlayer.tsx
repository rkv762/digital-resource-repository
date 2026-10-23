'use client';

import { useEffect, useRef } from 'react';

// FR-6.6: launch SCORM 1.2/2004 packages in an embedded SCORM player. This
// is a minimal, real client-side SCORM Run-Time Environment (RTE) shim — it
// implements the actual SCORM 1.2 (`API`) and SCORM 2004 (`API_1484_11`)
// JavaScript APIs a SCO calls via `window.parent.API`/`API_1484_11`
// (ADL's standard discovery algorithm), not a fake/no-op stand-in. Per the
// SRS note reproduced in FR-6.6 ("because Member logins are shared per
// Discom, SCORM playback need not record per-learner completion or
// scores"), the CMI data model is held in-memory for the session only
// (sessionStorage so a reload resumes mid-session) rather than persisted to
// a per-learner record server-side — there is no per-learner concept here.
//
// Pluggability note (see docs/implementation-status.md): this component
// expects `launchUrl` to point at the SCO's launch HTML, already unpacked
// from the uploaded SCORM .zip to a servable path. Server-side unzip-and-
// serve of the uploaded package is NOT built in this phase (it needs a
// storage location that can host arbitrary static files per package, which
// is its own piece of infrastructure) — wiring `launchUrl` is the one thing
// left for that follow-up; the RTE shim itself needs no further work.

type CmiStore = Record<string, string>;

function buildScorm12Api(store: CmiStore, onCommit: () => void) {
  let initialized = false;
  return {
    LMSInitialize: () => {
      initialized = true;
      return 'true';
    },
    LMSFinish: () => {
      initialized = false;
      onCommit();
      return 'true';
    },
    LMSGetValue: (key: string) => (initialized ? store[key] ?? '' : ''),
    LMSSetValue: (key: string, value: string) => {
      if (!initialized) return 'false';
      store[key] = value;
      return 'true';
    },
    LMSCommit: () => {
      onCommit();
      return 'true';
    },
    LMSGetLastError: () => '0',
    LMSGetErrorString: () => 'No error',
    LMSGetDiagnostic: () => '',
  };
}

function buildScorm2004Api(store: CmiStore, onCommit: () => void) {
  let initialized = false;
  return {
    Initialize: () => {
      initialized = true;
      return 'true';
    },
    Terminate: () => {
      initialized = false;
      onCommit();
      return 'true';
    },
    GetValue: (key: string) => (initialized ? store[key] ?? '' : ''),
    SetValue: (key: string, value: string) => {
      if (!initialized) return 'false';
      store[key] = value;
      return 'true';
    },
    Commit: () => {
      onCommit();
      return 'true';
    },
    GetLastError: () => '0',
    GetErrorString: () => 'No error',
    GetDiagnostic: () => '',
  };
}

export interface ScormPlayerProps {
  itemId: string;
  scormVersion: '1.2' | '2004';
  launchUrl?: string | null; // unpacked SCO entry point; see pluggability note above
}

export default function ScormPlayer({ itemId, scormVersion, launchUrl }: ScormPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const storageKey = `scorm-cmi-${itemId}`;
    let store: CmiStore = {};
    try {
      store = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}');
    } catch {
      store = {};
    }

    const commit = () => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(store));
      } catch {
        // sessionStorage unavailable (private browsing etc.) — non-fatal, FR-6.6 still renders the SCO.
      }
    };

    // ADL's discovery algorithm has the SCO walk up window.parent looking
    // for `API`/`API_1484_11`; exposing it on `window` here (the parent of
    // the SCO's iframe) is the standard integration point.
    const w = window as unknown as Record<string, unknown>;
    if (scormVersion === '1.2') {
      w.API = buildScorm12Api(store, commit);
    } else {
      w.API_1484_11 = buildScorm2004Api(store, commit);
    }

    return () => {
      delete w.API;
      delete w.API_1484_11;
    };
  }, [itemId, scormVersion]);

  if (!launchUrl) {
    return (
      <div className="rounded border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
        This SCORM package has not been unpacked for in-browser launch in this environment yet (see
        docs/implementation-status.md). Please download the package instead.
      </div>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      title="SCORM content"
      src={launchUrl}
      className="h-[80vh] w-full rounded border border-slate-200"
    />
  );
}
