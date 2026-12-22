import { and, eq, inArray, lte } from 'drizzle-orm';
import { db } from '../../database/index.ts';
import { notifications, odRequests } from '../../database/schema.ts';
import { evaluateOdSchedulerTransitions } from '../../frontend/src/domain/rules.ts';

/**
 * Idempotent post-event OD confirmation, 48h SLA escalation & 30-day expiry cleanup.
 * Runs safely on-demand (serverless-resilient) without polling loops or startup DB probes.
 */
export async function syncOdLifecycleTransitions(now: Date = new Date()): Promise<{
  promptedCount: number;
  escalatedCount: number;
  purgedCount: number;
}> {
  try {
    // Purge rejected or changes-requested ODs past their 30-day retention window
    const expiredOds = await db
      .select({ id: odRequests.id })
      .from(odRequests)
      .where(
        and(
          inArray(odRequests.principalApprovalStatus, ['REJECTED', 'CHANGES_REQUESTED']),
          lte(odRequests.principalExpiresAt, now)
        )
      );

    let purgedCount = 0;
    if (expiredOds.length > 0) {
      const expiredIds = expiredOds.map((o) => o.id);
      await db.delete(odRequests).where(inArray(odRequests.id, expiredIds));
      purgedCount = expiredIds.length;
    }

    const activeOds = await db
      .select({
        id: odRequests.id,
        odCode: odRequests.odCode,
        eventTitle: odRequests.eventTitle,
        coordinatorId: odRequests.coordinatorId,
        status: odRequests.status,
        endDate: odRequests.endDate,
        promptSentAt: odRequests.promptSentAt,
        slaEscalated: odRequests.slaEscalated,
      })
      .from(odRequests)
      .where(inArray(odRequests.status, ['PENDING_EVENT', 'AWAITING_CONFIRMATION']));

    const { toAwaitConfirmationIds, toEscalateSlaIds } =
      evaluateOdSchedulerTransitions(activeOds, now);

    if (toAwaitConfirmationIds.length > 0) {
      for (const id of toAwaitConfirmationIds) {
        const od = activeOds.find((o) => o.id === id);
        if (!od) continue;
        await db.transaction(async (tx) => {
          await tx
            .update(odRequests)
            .set({
              status: 'AWAITING_CONFIRMATION',
              promptSentAt: now,
            })
            .where(eq(odRequests.id, id));

          await tx.insert(notifications).values({
            recipientId: od.coordinatorId,
            type: 'OD_CONFIRMATION_PROMPT',
            title: `Post-Event Confirmation Required (${od.odCode})`,
            message: `${od.eventTitle} concluded on ${od.endDate}. Please confirm student attendance and publish participation outcomes.`,
            referenceType: 'OD_REQUEST',
            referenceId: od.id,
          });
        });
      }
    }

    if (toEscalateSlaIds.length > 0) {
      for (const id of toEscalateSlaIds) {
        const od = activeOds.find((o) => o.id === id);
        if (!od) continue;
        await db.transaction(async (tx) => {
          await tx
            .update(odRequests)
            .set({ slaEscalated: true })
            .where(eq(odRequests.id, id));

          await tx.insert(notifications).values({
            recipientId: od.coordinatorId,
            type: 'OD_SLA_REMINDER',
            title: `SLA Escalation: ${od.odCode} Exceeds 48 Hours`,
            message: `Post-event confirmation for ${od.eventTitle} is overdue by more than 48 hours and has been flagged on the Admin SLA Monitor.`,
            referenceType: 'OD_REQUEST',
            referenceId: od.id,
          });
        });
      }
    }

    return {
      promptedCount: toAwaitConfirmationIds.length,
      escalatedCount: toEscalateSlaIds.length,
      purgedCount,
    };
  } catch (error) {
    console.error('OD lifecycle transition sync failed:', error);
    return { promptedCount: 0, escalatedCount: 0, purgedCount: 0 };
  }
}
