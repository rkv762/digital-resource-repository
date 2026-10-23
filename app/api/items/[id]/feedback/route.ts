import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { itemFeedbackSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

// FR-6.7: an authenticated Member may mark an item useful/not-useful with an
// optional comment; this (and its listing below) is visible only to
// Admin/Reviewer/Approver, feeding the FR-11.3 user-reported-relevance KPI
// later. One row per (item, user) — a second submission updates the first
// rather than accumulating duplicates.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = await optionalIdentity(req);
  if (!identity || identity.loginType !== 'MEMBER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = itemFeedbackSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item || item.state !== 'PUBLISHED') return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const feedback = await prisma.itemFeedback.upsert({
    where: { contentItemId_userId: { contentItemId: item.id, userId: identity.userId } },
    create: { contentItemId: item.id, userId: identity.userId, useful: parsed.data.useful, comment: parsed.data.comment },
    update: { useful: parsed.data.useful, comment: parsed.data.comment },
  });

  return NextResponse.json({ feedback }, { status: 201 });
}

// FR-6.7: Admin/Reviewer/Approver-only listing of feedback on an item.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = await optionalIdentity(req);
  if (!identity || !['ADMIN', 'REVIEWER', 'APPROVER'].includes(identity.loginType)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const feedback = await prisma.itemFeedback.findMany({
    where: { contentItemId: params.id },
    orderBy: { createdAt: 'desc' },
    include: { user: { select: { userId: true } } },
  });

  return NextResponse.json({ feedback });
}
