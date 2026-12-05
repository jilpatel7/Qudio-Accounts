import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { getDatabase } from "../db";
import {
  client,
  clientContact,
  clientAssignment,
  clientEvent,
} from "../db/client-schema";
import { user } from "../db/schema";
import { requireFirm } from "../firms";
import {
  clientColumns,
  clientScope,
  managesClients,
  requireClient,
} from "./access";
export type ClientSearch = {
  q?: string | string[];
  status?: string | string[];
  kind?: string | string[];
  page?: string | string[];
};
const scalar = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";
export async function listClients(
  headers: Headers,
  firmId: string,
  search: ClientSearch,
) {
  const context = await requireFirm(headers, firmId);
  const query = scalar(search.q).trim().slice(0, 100);
  const status = ["active", "archived", "all"].includes(scalar(search.status))
    ? scalar(search.status)
    : "active";
  const kind = ["business", "individual"].includes(scalar(search.kind))
    ? scalar(search.kind)
    : "";
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const scope = clientScope(context);
  const conditions = and(
    scope,
    status === "active"
      ? isNull(client.archivedAt)
      : status === "archived"
        ? isNotNull(client.archivedAt)
        : undefined,
    kind ? eq(client.kind, kind as "business" | "individual") : undefined,
    query
      ? or(
          ilike(client.name, pattern),
          ilike(client.pan, pattern),
          ilike(client.gstin, pattern),
        )
      : undefined,
  );
  const db = getDatabase();
  const [[total], [summary]] = await Promise.all([
    db.select({ count: count() }).from(client).where(conditions),
    db
      .select({
        active: sql<number>`count(*) filter (where ${client.archivedAt} is null)::int`,
        archived: sql<number>`count(*) filter (where ${client.archivedAt} is not null)::int`,
      })
      .from(client)
      .where(scope),
  ]);
  const pages = Math.max(1, Math.ceil(total.count / 20));
  const parsed = Number(scalar(search.page));
  const page =
    Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, pages) : 1;
  const records = await db
    .select({
      ...clientColumns,
      contactName: clientContact.name,
      contactEmail: clientContact.email,
    })
    .from(client)
    .leftJoin(
      clientContact,
      and(
        eq(clientContact.clientId, client.id),
        eq(clientContact.firmId, client.firmId),
        eq(clientContact.isPrimary, true),
      ),
    )
    .where(conditions)
    .orderBy(asc(client.name), asc(client.id))
    .limit(20)
    .offset((page - 1) * 20);
  return {
    records,
    query,
    status,
    kind,
    page,
    pages,
    total: total.count,
    summary,
    timeZone: context.workspace.timeZone,
    canManage: managesClients(context.workspace.role),
  };
}
export async function clientDetails(
  headers: Headers,
  firmId: string,
  clientId: string,
) {
  const context = await requireClient(headers, firmId, clientId);
  const db = getDatabase();
  const [contacts, assigned] = await Promise.all([
    db
      .select()
      .from(clientContact)
      .where(
        and(
          eq(clientContact.firmId, firmId),
          eq(clientContact.clientId, clientId),
        ),
      )
      .orderBy(
        desc(clientContact.isPrimary),
        asc(clientContact.createdAt),
        asc(clientContact.id),
      )
      .limit(100),
    context.canManage
      ? db
          .select({ userId: clientAssignment.userId, name: user.name })
          .from(clientAssignment)
          .innerJoin(user, eq(user.id, clientAssignment.userId))
          .where(
            and(
              eq(clientAssignment.firmId, firmId),
              eq(clientAssignment.clientId, clientId),
            ),
          )
          .orderBy(user.name)
          .limit(100)
      : Promise.resolve([]),
  ]);
  return { ...context, contacts, assigned };
}
export async function clientActivity(
  headers: Headers,
  firmId: string,
  clientId: string,
  requestedPage?: string,
) {
  await requireClient(headers, firmId, clientId);
  const conditions = and(
    eq(clientEvent.firmId, firmId),
    eq(clientEvent.clientId, clientId),
  );
  const db = getDatabase();
  const [total] = await db
    .select({ count: count() })
    .from(clientEvent)
    .where(conditions);
  const pages = Math.max(1, Math.ceil(total.count / 20)),
    parsed = Number(requestedPage);
  const page =
    Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, pages) : 1;
  const events = await db
    .select({
      id: clientEvent.id,
      action: clientEvent.action,
      createdAt: clientEvent.createdAt,
    })
    .from(clientEvent)
    .where(conditions)
    .orderBy(desc(clientEvent.createdAt), desc(clientEvent.id))
    .limit(20)
    .offset((page - 1) * 20);
  return { events, page, pages, total: total.count };
}
