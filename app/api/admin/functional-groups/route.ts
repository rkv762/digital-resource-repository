import { NextRequest, NextResponse } from 'next/server';
import { ALL_FUNCTIONAL_GROUPS, getOfferedFunctionalGroups, setOfferedFunctionalGroups } from '@/lib/system-config';
import { offeredFunctionalGroupsSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

export const dynamic = 'force-dynamic';

// FR-3.10: FunctionalGroup stays a fixed Prisma enum (changing its values
// needs a migration — see docs/implementation-status.md for the tradeoff),
// but Admin controls which of the fixed values are currently offered on the
// submission form, stored in SystemConfig, without a redeploy.
export async function GET() {
  const offered = await getOfferedFunctionalGroups();
  return NextResponse.json({ offered, all: ALL_FUNCTIONAL_GROUPS });
}

export async function PUT(req: NextRequest) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = offeredFunctionalGroupsSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  await setOfferedFunctionalGroups(parsed.data.groups);
  await recordAuditEvent({ actorId: identity?.userId, action: 'functionalGroups.updated', targetType: 'SystemConfig', targetId: 'content.offeredFunctionalGroups', result: 'SUCCESS' });
  return NextResponse.json({ offered: parsed.data.groups });
}
