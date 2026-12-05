import "server-only";
import { cache } from "react";
import { and, count, desc, eq, gt, ilike, inArray, or, sql } from "drizzle-orm";
import { getDatabase } from "./db";
import { member, invitation, user } from "./db/schema";
import { auditEvent } from "./db/firm-schema";
import { client } from "./db/client-schema";
import { clientScope } from "./clients/access";
import { firmPageContext } from "./page-access";

export const firmDashboard = cache(async (firmId: string) => {
  const context = await firmPageContext(firmId);
  const db = getDatabase();
  const [members, invitations, activity, clients] = await Promise.all([
    db
      .select({ total: count() })
      .from(member)
      .where(eq(member.organizationId, firmId)),
    db
      .select({ total: count() })
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, firmId),
          eq(invitation.status, "pending"),
          gt(invitation.expiresAt, new Date()),
        ),
      ),
    db
      .select({
        id: auditEvent.id,
        action: auditEvent.action,
        actorId: auditEvent.actorId,
        createdAt: auditEvent.createdAt,
      })
      .from(auditEvent)
      .where(
        and(
          eq(auditEvent.firmId, firmId),
          inArray(auditEvent.action, ["firm.created", "firm.updated"]),
        ),
      )
      .orderBy(desc(auditEvent.createdAt))
      .limit(5),
    db
      .select({
        active: sql<number>`count(*) filter (where ${client.archivedAt} is null)::int`,
        archived: sql<number>`count(*) filter (where ${client.archivedAt} is not null)::int`,
      })
      .from(client)
      .where(clientScope(context)),
  ]);
  return {
    ...context,
    memberCount: members[0].total,
    invitationCount: invitations[0].total,
    clientSummary: clients[0],
    activity,
  };
});

export async function firmTeam(
  firmId: string,
  search: {
    q?: string | string[];
    role?: string | string[];
    page?: string | string[];
  },
) {
  const context = await firmPageContext(firmId);
  const canManage = ["owner", "admin"].includes(context.workspace.role);
  const query = (typeof search.q === "string" ? search.q : "")
    .trim()
    .slice(0, 80);
  const role =
    typeof search.role === "string" &&
    ["owner", "admin", "member"].includes(search.role)
      ? search.role
      : "";
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const conditions = and(
    eq(member.organizationId, firmId),
    canManage ? undefined : eq(member.userId, context.account.user.id),
    role ? eq(member.role, role) : undefined,
    query
      ? or(ilike(user.name, pattern), ilike(user.email, pattern))
      : undefined,
  );
  const db = getDatabase();
  const [total] = await db
    .select({ count: count() })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(conditions);
  const pages = Math.max(1, Math.ceil(total.count / 20));
  const parsed = typeof search.page === "string" ? Number(search.page) : 1;
  const page =
    Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, pages) : 1;
  const members = await db
    .select({
      id: member.id,
      name: user.name,
      email: user.email,
      userId: user.id,
      role: member.role,
      joined: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(conditions)
    .orderBy(member.createdAt, member.id)
    .limit(20)
    .offset((page - 1) * 20);
  return {
    ...context,
    canManage,
    query,
    role,
    page,
    pages,
    total: total.count,
    members,
  };
}
