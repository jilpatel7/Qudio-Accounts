import "server-only";
import { and, asc, count, eq, ilike, inArray, or } from "drizzle-orm";
import { client, clientAssignment } from "../db/client-schema";
import { member, user } from "../db/schema";
import { getDatabase } from "../db";
import { AccessError } from "../access";
import { objectInput, inputVersion } from "@/lib/client-validation";
import { requireClient } from "./access";
import { clientLog, clientManager, lockClient } from "./writes";
export async function eligibleEmployees(
  headers: Headers,
  firmId: string,
  clientId: string,
  query = "",
  requestedPage = "1",
) {
  await clientManager(headers, firmId);
  await requireClient(headers, firmId, clientId);
  const q = query.trim().slice(0, 80),
    pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const conditions = and(
    eq(member.organizationId, firmId),
    eq(member.role, "member"),
    q ? or(ilike(user.name, pattern), ilike(user.email, pattern)) : undefined,
  );
  const db = getDatabase();
  const [total] = await db
    .select({ count: count() })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(conditions);
  const pages = Math.max(1, Math.ceil(total.count / 20)),
    parsed = Number(requestedPage);
  const page =
    Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, pages) : 1;
  const employees = await db
    .select({ userId: user.id, name: user.name, email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(conditions)
    .orderBy(asc(user.name), asc(user.id))
    .limit(20)
    .offset((page - 1) * 20);
  return { employees, page, pages, total: total.count };
}
export async function saveAssignments(
  headers: Headers,
  firmId: string,
  clientId: string,
  input: unknown,
) {
  const context = await clientManager(headers, firmId),
    data = objectInput(input),
    version = inputVersion(input);
  if (
    !Array.isArray(data.userIds) ||
    data.userIds.length > 50 ||
    !data.userIds.every(
      (value) =>
        typeof value === "string" && value.length > 0 && value.length < 100,
    )
  )
    throw new AccessError(
      400,
      "INVALID_ASSIGNMENTS",
      "Choose up to 50 employees from this firm.",
    );
  const userIds = [...new Set(data.userIds as string[])].sort();
  return getDatabase().transaction(async (tx) => {
    const record = await lockClient(tx, context, clientId);
    if (record.version !== version)
      throw new AccessError(
        409,
        "STALE_CLIENT",
        "Client access changed. Reload before saving.",
      );
    if (userIds.length) {
      const eligible = await tx
        .select({ id: member.userId })
        .from(member)
        .where(
          and(
            eq(member.organizationId, firmId),
            eq(member.role, "member"),
            inArray(member.userId, userIds),
          ),
        )
        .for("share");
      if (eligible.length !== userIds.length)
        throw new AccessError(
          400,
          "INVALID_ASSIGNMENTS",
          "Assignments must be current employees of this firm.",
        );
    }
    const existing = await tx
      .select({ userId: clientAssignment.userId })
      .from(clientAssignment)
      .where(
        and(
          eq(clientAssignment.firmId, firmId),
          eq(clientAssignment.clientId, clientId),
        ),
      )
      .orderBy(clientAssignment.userId);
    if (existing.map((item) => item.userId).join("|") === userIds.join("|"))
      return { version: record.version };
    await tx
      .delete(clientAssignment)
      .where(
        and(
          eq(clientAssignment.firmId, firmId),
          eq(clientAssignment.clientId, clientId),
        ),
      );
    if (userIds.length)
      await tx
        .insert(clientAssignment)
        .values(userIds.map((userId) => ({ firmId, clientId, userId })));
    await tx
      .update(client)
      .set({ version: record.version + 1, updatedAt: new Date() })
      .where(eq(client.id, clientId));
    await clientLog(tx, context, clientId, "assignments.updated");
    return { version: record.version + 1 };
  });
}
