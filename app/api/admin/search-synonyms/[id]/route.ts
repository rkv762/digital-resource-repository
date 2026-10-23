import { NextRequest, NextResponse } from 'next/server';
import { requestIdentity } from '@/lib/request-identity';
import { deleteSynonym } from '@/lib/search-synonyms';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  await deleteSynonym(params.id).catch(() => undefined);
  await recordAuditEvent({
    actorId: identity.userId,
    action: 'search-synonym.delete',
    targetType: 'SearchSynonym',
    targetId: params.id,
    result: 'SUCCESS',
  });
  return NextResponse.json({ ok: true });
}
