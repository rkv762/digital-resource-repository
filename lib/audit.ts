import { prisma } from './prisma';

// FR-1.7 requires every failed sign-in attempt to be logged; FR-12.1 requires
// an append-only audit trail more generally. One chokepoint for both.
export async function recordAuditEvent(params: {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  result: 'SUCCESS' | 'FAILURE';
  sessionId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await prisma.auditEvent.create({
    data: {
      actorId: params.actorId ?? undefined,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? undefined,
      result: params.result,
      sessionId: params.sessionId ?? undefined,
      ipAddress: params.ipAddress ?? undefined,
      metadata: params.metadata as any,
    },
  });
}
