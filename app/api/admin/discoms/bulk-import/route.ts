import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';
import { INDIAN_DISCOMS } from '@/lib/indian-discoms';

// FR-1.6: one-click import of the curated real-Indian-DISCOM list
// (lib/indian-discoms.ts) into the live RecognisedDiscom table, so an Admin
// can populate production without needing direct database access or
// manually re-typing each entry through the one-at-a-time form on
// app/admin/discoms. Upsert-by-domain, same as prisma/seed.ts, so running
// this more than once (e.g. after lib/indian-discoms.ts gains more entries)
// is safe and only adds/updates, never duplicates.
export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);

  const results = await Promise.all(
    INDIAN_DISCOMS.map((d) =>
      prisma.recognisedDiscom.upsert({
        where: { officialEmailDomain: d.officialEmailDomain },
        update: { name: d.name },
        create: d,
      }),
    ),
  );

  await recordAuditEvent({
    actorId: identity?.userId,
    action: 'discom.bulk_imported',
    targetType: 'RecognisedDiscom',
    targetId: 'bulk-import',
    result: 'SUCCESS',
    metadata: { count: results.length },
  });

  return NextResponse.json({ status: 'ok', imported: results.length });
}
