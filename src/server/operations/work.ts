import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { engagement, workItem } from "../db/operations-schema";
import { documentRequest } from "../db/document-schema";
import { AccessError } from "../access";
import {
  allowedWorkTransition,
  enumValue,
  opaqueId,
  operationText,
  workProfile,
  workStatuses,
} from "@/lib/operations";
import { inputVersion, objectInput, requestKey } from "@/lib/client-validation";
import {
  canPrepare,
  canReview,
  isManager,
  requireEngagement,
  requireWork,
} from "./access";
import {
  assertVersion,
  lockOperationClient,
  lockWork,
  operationLog,
  validateWorkPeople,
} from "./transactions";
export async function createWork(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const engagementId = opaqueId(
      objectInput(input).engagementId,
      "Engagement",
      true,
    )!,
    context = await requireEngagement(headers, firmId, engagementId);
  const profile = workProfile(input, context.account.user.id),
    requestId = requestKey(input);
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
      .where(
        and(eq(engagement.firmId, firmId), eq(engagement.id, engagementId)),
      )
      .for("update");
    if (parent.status !== "active")
      throw new AccessError(
        409,
        "ENGAGEMENT_NOT_ACTIVE",
        "Activate the engagement before creating work.",
      );
    await validateWorkPeople(
      tx,
      current,
      parent.clientId,
      profile.assigneeId,
      profile.reviewerId,
    );
    const [created] = await tx
      .insert(workItem)
      .values({
        id: randomUUID(),
        firmId,
        clientId: parent.clientId,
        requestId,
        ...profile,
        createdBy: current.account.user.id,
      })
      .onConflictDoNothing({ target: [workItem.firmId, workItem.requestId] })
      .returning();
    if (created) {
      await operationLog(
        tx,
        current,
        parent.clientId,
        "work",
        created.id,
        "work.created",
      );
      return created;
    }
    const [existing] = await tx
      .select()
      .from(workItem)
      .where(
        and(eq(workItem.firmId, firmId), eq(workItem.requestId, requestId)),
      )
      .limit(1);
    if (
      !existing ||
      Object.entries(profile).some(
        ([key, value]) => existing[key as keyof typeof existing] !== value,
      )
    )
      throw new AccessError(
        409,
        "REQUEST_ALREADY_USED",
        "This creation request was already used. Refresh and try again.",
      );
    return existing;
  });
}
export async function updateWork(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireWork(headers, firmId, id),
    profile = workProfile(input, context.account.user.id),
    version = inputVersion(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
        true,
      ),
      record = await lockWork(tx, current, id, context.record.clientId);
    assertVersion(record, version);
    if (["completed", "cancelled"].includes(record.status))
      throw new AccessError(
        409,
        "WORK_READ_ONLY",
        "Reopen this work item before editing it.",
      );
    if (profile.engagementId !== record.engagementId)
      throw new AccessError(
        400,
        "IMMUTABLE_ENGAGEMENT",
        "Work cannot be moved between engagements.",
      );
    await validateWorkPeople(
      tx,
      current,
      record.clientId,
      profile.assigneeId,
      profile.reviewerId,
    );
    if (
      Object.entries(profile).every(
        ([key, value]) => record[key as keyof typeof record] === value,
      )
    )
      return record;
    const [saved] = await tx
      .update(workItem)
      .set({ ...profile, version: record.version + 1, updatedAt: new Date() })
      .where(eq(workItem.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      record.clientId,
      "work",
      id,
      "work.updated",
    );
    return saved;
  });
}
export async function setWorkStatus(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireWork(headers, firmId, id),
    version = inputVersion(input),
    status = enumValue(objectInput(input).status, workStatuses, "work status");
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
      ),
      record = await lockWork(tx, current, id, context.record.clientId);
    assertVersion(record, version);
    if (record.status === status) return record;
    if (!allowedWorkTransition(record.status, status))
      throw new AccessError(
        409,
        "INVALID_TRANSITION",
        "This status change is not allowed from the current state.",
      );
    const manager = isManager(current),
      review = canReview(current, record),
      prepare = canPrepare(current, record);
    const managerAction =
      status === "cancelled" ||
      record.status === "completed" ||
      record.status === "cancelled";
    if (
      (managerAction && !manager) ||
      (status === "completed" && !review) ||
      (["blocked", "in_review"].includes(status) && !prepare) ||
      (status === "in_progress" &&
        !prepare &&
        !(record.status === "in_review" && review))
    )
      throw new AccessError(
        403,
        "WORK_ACTION_FORBIDDEN",
        "Your work role does not allow this status change.",
      );
    if (record.status === "completed" || record.status === "cancelled") {
      const [parent] = await tx
        .select({ status: engagement.status })
        .from(engagement)
        .where(eq(engagement.id, record.engagementId));
      if (parent.status === "closed")
        throw new AccessError(
          409,
          "ENGAGEMENT_CLOSED",
          "Reopen the engagement before reactivating this work.",
        );
    }
    if (status === "completed") {
      if (record.reviewerId && record.status !== "in_review")
        throw new AccessError(
          409,
          "REVIEW_REQUIRED",
          "Submit this work for review before completing it.",
        );
      const [open] = await tx
        .select({ count: count() })
        .from(documentRequest)
        .where(
          and(
            eq(documentRequest.firmId, firmId),
            eq(documentRequest.workId, id),
            eq(documentRequest.required, true),
            eq(documentRequest.status, "open"),
          ),
        );
      if (open.count)
        throw new AccessError(
          409,
          "REQUIRED_DOCUMENTS_OPEN",
          "Review and close required document requests before completing work.",
        );
    }
    const [saved] = await tx
      .update(workItem)
      .set({
        status,
        completedAt: status === "completed" ? new Date() : null,
        version: record.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(workItem.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      record.clientId,
      "work",
      id,
      `work.${status}`,
    );
    return saved;
  });
}
export async function saveWorkNotes(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireWork(headers, firmId, id),
    version = inputVersion(input),
    internalNotes = operationText(
      objectInput(input).internalNotes,
      "Internal notes",
      4000,
      false,
      true,
    );
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
      ),
      record = await lockWork(tx, current, id, context.record.clientId);
    assertVersion(record, version);
    if (["completed", "cancelled"].includes(record.status))
      throw new AccessError(
        409,
        "WORK_READ_ONLY",
        "Reopen work before changing internal notes.",
      );
    if (record.internalNotes === internalNotes) return record;
    const [saved] = await tx
      .update(workItem)
      .set({
        internalNotes,
        version: record.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(workItem.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      record.clientId,
      "work",
      id,
      "work.notes_updated",
    );
    return saved;
  });
}
