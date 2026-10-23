import { prisma } from '../prisma';
import { computeTurnaroundByItem, averageHours, type TurnaroundResult } from './turnaround';

// FR-11.3: aggregates launch/usage/content-quality/impact KPIs for the Admin
// dashboard. Impact KPIs the System cannot measure itself (e.g. time saved)
// come from ManualKpiEntry (entered via a simple form) and are returned
// alongside the computed ones, never mixed together into a single number.
//
// FR-13.8: usage KPIs are split into public (anonymous) vs. Member activity
// wherever the underlying log distinguishes them — SearchQueryLog.isAnonymous
// for searches, AuditEvent.actorId null-vs-set for views/downloads (the
// chokepoint both app/api/items/[id]/route.ts and .../download/route.ts
// write through).

// SRS Section 6.1 Year-1 storage baseline: ~15-18GB raw content, ~30-35GB
// with backup/replication overhead. Kept as a named constant (not
// hard-validated against) so the dashboard can show "where are we against
// the baseline" without claiming false precision about what "overhead"
// means for a deployment this app has no visibility into (backup policy,
// replication factor, etc. are ops decisions, not something this code can
// observe).
export const YEAR_1_STORAGE_BASELINE_RAW_BYTES = 16_500_000_000; // midpoint of 15-18GB
export const YEAR_1_STORAGE_BASELINE_WITH_OVERHEAD_BYTES = 32_500_000_000; // midpoint of 30-35GB

export interface KpiSnapshot {
  generatedAt: string;
  launch: {
    totalPublishedItems: number;
    totalActiveMembers: number;
  };
  usage: {
    totalViews: number;
    totalDownloads: number;
    totalSearches: number;
    zeroResultSearches: number;
    anonymousSearches: number;
    memberSearches: number;
    anonymousDownloads: number;
    memberDownloads: number;
    anonymousViews: number;
    memberViews: number;
  };
  contentQuality: {
    feedbackUsefulCount: number;
    feedbackNotUsefulCount: number;
    feedbackUsefulPercent: number | null;
  };
  turnaround: {
    averageTotalHours: number | null;
    averageAdminHours: number | null;
    averageReviewerHours: number | null;
    averageApproverHours: number | null;
    sampleSize: number;
  };
  storage: {
    totalRawBytes: number;
    baselineRawBytes: number;
    baselineWithOverheadBytes: number;
    percentOfRawBaseline: number | null;
  };
  impact: Array<{
    id: string;
    kpiName: string;
    value: number;
    unit: string | null;
    periodStart: string;
    periodEnd: string;
    notes: string | null;
  }>;
}

export async function getKpiSnapshot(): Promise<KpiSnapshot> {
  const [
    totalPublishedItems,
    totalActiveMembers,
    viewAggregate,
    downloadAggregate,
    totalSearches,
    zeroResultSearches,
    anonymousSearches,
    anonymousDownloadEvents,
    anonymousViewEvents,
    memberDownloadEvents,
    memberViewEvents,
    feedbackUseful,
    feedbackNotUseful,
    fileSizeAggregate,
    manualEntries,
    workflowEvents,
  ] = await Promise.all([
    prisma.contentItem.count({ where: { state: 'PUBLISHED' } }),
    prisma.user.count({ where: { loginType: 'MEMBER', isActive: true } }),
    prisma.contentItem.aggregate({ _sum: { viewCount: true } }),
    prisma.contentItem.aggregate({ _sum: { downloadCount: true } }),
    prisma.searchQueryLog.count(),
    prisma.searchQueryLog.count({ where: { resultCount: 0 } }),
    prisma.searchQueryLog.count({ where: { isAnonymous: true } }),
    prisma.auditEvent.count({ where: { action: 'content.download', actorId: null } }),
    prisma.auditEvent.count({ where: { action: 'content.view', actorId: null } }),
    prisma.auditEvent.count({ where: { action: 'content.download', actorId: { not: null } } }),
    prisma.auditEvent.count({ where: { action: 'content.view', actorId: { not: null } } }),
    prisma.itemFeedback.count({ where: { useful: true } }),
    prisma.itemFeedback.count({ where: { useful: false } }),
    prisma.contentFile.aggregate({ _sum: { sizeBytes: true } }),
    prisma.manualKpiEntry.findMany({ orderBy: { periodStart: 'desc' } }),
    prisma.workflowEvent.findMany({ where: { contentItemId: { not: null } }, select: { contentItemId: true, fromState: true, toState: true, createdAt: true } }),
  ]);

  const totalDownloads = downloadAggregate._sum.downloadCount ?? 0;
  const totalViews = viewAggregate._sum.viewCount ?? 0;
  const totalFeedback = feedbackUseful + feedbackNotUseful;

  const turnaroundByItem = computeTurnaroundByItem(
    workflowEvents.map((e) => ({ contentItemId: e.contentItemId, fromState: e.fromState, toState: e.toState, createdAt: e.createdAt })),
  );
  const turnaroundResults: TurnaroundResult[] = Array.from(turnaroundByItem.values());

  const totalRawBytes = Number(fileSizeAggregate._sum.sizeBytes ?? 0n);

  return {
    generatedAt: new Date().toISOString(),
    launch: {
      totalPublishedItems,
      totalActiveMembers,
    },
    usage: {
      totalViews,
      totalDownloads,
      totalSearches,
      zeroResultSearches,
      anonymousSearches,
      memberSearches: totalSearches - anonymousSearches,
      anonymousDownloads: anonymousDownloadEvents,
      memberDownloads: memberDownloadEvents,
      anonymousViews: anonymousViewEvents,
      memberViews: memberViewEvents,
    },
    contentQuality: {
      feedbackUsefulCount: feedbackUseful,
      feedbackNotUsefulCount: feedbackNotUseful,
      feedbackUsefulPercent: totalFeedback > 0 ? (feedbackUseful / totalFeedback) * 100 : null,
    },
    turnaround: {
      averageTotalHours: averageHours(turnaroundResults, 'totalHours'),
      averageAdminHours: averageHours(turnaroundResults, 'adminHours'),
      averageReviewerHours: averageHours(turnaroundResults, 'reviewerHours'),
      averageApproverHours: averageHours(turnaroundResults, 'approverHours'),
      sampleSize: turnaroundResults.filter((r) => r.totalHours !== null).length,
    },
    storage: {
      totalRawBytes,
      baselineRawBytes: YEAR_1_STORAGE_BASELINE_RAW_BYTES,
      baselineWithOverheadBytes: YEAR_1_STORAGE_BASELINE_WITH_OVERHEAD_BYTES,
      percentOfRawBaseline: (totalRawBytes / YEAR_1_STORAGE_BASELINE_RAW_BYTES) * 100,
    },
    impact: manualEntries.map((m) => ({
      id: m.id,
      kpiName: m.kpiName,
      value: m.value,
      unit: m.unit,
      periodStart: m.periodStart.toISOString(),
      periodEnd: m.periodEnd.toISOString(),
      notes: m.notes,
    })),
  };
}

