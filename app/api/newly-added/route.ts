import { NextRequest, NextResponse } from 'next/server';
import { optionalIdentity } from '@/lib/optional-identity';
import { getNewlyAddedItems } from '@/lib/newly-added';

export const dynamic = 'force-dynamic';

// FR-6.1: up to 2 items published repository-wide in the last 7 days, newest first.
export async function GET(req: NextRequest) {
  const identity = await optionalIdentity(req);
  const items = await getNewlyAddedItems({ loginType: identity?.loginType ?? null });
  return NextResponse.json({ items });
}
