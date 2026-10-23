import { NextRequest, NextResponse } from 'next/server';
import { requestIdentity } from '@/lib/request-identity';
import { getKpiSnapshot } from '@/lib/kpi/aggregate';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

// FR-11.3: the Admin-facing KPI dashboard's single data source — launch,
// usage, content-quality (incl. FR-6.7 feedback) and impact KPIs, plus the
// storage-utilisation trend vs. the SRS 6.1 Year-1 baseline.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const snapshot = await getKpiSnapshot();
  return NextResponse.json(snapshot);
}

const manualKpiEntrySchema = z.object({
  kpiName: z.string().trim().min(1).max(200),
  value: z.number(),
  unit: z.string().trim().max(50).optional(),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  notes: z.string().trim().max(2000).optional(),
});

// FR-11.3: impact KPIs the System cannot measure itself (e.g. time saved,
// reduction in duplicate queries) are entered manually here and displayed
// alongside the computed KPIs above, never conflated with them.
export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = manualKpiEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }
  const entry = await prisma.manualKpiEntry.create({
    data: {
      kpiName: parsed.data.kpiName,
      value: parsed.data.value,
      unit: parsed.data.unit,
      periodStart: new Date(parsed.data.periodStart),
      periodEnd: new Date(parsed.data.periodEnd),
      enteredById: identity.userId,
      notes: parsed.data.notes,
    },
  });
  return NextResponse.json({ entry });
}
