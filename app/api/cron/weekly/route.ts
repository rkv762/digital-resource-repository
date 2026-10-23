import { NextRequest, NextResponse } from 'next/server';
import { runWeeklyLinkCheck } from '@/lib/jobs/weekly-link-check';
import { runWeeklyAuditRetentionReport } from '@/lib/jobs/weekly-audit-retention-report';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Invoked by Vercel Cron (see vercel.json, "0 3 * * 1" — Monday 03:00) with
// `Authorization: Bearer ${CRON_SECRET}` automatically attached by the
// platform. Runs FR-3.8's broken-link check and FR-12.1's audit-retention
// report together — both are weekly jobs sharing this one cron slot (see
// app/api/cron/daily/route.ts for why only 2 slots are used in total).
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const [linkCheck, retentionReport] = await Promise.all([
    runWeeklyLinkCheck(),
    runWeeklyAuditRetentionReport(),
  ]);

  return NextResponse.json({ linkCheck, retentionReport });
}
