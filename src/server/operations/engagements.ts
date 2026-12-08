import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, notInArray } from "drizzle-orm";
import { getDatabase } from "../db";
import { engagement, workItem } from "../db/operations-schema";
import { requireClient } from "../clients/access";
import { AccessError } from "../access";
import {
  engagementProfile,
  engagementStatuses,
  enumValue,
  opaqueId,
} from "@/lib/operations";
import { inputVersion, objectInput, requestKey } from "@/lib/client-validation";
import { requireEngagement } from "./access";
import {
  assertVersion,
  lockOperationClient,
  operationLog,
} from "./transactions";
export async function createEngagement(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const data = objectInput(input),
    clientId = opaqueId(data.clientId, "Client", true)!;
  const context = await requireClient(headers, firmId, clientId),
    profile = engagementProfile(input),
    requestId = requestKey(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(tx, context, clientId, true);
    const [created] = await tx
      .insert(engagement)
      .values({
        id: randomUUID(),
        firmId,
        clientId,
        requestId,
        ...profile,
        createdBy: current.account.user.id,
      })
      .onConflictDoNothing({
        target: [engagement.firmId, engagement.requestId],
      })
      .returning();
    if (created) {
      await operationLog(
        tx,
        current,
        clientId,
        "engagement",
        created.id,
        "engagement.created",
      );
      return created;
    }
    const [existing] = await tx
      .select()
      .from(engagement)
      .where(
        and(eq(engagement.firmId, firmId), eq(engagement.requestId, requestId)),
      )
      .limit(1);
    if (
      !existing ||
      existing.clientId !== clientId ||
      Object.entries(profile).some(
        ([key, value]) => existing[key as keyof typeof existing] !== value,
      )
    )
      throw new AccessError(
        409,
        "REQUEST_ALREADY_USED",
        "This creation request was already used. Refresh before creating another engagement.",
      );
    return existing;
  });
}
export async function updateEngagement(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireEngagement(headers, firmId, id),
    profile = engagementProfile(input),
    version = inputVersion(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
      tx,
      context,
      context.record.clientId,
      true,
    );
    const [record] = await tx
      .select()
      .from(engagement)
      .where(and(eq(engagement.firmId, firmId), eq(engagement.id, id)))
      .for("update");
    assertVersion(record, version);
    if (record.status === "closed")
      throw new AccessError(
        409,
        "ENGAGEMENT_CLOSED",
        "Reopen this engagement before editing it.",
      );
    if (
      Object.entries(profile).every(
        ([key, value]) => record[key as keyof typeof record] === value,
      )
    )
      return record;
    const [saved] = await tx
      .update(engagement)
      .set({ ...profile, version: record.version + 1, updatedAt: new Date() })
      .where(eq(engagement.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      record.clientId,
      "engagement",
      id,
      "engagement.updated",
    );
    return saved;
  });
}
export async function setEngagementStatus(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireEngagement(headers, firmId, id),
    version = inputVersion(input),
    status = enumValue(
      objectInput(input).status,
      engagementStatuses,
      "engagement status",
    );
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
      tx,
      context,
      context.record.clientId,
      true,
    );
    const [record] = await tx
      .select()
      .from(engagement)
      .where(and(eq(engagement.firmId, firmId), eq(engagement.id, id)))
      .for("update");
    assertVersion(record, version);
    if (record.status === status) return record;
    if (record.status === "closed" && status !== "active")
      throw new AccessError(
        409,
        "INVALID_TRANSITION",
        "Reopen the engagement before pausing it.",
      );
    if (status === "closed") {
      const [open] = await tx
        .select({ count: count() })
        .from(workItem)
        .where(
          and(
            eq(workItem.firmId, firmId),
            eq(workItem.engagementId, id),
            notInArray(workItem.status, ["completed", "cancelled"]),
          ),
        );
      if (open.count)
        throw new AccessError(
          409,
          "UNFINISHED_WORK",
          "Complete or cancel unfinished work before closing this engagement.",
        );
    }
    const [saved] = await tx
      .update(engagement)
      .set({ status, version: record.version + 1, updatedAt: new Date() })
      .where(eq(engagement.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      record.clientId,
      "engagement",
      id,
      `engagement.${status}`,
    );
    return saved;
  });
}
