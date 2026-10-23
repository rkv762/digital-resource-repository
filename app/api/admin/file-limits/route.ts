import { NextRequest, NextResponse } from 'next/server';
import { getFileLimitsBytes, setFileLimitsBytes } from '@/lib/system-config';
import { fileLimitsSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

export const dynamic = 'force-dynamic';

// FR-3.5: per-format-group size limits are Admin-configurable via
// SystemConfig, without a redeploy.
export async function GET() {
  const limits = await getFileLimitsBytes();
  return NextResponse.json({ limits });
}

export async function PUT(req: NextRequest) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = fileLimitsSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  await setFileLimitsBytes(parsed.data);
  await recordAuditEvent({ actorId: identity?.userId, action: 'fileLimits.updated', targetType: 'SystemConfig', targetId: 'content.fileLimits', result: 'SUCCESS' });
  const limits = await getFileLimitsBytes();
  return NextResponse.json({ limits });
}
