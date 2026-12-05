import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { client, clientEvent } from "../db/client-schema";
import { member, rateLimit } from "../db/schema";
import { AccessError } from "../access";
import { requireFirm } from "../firms";
import { managesClients, clientColumns, type FirmContext } from "./access";
import {
  clientProfile,
  inputVersion,
  objectInput,
  requestKey,
} from "@/lib/client-validation";
export type ClientTransaction = Parameters<
  Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
>[0];
export async function clientManager(headers: Headers, firmId: string) {
  const context = await requireFirm(headers, firmId);
  if (!managesClients(context.workspace.role))
    throw new AccessError(
      403,
      "CLIENT_MANAGER_REQUIRED",
      "Only owners and admins can manage clients.",
    );
  return context;
}
export async function lockManager(tx: ClientTransaction, context: FirmContext) {
  const [permission] = await tx
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.organizationId, context.workspace.id),
        eq(member.userId, context.account.user.id),
      ),
    )
    .for("share");
  if (!permission || !managesClients(permission.role))
    throw new AccessError(
      403,
      "CLIENT_MANAGER_REQUIRED",
      "Your permission to manage clients is unavailable.",
    );
  const now = Date.now();
  const [limit] = await tx
    .insert(rateLimit)
    .values({
      id: randomUUID(),
      key: `qudio:client-write:${context.account.user.id}`,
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
  if (limit.count > 100)
    throw new AccessError(
      429,
      "TOO_MANY_CLIENT_CHANGES",
      "Please wait a minute before making more client changes.",
    );
}
export async function lockClient(
  tx: ClientTransaction,
  context: FirmContext,
  clientId: string,
  allowArchived = false,
) {
  await lockManager(tx, context);
  const [record] = await tx
    .select(clientColumns)
    .from(client)
    .where(
      and(eq(client.firmId, context.workspace.id), eq(client.id, clientId)),
    )
    .for("update");
  if (!record)
    throw new AccessError(
      404,
      "CLIENT_NOT_FOUND",
      "This client is unavailable.",
    );
  if (record.archivedAt && !allowArchived)
    throw new AccessError(
      409,
      "CLIENT_ARCHIVED",
      "Restore this client before making changes.",
    );
  return record;
}
export function clientLog(
  tx: ClientTransaction,
  context: FirmContext,
  clientId: string,
  action: string,
) {
  return tx.insert(clientEvent).values({
    id: randomUUID(),
    firmId: context.workspace.id,
    clientId,
    actorId: context.account.user.id,
    action,
    createdAt: new Date(),
  });
}
export async function createClient(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const context = await clientManager(headers, firmId);
  const profile = clientProfile(input),
    requestId = requestKey(input);
  return getDatabase().transaction(async (tx) => {
    await lockManager(tx, context);
    const [created] = await tx
      .insert(client)
      .values({
        id: randomUUID(),
        firmId,
        requestId,
        ...profile,
        createdBy: context.account.user.id,
      })
      .onConflictDoNothing({ target: [client.firmId, client.requestId] })
      .returning(clientColumns);
    if (created) {
      await clientLog(tx, context, created.id, "client.created");
      return created;
    }
    const [existing] = await tx
      .select(clientColumns)
      .from(client)
      .where(and(eq(client.firmId, firmId), eq(client.requestId, requestId)))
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
        "This request was already used. Refresh before creating another client.",
      );
    return existing;
  });
}
export async function updateClient(
  headers: Headers,
  firmId: string,
  clientId: string,
  input: unknown,
) {
  const context = await clientManager(headers, firmId);
  const profile = clientProfile(input),
    version = inputVersion(input);
  return getDatabase().transaction(async (tx) => {
    const record = await lockClient(tx, context, clientId);
    if (record.version !== version)
      throw new AccessError(
        409,
        "STALE_CLIENT",
        "This client changed in another tab. Reload before saving.",
      );
    if (
      Object.entries(profile).every(
        ([key, value]) => record[key as keyof typeof record] === value,
      )
    )
      return record;
    const [saved] = await tx
      .update(client)
      .set({ ...profile, version: record.version + 1, updatedAt: new Date() })
      .where(eq(client.id, clientId))
      .returning(clientColumns);
    await clientLog(tx, context, clientId, "client.updated");
    return saved;
  });
}
export async function archiveClient(
  headers: Headers,
  firmId: string,
  clientId: string,
  input: unknown,
) {
  const context = await clientManager(headers, firmId);
  const data = objectInput(input),
    version = inputVersion(input);
  if (typeof data.archived !== "boolean")
    throw new AccessError(400, "INVALID_STATUS", "Choose archive or restore.");
  return getDatabase().transaction(async (tx) => {
    const record = await lockClient(tx, context, clientId, true);
    if (record.version !== version)
      throw new AccessError(
        409,
        "STALE_CLIENT",
        "This client changed. Reload before continuing.",
      );
    if (!!record.archivedAt === data.archived) return record;
    const [saved] = await tx
      .update(client)
      .set({
        archivedAt: data.archived ? new Date() : null,
        version: record.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(client.id, clientId))
      .returning(clientColumns);
    await clientLog(
      tx,
      context,
      clientId,
      data.archived ? "client.archived" : "client.restored",
    );
    return saved;
  });
}
