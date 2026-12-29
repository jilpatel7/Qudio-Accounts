import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "./db";
import { organization, member, session, rateLimit } from "./db/schema";
import { firm, auditEvent } from "./db/firm-schema";
import { AccessError, requireWorkspaceSession } from "./access";

export async function listMyFirms(userId: string) {
  return getDatabase()
    .select({
      id: firm.id,
      name: organization.name,
      practiceType: firm.practiceType,
      role: member.role,
    })
    .from(member)
    .innerJoin(firm, eq(firm.id, member.organizationId))
    .innerJoin(organization, eq(organization.id, firm.id))
    .where(eq(member.userId, userId))
    .limit(100);
}

export async function createFirstFirm(headers: Headers, input: unknown) {
  const account = await requireWorkspaceSession(headers);
  if (
    !input ||
    typeof input !== "object" ||
    !("name" in input) ||
    typeof input.name !== "string" ||
    !("practiceType" in input) ||
    !["solo", "team"].includes(String(input.practiceType))
  )
    throw new AccessError(
      400,
      "INVALID_FIRM",
      "Enter a firm name and choose a practice type.",
    );
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 120 || /[\u0000-\u001f\u007f]/.test(name))
    throw new AccessError(
      400,
      "INVALID_FIRM_NAME",
      "Enter a firm name between 1 and 120 characters.",
    );
  const practiceType = input.practiceType === "solo" ? "solo" : "team";
  const db = getDatabase();
  const now = Date.now(),
    threshold = now - 60_000;
  const [limit] = await db
    .insert(rateLimit)
    .values({
      id: randomUUID(),
      key: `qudio:first-firm:${account.user.id}`,
      count: 1,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} <= ${threshold} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} <= ${threshold} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  if (limit.count > 5)
    throw new AccessError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Please wait a minute before trying again.",
    );
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${account.user.id}, 0))`,
    );
    const [existing] = await tx
      .select({ id: firm.id, name: organization.name })
      .from(firm)
      .innerJoin(organization, eq(organization.id, firm.id))
      .where(eq(firm.createdBy, account.user.id))
      .limit(1);
    if (existing) {
      const [membership] = await tx
        .select({ id: member.id })
        .from(member)
        .where(
          and(
            eq(member.organizationId, existing.id),
            eq(member.userId, account.user.id),
          ),
        )
        .limit(1);
      if (!membership)
        throw new AccessError(
          403,
          "ACCESS_REVOKED",
          "Your access to this workspace is unavailable.",
        );
      return existing;
    }
    const id = randomUUID(),
      createdAt = new Date();
    await tx
      .insert(organization)
      .values({ id, name, slug: `firm-${id}`, createdAt });
    await tx
      .insert(firm)
      .values({ id, practiceType, createdBy: account.user.id, createdAt });
    await tx.insert(member).values({
      id: randomUUID(),
      userId: account.user.id,
      organizationId: id,
      role: "owner",
      createdAt,
    });
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      firmId: id,
      actorId: account.user.id,
      action: "firm.created",
      createdAt,
    });
    await tx
      .update(session)
      .set({ activeOrganizationId: id })
      .where(
        and(
          eq(session.id, account.session.id),
          eq(session.userId, account.user.id),
        ),
      );
    return { id, name };
  });
}

export async function requireFirm(headers: Headers, firmId: string) {
  const account = await requireWorkspaceSession(headers);
  const [workspace] = await getDatabase()
    .select({
      id: firm.id,
      name: organization.name,
      practiceType: firm.practiceType,
      timeZone: firm.timeZone,
      role: member.role,
    })
    .from(member)
    .innerJoin(firm, eq(firm.id, member.organizationId))
    .innerJoin(organization, eq(organization.id, firm.id))
    .where(and(eq(member.userId, account.user.id), eq(firm.id, firmId)))
    .limit(1);
  if (!workspace || !["owner", "admin", "member"].includes(workspace.role))
    throw new AccessError(
      404,
      "FIRM_NOT_FOUND",
      "This workspace is unavailable.",
    );
  return { account, workspace };
}

export async function updateFirm(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const { account, workspace } = await requireFirm(headers, firmId);
  if (!["owner", "admin"].includes(workspace.role))
    throw new AccessError(
      403,
      "FIRM_ADMIN_REQUIRED",
      "Only firm owners and admins can change these details.",
    );
  if (
    !input ||
    typeof input !== "object" ||
    !("name" in input) ||
    typeof input.name !== "string" ||
    !("practiceType" in input) ||
    !["solo", "team"].includes(String(input.practiceType))
  )
    throw new AccessError(
      400,
      "INVALID_FIRM",
      "Enter a firm name and choose a practice type.",
    );
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 120 || /[\u0000-\u001f\u007f]/.test(name))
    throw new AccessError(
      400,
      "INVALID_FIRM_NAME",
      "Enter a firm name between 1 and 120 characters.",
    );
  const practiceType = input.practiceType === "solo" ? "solo" : "team";
  return getDatabase().transaction(async (tx) => {
    const [permission] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, firmId),
          eq(member.userId, account.user.id),
        ),
      )
      .for("update");
    if (!permission || !["owner", "admin"].includes(permission.role))
      throw new AccessError(
        403,
        "FIRM_ADMIN_REQUIRED",
        "Your permission to edit this firm is unavailable.",
      );
    const [current] = await tx
      .select({ name: organization.name, practiceType: firm.practiceType })
      .from(firm)
      .innerJoin(organization, eq(organization.id, firm.id))
      .where(eq(firm.id, firmId))
      .for("update");
    if (current.name === name && current.practiceType === practiceType)
      return { ...workspace, name, practiceType };
    await tx
      .update(organization)
      .set({ name })
      .where(eq(organization.id, firmId));
    await tx.update(firm).set({ practiceType }).where(eq(firm.id, firmId));
    await tx
      .insert(auditEvent)
      .values({
        id: randomUUID(),
        firmId,
        actorId: account.user.id,
        action: "firm.updated",
        createdAt: new Date(),
      });
    return { ...workspace, name, practiceType };
  });
}
