import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { recurringRule } from "../db/automation-schema";
import { engagement, workItem, operationEvent } from "../db/operations-schema";
import { client } from "../db/client-schema";
import { firm } from "../db/firm-schema";
import { member } from "../db/schema";
import { validateWorkPeople } from "../operations/assignments";
import { nextOccurrence, addDays } from "@/lib/recurrence";
import { workProfile, todayInZone } from "@/lib/operations";
const occurrenceKey = (id: string, date: string) => {
  const h = createHash("sha256").update(`${id}:${date}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-b${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
export async function generateRecurring(firmId?: string) {
  const db = getDatabase(),
    rules = await db
      .select({
        id: recurringRule.id,
        clientId: recurringRule.clientId,
        version: recurringRule.version,
      })
      .from(recurringRule)
      .innerJoin(firm, eq(firm.id, recurringRule.firmId))
      .where(
        and(
          firmId ? eq(recurringRule.firmId, firmId) : undefined,
          eq(recurringRule.active, true),
          sql`${recurringRule.nextDate} <= (now() at time zone ${firm.timeZone})::date`,
        ),
      )
      .orderBy(recurringRule.nextDate)
      .limit(20);
  let generated = 0,
    paused = 0;
  for (const candidate of rules) {
    try {
      generated += await db.transaction(async (tx) => {
        await tx
          .select({ id: client.id })
          .from(client)
          .where(eq(client.id, candidate.clientId))
          .for("update");
        const [r] = await tx
          .select()
          .from(recurringRule)
          .where(
            and(
              eq(recurringRule.id, candidate.id),
              eq(recurringRule.active, true),
            ),
          )
          .for("update", { skipLocked: true });
        if (!r) return 0;
        const [owner] = await tx
            .select({ id: member.id })
            .from(member)
            .where(
              and(
                eq(member.organizationId, r.firmId),
                eq(member.userId, r.createdBy),
                inArray(member.role, ["owner", "admin"]),
              ),
            )
            .for("share"),
          [c] = await tx
            .select()
            .from(client)
            .where(eq(client.id, r.clientId))
            .for("update"),
          [parent] = await tx
            .select()
            .from(engagement)
            .where(eq(engagement.id, r.engagementId))
            .for("share"),
          [workspace] = await tx
            .select()
            .from(firm)
            .where(eq(firm.id, r.firmId));
        if (
          !owner ||
          !c ||
          c.archivedAt ||
          !parent ||
          parent.status !== "active"
        ) {
          await tx
            .update(recurringRule)
            .set({
              active: false,
              lastError:
                "Review staff permission, client status and engagement status before resuming.",
              version: r.version + 1,
            })
            .where(eq(recurringRule.id, r.id));
          paused++;
          return 0;
        }
        const template = r.template as {
          assigneeId: string | null;
          reviewerId: string | null;
          priority: string;
          internalNotes: string | null;
        };
        await validateWorkPeople(
          tx,
          { workspace: { id: r.firmId } },
          r.clientId,
          template.assigneeId,
          template.reviewerId,
        );
        let date = r.nextDate,
          added = 0,
          processed = 0,
          today = todayInZone(workspace.timeZone);
        while (date <= today && processed < 10) {
          const profile = workProfile(
              {
                ...template,
                engagementId: r.engagementId,
                title: r.title,
                period: date,
                targetDate: addDays(date, r.targetOffset),
                statutoryDate:
                  r.statutoryOffset === null
                    ? null
                    : addDays(date, r.statutoryOffset),
              },
              r.createdBy,
            ),
            [created] = await tx
              .insert(workItem)
              .values({
                id: randomUUID(),
                firmId: r.firmId,
                clientId: r.clientId,
                requestId: occurrenceKey(r.id, date),
                ...profile,
                createdBy: r.createdBy,
              })
              .onConflictDoNothing({
                target: [workItem.firmId, workItem.requestId],
              })
              .returning({ id: workItem.id });
          if (created) {
            added++;
            await tx.insert(operationEvent).values({
              id: randomUUID(),
              firmId: r.firmId,
              clientId: r.clientId,
              entityType: "work",
              entityId: created.id,
              action: "work.generated",
              actorId: r.createdBy,
            });
          }
          date = nextOccurrence(date, r.cadence, r.anchorDay);
          processed++;
        }
        await tx
          .update(recurringRule)
          .set({
            nextDate: date,
            lastError: null,
            version: r.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(recurringRule.id, r.id));
        return added;
      });
    } catch {
      await db
        .update(recurringRule)
        .set({
          active: false,
          lastError:
            "Generation failed. Check staff/client assignments and rule dates before resuming.",
          version: sql`${recurringRule.version}+1`,
        })
        .where(
          and(
            eq(recurringRule.id, candidate.id),
            eq(recurringRule.version, candidate.version),
          ),
        );
      paused++;
    }
  }
  return { generated, rulesPaused: paused };
}
