import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { expertProfileCreateSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { redactExpertProfileForViewer } from '@/lib/expert-consent';

export const dynamic = 'force-dynamic';

// FR-8.1: Admin enters an Expert profile on the expert's behalf. FR-8.5:
// member-only listing, filterable by present organisation (query param
// `organisation`) so a Discom can find its own recommended contacts; the
// filter itself runs server-side so an anonymous visitor never gets a
// chance to enumerate names via this endpoint either way (it's gated at the
// prefix level regardless of query params).
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const organisation = req.nextUrl.searchParams.get('organisation') ?? undefined;
  const isPrivileged = identity.loginType !== 'MEMBER';

  const profiles = await prisma.expertProfile.findMany({
    where: {
      ...(isPrivileged ? {} : { state: 'PUBLISHED', consentWithdrawnAt: null }),
      ...(organisation ? { presentOrganisation: { contains: organisation, mode: 'insensitive' } } : {}),
    },
    orderBy: { updatedAt: 'desc' },
  });

  // FR-8.2: redact to only the fields each profile's own consent covers,
  // even for a privileged viewer — the queue needs the full record to work
  // the workflow, but the *public-facing* listing (what a Member sees) is
  // always consent-redacted, never the raw row.
  const payload = isPrivileged ? profiles : profiles.map((p) => redactExpertProfileForViewer(p as any));
  return NextResponse.json({ experts: payload });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const parsed = expertProfileCreateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const profile = await prisma.expertProfile.create({
    data: { ...parsed.data, state: 'DRAFT', consentRecordedAt: new Date() },
  });
  await recordAuditEvent({ actorId: identity.userId, action: 'experts.create', targetType: 'ExpertProfile', targetId: profile.id, result: 'SUCCESS' });
  return NextResponse.json({ expert: profile }, { status: 201 });
}
