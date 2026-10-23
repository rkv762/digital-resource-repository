import { NextRequest, NextResponse } from 'next/server';
import { runDailyDigest } from '@/lib/jobs/daily-digest';
import { runExpertPiiDeletionSweep } from '@/lib/jobs/expert-pii-deletion-sweep';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Invoked by Vercel Cron (see vercel.json, "0 7 * * *" — 07:00 daily) with
// `Authorization: Bearer ${CRON_SECRET}` automatically attached by the
// platform: https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs.
// Runs FR-6.5's daily digest and FR-8.3's PII-deletion sweep together —
// both are daily jobs, and the free Vercel plan allows only 2 cron
// schedules in total, so they share this one slot rather than each wanting
// their own.
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const [digest, piiSweep] = await Promise.all([runDailyDigest(), runExpertPiiDeletionSweep()]);

  return NextResponse.json({ digest, piiSweep });
}
