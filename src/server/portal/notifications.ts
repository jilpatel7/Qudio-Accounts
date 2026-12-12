import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  portalNotice,
  portalPreference,
  portalPublication,
} from "../db/portal-schema";
import { consumeOperationRateLimit } from "../operations/transactions";
import {
  requireClientPortalAccess,
  lockPortalClient,
  unavailable,
  type PortalContext,
} from "./access";
import { pageWindow } from "../operations/reads";
import { visiblePublication } from "./visibility";

export async function portalNotifications(
  context: PortalContext,
  page?: string,
) {
  const scope = and(
    eq(portalNotice.grantId, context.grantId),
    eq(portalPublication.firmId, context.firmId),
    eq(portalPublication.clientId, context.clientId),
    eq(portalNotice.publicationVersion, portalPublication.version),
    visiblePublication(),
  );
  const db = getDatabase();
  const [total] = await db
    .select({ count: count() })
    .from(portalNotice)
    .innerJoin(
      portalPublication,
      eq(portalPublication.id, portalNotice.publicationId),
    )
    .where(scope);
  const paging = pageWindow(total.count, page);
  const records = await db
    .select({
      id: portalNotice.id,
      title: portalPublication.title,
      publicationId: portalPublication.id,
      readAt: portalNotice.readAt,
      createdAt: portalNotice.createdAt,
    })
    .from(portalNotice)
    .innerJoin(
      portalPublication,
      eq(portalPublication.id, portalNotice.publicationId),
    )
    .where(scope)
    .orderBy(desc(portalNotice.createdAt), portalNotice.id)
    .limit(20)
    .offset(paging.offset);
  return { records, total: total.count, ...paging };
}
export async function portalPreferences(context: PortalContext) {
  const [row] = await getDatabase()
    .select({ emailUpdates: portalPreference.emailUpdates })
    .from(portalPreference)
    .where(eq(portalPreference.grantId, context.grantId));
  return row?.emailUpdates ?? false;
}
export async function updatePortalPreference(
  headers: Headers,
  firmId: string,
  clientId: string,
  enabled: boolean,
) {
  const context = await requireClientPortalAccess(headers, firmId, clientId);
  await getDatabase().transaction(async (tx) => {
    await lockPortalClient(tx, context);
    await consumeOperationRateLimit(tx, context.account.user.id, "portal", 60);
    await tx
      .insert(portalPreference)
      .values({ grantId: context.grantId, emailUpdates: enabled })
      .onConflictDoUpdate({
        target: portalPreference.grantId,
        set: { emailUpdates: enabled },
      });
  });
  return { saved: true };
}
export async function readPortalNotice(
  headers: Headers,
  firmId: string,
  clientId: string,
  id: string,
) {
  const context = await requireClientPortalAccess(headers, firmId, clientId);
  await getDatabase().transaction(async (tx) => {
    await lockPortalClient(tx, context);
    const [row] = await tx
      .select({ id: portalNotice.id })
      .from(portalNotice)
      .innerJoin(
        portalPublication,
        eq(portalPublication.id, portalNotice.publicationId),
      )
      .where(
        and(
          eq(portalNotice.id, id),
          eq(portalNotice.grantId, context.grantId),
          eq(portalPublication.firmId, firmId),
          eq(portalPublication.clientId, clientId),
          visiblePublication(),
        ),
      );
    if (!row) throw unavailable();
    await tx
      .update(portalNotice)
      .set({ readAt: new Date() })
      .where(eq(portalNotice.id, id));
  });
  return { read: true };
}
