import { NextRequest, NextResponse } from 'next/server';
import { requestIdentity } from '@/lib/request-identity';
import { searchSynonymSchema } from '@/lib/validation';
import { listSynonyms, upsertSynonym } from '@/lib/search-synonyms';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// FR-5.4/FR-5.6: Admin CRUD on the synonym table, so a new sector
// abbreviation/equivalence is a data change, never a redeploy.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  return NextResponse.json({ synonyms: await listSynonyms() });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = searchSynonymSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const row = await upsertSynonym(parsed.data.term, parsed.data.synonyms);
  await recordAuditEvent({
    actorId: identity.userId,
    action: 'search-synonym.upsert',
    targetType: 'SearchSynonym',
    targetId: row.id,
    result: 'SUCCESS',
    metadata: { term: row.term },
  });
  return NextResponse.json({ synonym: row }, { status: 201 });
}
