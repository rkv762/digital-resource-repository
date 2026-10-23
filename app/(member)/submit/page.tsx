'use client';

import { FormEvent, useState } from 'react';

// FR-3/FR-4.1: Member submission form carrying all four FR-3.2 classification
// fields plus attribution, file/external-link handling and the FR-3.9 rights
// declaration gate. middleware.ts restricts /submit to the MEMBER login type.
const MODULES = [
  'RESEARCH_STUDY_REPORTS',
  'BEST_PRACTICES',
  'CASE_STUDIES',
  'TRAINING_MATERIAL',
  'EXPERTS',
  'GO_TO_DISCOM_PARTNER',
  'TECH_GALLERY',
];

const FUNCTIONAL_GROUPS = [
  'ASSET_OPERATIONS',
  'NETWORK_OPERATIONS',
  'SYSTEM_OPERATIONS',
  'BUSINESS_OPERATIONS',
  'CUSTOMER_EXPERIENCE',
  'CYBERSECURITY',
];

export default function SubmitContentPage() {
  const [form, setForm] = useState({
    module: MODULES[0],
    title: '',
    summary: '',
    functionalGroup: '',
    accessTier: 'PUBLIC',
    jurisdictionOrDiscom: '',
    sourceOrganisationName: '',
    yearOfOriginalPublication: new Date().getFullYear(),
    isExternalLink: false,
    externalUrl: '',
    rightsDeclaration: false,
  });
  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [createdItemId, setCreatedItemId] = useState<string | null>(null);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function uploadFile(contentItemId: string) {
    if (!file) return true;
    setUploadProgress(0);
    const presignRes = await fetch('/api/content/upload/presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentItemId, filename: file.name, sizeBytes: file.size, mimeType: file.type || 'application/octet-stream' }),
    });
    const presign = await presignRes.json().catch(() => ({}));
    if (!presignRes.ok) {
      setMessage(presign.message ?? presign.error ?? 'Upload rejected before it started.');
      setUploadProgress(null);
      return false;
    }

    try {
      if (presign.mode === 'single') {
        const putRes = await fetch(presign.uploadUrl, { method: 'PUT', body: file });
        if (!putRes.ok) {
          // A non-2xx here (e.g. a rejected/unrecognized signature) must not
          // be treated as success — fetch() only throws on a network-level
          // failure, never on an HTTP error status, so this check is the
          // only thing standing between "the object was never actually
          // stored" and the user seeing a false "Submitted" message.
          throw new Error(`Storage rejected the upload (HTTP ${putRes.status}).`);
        }
      } else {
        // FR-3.12: resumable chunked upload — each part PUT directly to object storage.
        const partSize = Math.ceil(file.size / presign.parts.length);
        const etags: Array<{ ETag: string; PartNumber: number }> = [];
        for (const part of presign.parts) {
          const start = (part.partNumber - 1) * partSize;
          const blob = file.slice(start, start + partSize);
          const res = await fetch(part.url, { method: 'PUT', body: blob });
          if (!res.ok) {
            throw new Error(`Storage rejected part ${part.partNumber} (HTTP ${res.status}).`);
          }
          etags.push({ ETag: res.headers.get('ETag') ?? '', PartNumber: part.partNumber });
          setUploadProgress(Math.round((part.partNumber / presign.parts.length) * 100));
        }
        const completeRes = await fetch('/api/content/upload/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileId: presign.fileId, parts: etags }),
        });
        if (!completeRes.ok) {
          const completeData = await completeRes.json().catch(() => ({}));
          throw new Error(completeData.message ?? completeData.error ?? `Finalizing the upload failed (HTTP ${completeRes.status}).`);
        }
      }
      if (presign.mode === 'single') {
        const completeRes = await fetch('/api/content/upload/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileId: presign.fileId }),
        });
        const completeData = await completeRes.json().catch(() => ({}));
        if (!completeRes.ok) {
          throw new Error(completeData.message ?? completeData.error ?? `Finalizing the upload failed (HTTP ${completeRes.status}).`);
        }
        if (completeData.scanStatus === 'QUARANTINED') {
          // FR-3.11: a real quarantine result, surfaced immediately rather
          // than only discovered later when someone tries to download it.
          setMessage(`File uploaded but failed the malware scan and was quarantined (${completeData.scanDetail ?? 'no detail'}).`);
          setUploadProgress(null);
          return false;
        }
      }
      setUploadProgress(100);
      return true;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Upload failed — object storage may be unavailable in this environment.');
      setUploadProgress(null);
      return false;
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);

    const res = await fetch('/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        yearOfOriginalPublication: Number(form.yearOfOriginalPublication),
        functionalGroup: form.functionalGroup || undefined,
        jurisdictionOrDiscom: form.jurisdictionOrDiscom || undefined,
        externalUrl: form.isExternalLink ? form.externalUrl : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error ?? 'Could not save the draft.');
      return;
    }

    const itemId = data.item.id as string;
    setCreatedItemId(itemId);

    if (!form.isExternalLink && file) {
      const uploaded = await uploadFile(itemId);
      if (!uploaded) return; // leave as draft so the Member can retry the upload
    }

    const submitRes = await fetch(`/api/content/${itemId}/submit`, { method: 'POST' });
    if (submitRes.ok) {
      setMessage('Submitted. It now routes to Admin for review (FR-4.2).');
    } else {
      const submitData = await submitRes.json().catch(() => ({}));
      setMessage(submitData.error ?? 'Saved as draft but could not submit.');
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-xl font-bold">Submit content</h1>
      <form onSubmit={onSubmit} className="space-y-4 rounded border border-slate-200 p-4">
        <div>
          <label className="block text-sm font-medium" htmlFor="submit-module">Category (module)</label>
          <select id="submit-module" className="w-full rounded border border-slate-300 px-3 py-2" value={form.module} onChange={(e) => update('module', e.target.value)}>
            {MODULES.map((m) => (
              <option key={m} value={m}>{m.replaceAll('_', ' ')}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium" htmlFor="submit-functional-group">Functional Group</label>
          <select id="submit-functional-group" className="w-full rounded border border-slate-300 px-3 py-2" value={form.functionalGroup} onChange={(e) => update('functionalGroup', e.target.value)}>
            <option value="">Select…</option>
            {FUNCTIONAL_GROUPS.map((g) => (
              <option key={g} value={g}>{g.replaceAll('_', ' ')}</option>
            ))}
          </select>
          <p className="text-xs text-slate-500">Visible to logged-in Members and privileged logins only; editable later only by Admin (FR-3.3).</p>
        </div>

        <div>
          <label className="block text-sm font-medium" htmlFor="submit-title">Title</label>
          <input id="submit-title" required className="w-full rounded border border-slate-300 px-3 py-2" value={form.title} onChange={(e) => update('title', e.target.value)} />
        </div>

        <div>
          <label className="block text-sm font-medium" htmlFor="submit-summary">Brief summary (2-4 lines)</label>
          <textarea id="submit-summary" required rows={4} className="w-full rounded border border-slate-300 px-3 py-2" value={form.summary} onChange={(e) => update('summary', e.target.value)} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium" htmlFor="submit-source-org">Source organisation</label>
            <input id="submit-source-org" required className="w-full rounded border border-slate-300 px-3 py-2" value={form.sourceOrganisationName} onChange={(e) => update('sourceOrganisationName', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="submit-year">Year of original publication</label>
            <input id="submit-year" required type="number" className="w-full rounded border border-slate-300 px-3 py-2" value={form.yearOfOriginalPublication} onChange={(e) => update('yearOfOriginalPublication', Number(e.target.value))} />
          </div>
        </div>

        <fieldset className="rounded border border-slate-200 p-3">
          <legend className="text-sm font-medium">Access Tier (admin-only — never shown to end users)</legend>
          <label className="block text-sm font-medium" htmlFor="submit-access-tier">Access Tier</label>
          <select id="submit-access-tier" className="w-full rounded border border-slate-300 px-3 py-2" value={form.accessTier} onChange={(e) => update('accessTier', e.target.value)}>
            <option value="PUBLIC">Public</option>
            <option value="RESTRICTED">Restricted</option>
          </select>
          <label className="mt-2 block text-sm font-medium" htmlFor="submit-jurisdiction">Jurisdiction / Discom (admin-only)</label>
          <input
            id="submit-jurisdiction"
            placeholder="e.g. Maharashtra, or a specific Discom"
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={form.jurisdictionOrDiscom}
            onChange={(e) => update('jurisdictionOrDiscom', e.target.value)}
          />
        </fieldset>

        <div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={form.isExternalLink} onChange={(e) => update('isExternalLink', e.target.checked)} />
            This is an External Link (URL) instead of an uploaded file
          </label>
          {form.isExternalLink ? (
            <>
              <label className="sr-only" htmlFor="submit-external-url">External URL</label>
              <input
                id="submit-external-url"
                required
                type="url"
                placeholder="https://..."
                className="mt-2 w-full rounded border border-slate-300 px-3 py-2"
                value={form.externalUrl}
                onChange={(e) => update('externalUrl', e.target.value)}
              />
            </>
          ) : (
            <>
              <label className="sr-only" htmlFor="submit-file">File to upload</label>
              <input id="submit-file" type="file" className="mt-2" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </>
          )}
          {uploadProgress !== null && (
            <div
              className="mt-2 h-2 w-full rounded bg-slate-200"
              role="progressbar"
              aria-valuenow={uploadProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Upload progress"
            >
              <div className="h-2 rounded bg-slate-700" style={{ width: `${uploadProgress}%` }} />
            </div>
          )}
        </div>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" required checked={form.rightsDeclaration} onChange={(e) => update('rightsDeclaration', e.target.checked)} />
          I confirm I hold the right to share this content, or that it is in the public domain (FR-3.9). The
          Reviewer will see this declaration before forwarding the item.
        </label>

        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-white">Submit</button>
        {message && (
          <p role="status" aria-live="polite" className="text-sm text-slate-700">
            {message}
          </p>
        )}
        {createdItemId && <p className="text-xs text-slate-500">Item ID: {createdItemId}</p>}
      </form>
    </div>
  );
}
