import "server-only";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { and, count, desc, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { recurringRule } from "../db/automation-schema";
import { engagement } from "../db/operations-schema";
import { client } from "../db/client-schema";
import { requireManager } from "../management/access";
import { requireEngagement } from "../operations/access";
import {
  lockOperationClient,
  validateWorkPeople,
  assertVersion,
  operationLog,
} from "../operations/transactions";
import { ruleProfile } from "@/lib/recurrence";
import { inputVersion, requestKey, objectInput } from "@/lib/client-validation";
import { AccessError } from "../access";
import { pageWindow, type OperationSearch } from "../operations/reads";
export async function saveRule(
  headers: Headers,
  firmId: string,
  id: string | null,
  input: unknown,
) {
  const profile = ruleProfile(input),
    context = await requireEngagement(headers, firmId, profile.engagementId);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
      tx,
      context,
      context.record.clientId,
      true,
    );
    const [parent] = await tx
      .select()
      .from(engagement)
      .where(eq(engagement.id, profile.engagementId))
      .for("update");
    if (parent.status !== "active")
      throw new AccessError(
        409,
        "ENGAGEMENT_NOT_ACTIVE",
        "Activate the engagement before configuring recurring work.",
      );
    await validateWorkPeople(
      tx,
      current,
      parent.clientId,
      profile.template.assigneeId,
      profile.template.reviewerId,
    );
    if (id) {
      const [record] = await tx
        .select()
        .from(recurringRule)
        .where(and(eq(recurringRule.firmId, firmId), eq(recurringRule.id, id)))
        .for("update");
      if (!record)
        throw new AccessError(
          404,
          "RULE_NOT_FOUND",
          "This rule is unavailable.",
        );
      assertVersion(record, inputVersion(input));
      if (record.engagementId !== profile.engagementId)
        throw new AccessError(
          400,
          "IMMUTABLE_ENGAGEMENT",
          "Create a new rule for a different engagement.",
        );
      const [saved] = await tx
        .update(recurringRule)
        .set({
          ...profile,
          version: record.version + 1,
          lastError: null,
          updatedAt: new Date(),
        })
        .where(eq(recurringRule.id, id))
        .returning();
      await operationLog(
        tx,
        current,
        parent.clientId,
        "recurrence",
        id,
        "recurrence.updated",
      );
      return { id: saved.id };
    }
    const requestId = requestKey(input),
      [created] = await tx
        .insert(recurringRule)
        .values({
          id: randomUUID(),
          firmId,
          clientId: parent.clientId,
          requestId,
          ...profile,
          createdBy: current.account.user.id,
        })
        .onConflictDoNothing({
          target: [recurringRule.firmId, recurringRule.requestId],
        })
        .returning();
    if (created) {
      await operationLog(
        tx,
        current,
        parent.clientId,
        "recurrence",
        created.id,
        "recurrence.created",
      );
      return { id: created.id };
    }
    const [existing] = await tx
      .select()
      .from(recurringRule)
      .where(
        and(
          eq(recurringRule.firmId, firmId),
          eq(recurringRule.requestId, requestId),
        ),
      );
    if (
      !existing ||
      Object.entries(profile).some(
        ([key, value]) =>
          !isDeepStrictEqual(existing[key as keyof typeof existing], value),
      )
    )
      throw new AccessError(
        409,
        "REQUEST_USED",
        "Start a fresh recurring rule.",
      );
    return { id: existing.id };
  });
}
export async function toggleRule(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    d = objectInput(input);
  if (typeof d.active !== "boolean")
    throw new AccessError(400, "INVALID_STATE", "Choose active or paused.");
  const [found] = await getDatabase()
    .select()
    .from(recurringRule)
    .where(and(eq(recurringRule.firmId, firmId), eq(recurringRule.id, id)));
  if (!found)
    throw new AccessError(
      404,
      "RULE_NOT_FOUND",
      "This recurring rule is unavailable.",
    );
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        found.clientId,
        true,
      ),
      [record] = await tx
        .select()
        .from(recurringRule)
        .where(eq(recurringRule.id, id))
        .for("update");
    assertVersion(record, inputVersion(input));
    await tx
      .update(recurringRule)
      .set({
        active: d.active as boolean,
        version: record.version + 1,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(recurringRule.id, id));
    await operationLog(
      tx,
      current,
      record.clientId,
      "recurrence",
      id,
      d.active ? "recurrence.resumed" : "recurrence.paused",
    );
    return { id };
  });
}
export async function listRules(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  await requireManager(headers, firmId);
  const db = getDatabase(),
    where = eq(recurringRule.firmId, firmId),
    [total] = await db
      .select({ count: count() })
      .from(recurringRule)
      .where(where),
    paging = pageWindow(total.count, search.page),
    records = await db
      .select({
        record: recurringRule,
        clientName: client.name,
        engagementName: engagement.name,
      })
      .from(recurringRule)
      .innerJoin(client, eq(client.id, recurringRule.clientId))
      .innerJoin(engagement, eq(engagement.id, recurringRule.engagementId))
      .where(where)
      .orderBy(desc(recurringRule.createdAt), recurringRule.id)
      .limit(20)
      .offset(paging.offset);
  return { records, total: total.count, ...paging };
}
