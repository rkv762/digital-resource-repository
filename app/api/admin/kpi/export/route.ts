import { NextRequest, NextResponse } from 'next/server';
import { requestIdentity } from '@/lib/request-identity';
import { getKpiSnapshot, kpiSnapshotToCsv } from '@/lib/kpi/aggregate';

export const dynamic = 'force-dynamic';

// FR-11.4: export KPI data as CSV.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const snapshot = await getKpiSnapshot();
  const csv = kpiSnapshotToCsv(snapshot);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="kpi-export-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