/** FR-11.4: flattens the snapshot into CSV rows — one metric per row, kept
 * deliberately flat (no nested JSON in a cell) so it opens cleanly in any
 * spreadsheet tool. */
export function kpiSnapshotToCsv(snapshot: KpiSnapshot): string {
  const lines: string[] = ['category,metric,value,unit'];
  const push = (category: string, metric: string, value: string | number, unit = '') => {
    lines.push(`${category},${metric},${value},${unit}`);
  };

  push('launch', 'totalPublishedItems', snapshot.launch.totalPublishedItems);
  push('launch', 'totalActiveMembers', snapshot.launch.totalActiveMembers);

  push('usage', 'totalViews', snapshot.usage.totalViews);
  push('usage', 'totalDownloads', snapshot.usage.totalDownloads);
  push('usage', 'totalSearches', snapshot.usage.totalSearches);
  push('usage', 'zeroResultSearches', snapshot.usage.zeroResultSearches);
  push('usage', 'anonymousSearches', snapshot.usage.anonymousSearches);
  push('usage', 'memberSearches', snapshot.usage.memberSearches);
  push('usage', 'anonymousDownloads', snapshot.usage.anonymousDownloads);
  push('usage', 'memberDownloads', snapshot.usage.memberDownloads);
  push('usage', 'anonymousViews', snapshot.usage.anonymousViews);
  push('usage', 'memberViews', snapshot.usage.memberViews);

  push('contentQuality', 'feedbackUsefulCount', snapshot.contentQuality.feedbackUsefulCount);
  push('contentQuality', 'feedbackNotUsefulCount', snapshot.contentQuality.feedbackNotUsefulCount);
  push('contentQuality', 'feedbackUsefulPercent', snapshot.contentQuality.feedbackUsefulPercent ?? '', '%');

  push('turnaround', 'averageTotalHours', snapshot.turnaround.averageTotalHours ?? '', 'hours');
  push('turnaround', 'averageAdminHours', snapshot.turnaround.averageAdminHours ?? '', 'hours');
  push('turnaround', 'averageReviewerHours', snapshot.turnaround.averageReviewerHours ?? '', 'hours');
  push('turnaround', 'averageApproverHours', snapshot.turnaround.averageApproverHours ?? '', 'hours');
  push('turnaround', 'sampleSize', snapshot.turnaround.sampleSize);

  push('storage', 'totalRawBytes', snapshot.storage.totalRawBytes, 'bytes');
  push('storage', 'baselineRawBytes', snapshot.storage.baselineRawBytes, 'bytes');
  push('storage', 'baselineWithOverheadBytes', snapshot.storage.baselineWithOverheadBytes, 'bytes');
  push('storage', 'percentOfRawBaseline', snapshot.storage.percentOfRawBaseline?.toFixed(2) ?? '', '%');

  for (const entry of snapshot.impact) {
    push('impact', entry.kpiName, entry.value, entry.unit ?? '');
  }

  return lines.join('\n');
}
