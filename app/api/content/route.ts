import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { contentDraftSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';
import { redactForViewer } from '@/lib/visibility';

export const dynamic = 'force-dynamic'; // reads per-request identity/DB state; must not be statically prerendered

// FR-3.1/3.2/3.4/3.6/3.8/3.9/FR-4.1: Member creates a content item carrying
// every FR-3 classification/attribution field, in DRAFT state, before
// submitting it (separate endpoint) into the FR-4 workflow.
export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'MEMBER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = contentDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: identity.userId } });
  if (!user) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  if (data.subcategoryId) {
    const subcategory = await prisma.subcategory.findUnique({ where: { id: data.subcategoryId } });
    if (!subcategory || !subcategory.isActive || subcategory.module !== data.module) {
      return NextResponse.json({ error: 'invalid-subcategory' }, { status: 400 });
    }
  }

  const item = await prisma.contentItem.create({
    data: {
      module: data.module,
      subcategoryId: data.subcategoryId,
      title: data.title,
      summary: data.summary,
      functionalGroup: data.functionalGroup,
      accessTier: data.accessTier,
      jurisdictionOrDiscom: data.jurisdictionOrDiscom,
      sourceOrganisationName: data.sourceOrganisationName, // FR-3.4/FR-2.4: fixed at creation, never flips to Admin/Reviewer
      sourceOrganisationId: user.organisationId,
      yearOfOriginalPublication: data.yearOfOriginalPublication,
      isExternalLink: data.isExternalLink,
      externalUrl: data.externalUrl,
      rightsDeclaration: data.rightsDeclaration, // FR-3.9
      submittedById: user.id,
      organisationId: user.organisationId,
      state: 'DRAFT',
    },
  });

  await recordAuditEvent({
    actorId: user.id,
    action: 'content.draft.created',
    targetType: 'ContentItem',
    targetId: item.id,
    result: 'SUCCESS',
  });

  return NextResponse.json({ item: redactForViewer({ loginType: identity.loginType }, item as any) }, { status: 201 });
}

// A Member's own items (any state), for the submit-flow "my submissions" list.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const items = await prisma.contentItem.findMany({
    where: identity.loginType === 'MEMBER' ? { submittedById: identity.userId } : {},
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });

  return NextResponse.json({
    items: items.map((item) => redactForViewer({ loginType: identity.loginType }, item as any)),
  });
}
