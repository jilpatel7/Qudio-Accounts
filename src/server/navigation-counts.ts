import "server-only";
import { and, count, eq, isNull, lt, notInArray, sql } from "drizzle-orm";
import { getDatabase } from "./db";
import { client } from "./db/client-schema";
import { workItem } from "./db/operations-schema";
import { deadline } from "./db/compliance-schema";
import { invoice } from "./db/billing-schema";
import { notification } from "./db/queue-schema";
import { clientScope, type FirmContext } from "./clients/access";
import { workScope, isManager } from "./operations/access";
import { notificationScope } from "./automation/notifications";
import { paidFor } from "./billing/reads";
import { todayInZone } from "@/lib/operations";
export type AttentionCounts = {
  work: number;
  compliance: number;
  billing: number;
  notifications: number;
};
export async function attentionCounts(
  context: FirmContext,
  openWorkCount?: number,
): Promise<AttentionCounts> {
  const db = getDatabase(),
    today = todayInZone(context.workspace.timeZone);
  const activeWork = and(
    workScope(context),
    isNull(client.archivedAt),
    notInArray(workItem.status, ["completed", "cancelled"]),
  );
  const [work, filing, statutory, unpaid, unread] = await Promise.all([
    openWorkCount === undefined
      ? db
          .select({ total: count() })
          .from(workItem)
          .innerJoin(client, eq(client.id, workItem.clientId))
          .where(activeWork)
      : Promise.resolve([{ total: openWorkCount }]),
    db
      .select({ total: count() })
      .from(deadline)
      .innerJoin(client, eq(client.id, deadline.clientId))
      .leftJoin(workItem, eq(workItem.id, deadline.workId))
      .where(
        and(
          eq(deadline.firmId, context.workspace.id),
          clientScope(context),
          isNull(client.archivedAt),
          eq(deadline.status, "pending"),
          lt(deadline.dueDate, today),
          sql`(${deadline.workId} is null or ${workScope(context)})`,
        ),
      ),
    db
      .select({ total: count() })
      .from(workItem)
      .innerJoin(client, eq(client.id, workItem.clientId))
      .where(and(activeWork, lt(workItem.statutoryDate, today))),
    // Employees never query firm financial totals, even when assigned to a client.
    isManager(context)
      ? db
          .select({ total: count() })
          .from(invoice)
          .where(
            and(
              eq(invoice.firmId, context.workspace.id),
              eq(invoice.state, "issued"),
              sql`${invoice.total} > ${paidFor}`,
            ),
          )
      : Promise.resolve([{ total: 0 }]),
    db
      .select({ total: count() })
      .from(notification)
      .where(and(notificationScope(context), isNull(notification.readAt))),
  ]);
  return {
    work: work[0].total,
    compliance: filing[0].total + statutory[0].total,
    billing: unpaid[0].total,
    notifications: unread[0].total,
  };
}
