import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requestIdentity } from '@/lib/request-identity';
import { getGalleryQualifyingCriteria, setGalleryQualifyingCriteria } from '@/lib/system-config';

export const dynamic = 'force-dynamic';

// FR-7.8: Gallery qualifying-conditions guidance text, Admin-editable
// without a redeploy. GET is open to any privileged login (Admin entering a
// listing, Reviewer/Approver deciding on one all benefit from seeing it);
// only Admin may change it.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType === 'MEMBER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  return NextResponse.json({ criteria: await getGalleryQualifyingCriteria() });
}

const schema = z.object({ criteria: z.string().trim().max(5000) });

export async function PUT(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  await setGalleryQualifyingCriteria(parsed.data.criteria);
  return NextResponse.json({ ok: true });
}
