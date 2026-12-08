import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { client } from "../db/client-schema";
import { member, rateLimit, session } from "../db/schema";
import { operationEvent, workItem } from "../db/operations-schema";
import { clientScope, type FirmContext } from "../clients/access";
import { AccessError } from "../access";
import { isManager } from "./access";
export type OperationTransaction = Parameters<
  Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
>[0];
export async function lockOperationClient(
  tx: OperationTransaction,
  context: FirmContext,
  clientId: string,
  managerOnly = false,
) {
  const [membership] = await tx
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.organizationId, context.workspace.id),
        eq(member.userId, context.account.user.id),
      ),
    )
    .for("share");
  if (!membership || !["owner", "admin", "member"].includes(membership.role))
    throw new AccessError(
      403,
      "MEMBERSHIP_REQUIRED",
      "Your firm membership is unavailable.",
    );
  const current = {
    ...context,
    workspace: { ...context.workspace, role: membership.role },
  };
  if (managerOnly && !isManager(current))
    throw new AccessError(
      403,
      "MANAGER_REQUIRED",
      "Only owners and admins can perform this action.",
    );
  const [activeSession] = await tx
    .select({ id: session.id })
    .from(session)
    .where(
      and(
        eq(session.id, context.account.session.id),
        eq(session.userId, context.account.user.id),
        gt(session.expiresAt, new Date()),
      ),
    )
    .for("share");
  if (!activeSession)
    throw new AccessError(
      401,
      "SIGN_IN_REQUIRED",
      "Sign in again to continue.",
      "/login",
    );
  await consumeOperationRateLimit(tx, context.account.user.id);
  const [profile] = await tx
    .select({ id: client.id, archivedAt: client.archivedAt })
    .from(client)
    .where(and(eq(client.id, clientId), clientScope(current)))
    .for("update");
  if (!profile)
    throw new AccessError(
      404,
      "CLIENT_NOT_FOUND",
      "This client is unavailable.",
    );
  if (profile.archivedAt)
    throw new AccessError(
      409,
      "CLIENT_ARCHIVED",
      "Restore the client before making changes.",
    );
  return current;
}
export async function lockWork(
  tx: OperationTransaction,
  context: FirmContext,
  id: string,
  clientId: string,
) {
  const [record] = await tx
    .select()
    .from(workItem)
    .where(
      and(
        eq(workItem.firmId, context.workspace.id),
        eq(workItem.clientId, clientId),
        eq(workItem.id, id),
      ),
    )
    .for("update");
  if (
    !record ||
    (!isManager(context) &&
      record.assigneeId !== context.account.user.id &&
      record.reviewerId !== context.account.user.id)
  )
    throw new AccessError(
      404,
      "WORK_NOT_FOUND",
      "This work item is unavailable.",
    );
  return record;
}
export { validateWorkPeople } from "./assignments";
export function operationLog(
  tx: OperationTransaction,
  context: FirmContext,
  clientId: string,
  entityType: string,
  entityId: string,
  action: string,
) {
  return tx.insert(operationEvent).values({
    id: randomUUID(),
    firmId: context.workspace.id,
    clientId,
    entityType,
    entityId,
    action,
    actorId: context.account.user.id,
  });
}
export function assertVersion(record: { version: number }, expected: number) {
  if (record.version !== expected)
    throw new AccessError(
      409,
      "STALE_RECORD",
      "This record changed in another tab. Reload before saving.",
    );
}

export async function consumeOperationRateLimit(
  tx: OperationTransaction,
  userId: string,
  bucket = "operations",
  maximum = 100,
) {
  const now = Date.now();
  const [limit] = await tx
    .insert(rateLimit)
    .values({
      id: randomUUID(),
      key: `qudio:${bucket}:${userId}`,
      count: 1,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} <= ${now - 60_000} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} <= ${now - 60_000} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  if (limit.count > maximum)
    throw new AccessError(
      429,
      "TOO_MANY_CHANGES",
      "Please wait a minute before making more changes.",
    );
}
