import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAnonymousDownloadLimitPerHour, setAnonymousDownloadLimitPerHour } from '@/lib/system-config';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

export const dynamic = 'force-dynamic';

// FR-13.7: the anonymous-download-per-hour limit is Admin-configurable
// without redeploy, same SystemConfig pattern as FR-3.5's file-size limits.
export async function GET() {
  const limit = await getAnonymousDownloadLimitPerHour();
  return NextResponse.json({ limit });
}

const schema = z.object({ limit: z.number().int().min(1).max(100000) });

export async function PUT(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  await setAnonymousDownloadLimitPerHour(parsed.data.limit);
  await recordAuditEvent({ actorId: identity.userId, action: 'anonymousRateLimit.updated', targetType: 'SystemConfig', targetId: 'anonymous.downloadLimitPerHour', result: 'SUCCESS' });
  return NextResponse.json({ limit: parsed.data.limit });
}
