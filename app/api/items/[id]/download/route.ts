import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { canDownloadOrStream } from '@/lib/download-auth';
import { presignDownloadUrl } from '@/lib/storage';
import { recordAuditEvent } from '@/lib/audit';
import { checkAnonymousDownloadRateLimit, recordAnonymousDownload } from '@/lib/anonymous-rate-limit';
import { verifyCaptcha } from '@/lib/captcha';

export const dynamic = 'force-dynamic';

const RETRY_DEDUPE_WINDOW_MS = 10_000;

// FR-6.4: log every download and keep a visible total count; FR-6.6: Public
// items downloadable by anyone, Restricted only by an authenticated login —
// gated by lib/download-auth.ts, which reuses the FR-3.3/FR-13 visibility
// chokepoint rather than re-deciding access here.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = await optionalIdentity(req);
  const viewer = { loginType: identity?.loginType ?? null };
  const ipAddress = req.headers.get('x-forwarded-for') ?? req.ip ?? null;

  const item = await prisma.contentItem.findUnique({
    where: { id: params.id },
    include: { files: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  const file = item.files[0];
  if (!file) return NextResponse.json({ error: 'no-file' }, { status: 404 });

  const decision = canDownloadOrStream(viewer, item, file);
  if (!decision.allowed) {
    return NextResponse.json({ error: decision.reason }, { status: decision.reason === 'NOT_PUBLISHED' ? 404 : 403 });
  }

  // FR-13.7: anonymous downloads are rate-limited per IP (default 50/hour,
  // Admin-configurable via SystemConfig); once the limit is hit, a CAPTCHA
  // token (?captchaToken=) must verify before the download proceeds. A
  // logged-in download (Member or privileged) is never subject to this —
  // the rate limit is specifically about an anonymous, unauthenticated
  // visitor hammering the endpoint.
  if (!identity) {
    const effectiveIp = ipAddress ?? 'unknown';
    const rateLimit = await checkAnonymousDownloadRateLimit(effectiveIp);
    if (rateLimit.requiresCaptcha) {
      const captchaToken = req.nextUrl.searchParams.get('captchaToken');
      const captchaResult = await verifyCaptcha(captchaToken);
      if (!captchaResult.success) {
        return NextResponse.json(
          { error: 'captcha-required', message: `Anonymous download limit (${rateLimit.limit}/hour) reached; solve the CAPTCHA to continue.`, limit: rateLimit.limit },
          { status: 429 },
        );
      }
    }
  }

  // Never double-count a client retry of the same download within a short
  // window (same item, same actor/IP) — a network retry must not inflate
  // the FR-6.4 visible count.
  const recentDuplicate = await prisma.auditEvent.findFirst({
    where: {
      action: 'content.download',
      targetId: item.id,
      actorId: identity?.userId ?? null,
      ipAddress: identity ? undefined : ipAddress,
      createdAt: { gte: new Date(Date.now() - RETRY_DEDUPE_WINDOW_MS) },
    },
    orderBy: { createdAt: 'desc' },
  });

  // FR-13.7's rate limit must count every anonymous REQUEST that reaches
  // this point, not just the ones that go on to bump the visible download
  // count below — confirmed as a real bug via a live E2E test: a script
  // hitting the same item faster than the 10-second dedupe window below
  // collapsed 51 rapid requests into a single AnonymousDownloadLog row (every
  // request after the first kept matching the SAME not-yet-expired
  // recentDuplicate), so the CAPTCHA gate never triggered no matter how many
  // requests it made — exactly the scraping pattern FR-13.7 exists to deter.
  // Logging here, unconditionally and before the dedupe check runs, decouples
  // "don't inflate the public counter from a network retry" (the dedupe's
  // actual job, still scoped to the increment/audit-event below) from "don't
  // let a client make unlimited requests" (the rate limit's job).
  if (!identity) {
    await recordAnonymousDownload(ipAddress ?? 'unknown', item.id);
  }

  if (!recentDuplicate) {
    // FR-13.8: an anonymous download counts toward the item's download count
    // the same as a Member's (no special-casing the increment itself), and
    // is split out from Member downloads in the FR-11/FR-13.8 KPI dashboard
    // via actorId null vs set on the AuditEvent row below.
    await prisma.contentItem.update({ where: { id: item.id }, data: { downloadCount: { increment: 1 } } });
    await recordAuditEvent({
      actorId: identity?.userId ?? null,
      action: 'content.download',
      targetType: 'ContentItem',
      targetId: item.id,
      result: 'SUCCESS',
      ipAddress: ipAddress ?? undefined,
    });
  }

  try {
    const url = await presignDownloadUrl(file.storageKey, file.originalName);
    return NextResponse.redirect(url);
  } catch (err) {
    console.error('[download] object storage unreachable:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'storage-unavailable', message: 'Object storage is not reachable; this needs a live S3/MinIO endpoint.' },
      { status: 503 },
    );
  }
}
