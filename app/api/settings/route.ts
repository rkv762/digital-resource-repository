import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { memberSettingsSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

// FR-6.8: one alternate notification email per Member, in addition to the
// registered one. FR-6.5: per-item alert opt-in instead of the daily digest.
export async function GET(req: NextRequest) {
  const identity = await optionalIdentity(req);
  if (!identity || identity.loginType !== 'MEMBER') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const user = await prisma.user.findUnique({
    where: { id: identity.userId },
    select: { email: true, alternateNotificationEmail: true, notifyPerItem: true },
  });
  return NextResponse.json({ settings: user });
}

export async function PATCH(req: NextRequest) {
  const identity = await optionalIdentity(req);
  if (!identity || identity.loginType !== 'MEMBER') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = memberSettingsSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const user = await prisma.user.update({
    where: { id: identity.userId },
    data: {
      alternateNotificationEmail: parsed.data.alternateNotificationEmail ?? null,
      notifyPerItem: parsed.data.notifyPerItem,
    },
    select: { email: true, alternateNotificationEmail: true, notifyPerItem: true },
  });

  return NextResponse.json({ settings: user });
}
