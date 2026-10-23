import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requestIdentity } from '@/lib/request-identity';
import { getAidaEndorsedCriteria, setAidaEndorsedCriteria } from '@/lib/system-config';

export const dynamic = 'force-dynamic';

// FR-9.4: AIDA Endorsed criteria, configurable by ITPED administrators (not
// hard-coded), shown as guidance to Reviewer/Approver at decision time.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType === 'MEMBER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  return NextResponse.json({ criteria: await getAidaEndorsedCriteria() });
}

const schema = z.object({ criteria: z.string().trim().max(5000) });

export async function PUT(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  await setAidaEndorsedCriteria(parsed.data.criteria);
  return NextResponse.json({ ok: true });
}
