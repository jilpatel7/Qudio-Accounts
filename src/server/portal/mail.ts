import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  portalNotice,
  portalPreference,
  portalPublication,
} from "../db/portal-schema";
import { clientGrant } from "../db/access-schema";
import { client } from "../db/client-schema";
import { user } from "../db/schema";
import { enqueueMail, type MailPayload } from "../queue/mail";
import type { OperationTransaction } from "../operations/transactions";
import { getServerConfig } from "../config";
import { grantScope, liveGrantScope } from "./scope";
import { portalBase } from "@/lib/portal";
import { visiblePublication } from "./visibility";

export async function notifyPublication(
  tx: OperationTransaction,
  publication: typeof portalPublication.$inferSelect,
) {
  const recipients = await tx
    .select({
      id: clientGrant.id,
      userId: clientGrant.userId,
      email: clientGrant.email,
      emailUpdates: portalPreference.emailUpdates,
    })
    .from(clientGrant)
    .innerJoin(user, eq(user.id, clientGrant.userId))
    .innerJoin(client, eq(client.id, clientGrant.clientId))
    .leftJoin(portalPreference, eq(portalPreference.grantId, clientGrant.id))
    .where(
      and(
        eq(clientGrant.firmId, publication.firmId),
        eq(clientGrant.clientId, publication.clientId),
        liveGrantScope(),
        eq(user.emailVerified, true),
        eq(user.email, clientGrant.email),
      ),
    )
    .limit(100);
  for (const recipient of recipients) {
    await tx
      .insert(portalNotice)
      .values({
        id: randomUUID(),
        grantId: recipient.id,
        publicationId: publication.id,
        publicationVersion: publication.version,
      })
      .onConflictDoNothing();
    if (recipient.emailUpdates)
      await enqueueMail(tx, {
        firmId: publication.firmId,
        kind: "portal_update",
        entityId: publication.id,
        entityVersion: publication.version,
        dedupeKey: `portal:${publication.id}:${publication.version}:${recipient.id}`,
        payload: {
          to: recipient.email,
          recipientId: recipient.userId,
          subject: "An update in your Qudio client space",
          text: `Your firm has shared an update. Sign in to view it:\n${getServerConfig().authOrigin}${portalBase(publication.firmId, publication.clientId)}`,
        },
      });
  }
}
export async function portalMailDeliverable(
  firmId: string,
  id: string,
  revision: number,
  payload: MailPayload,
) {
  if (!payload.recipientId) return false;
  const [row] = await getDatabase()
    .select({ id: portalPublication.id })
    .from(portalPublication)
    .innerJoin(
      clientGrant,
      and(
        eq(clientGrant.firmId, portalPublication.firmId),
        eq(clientGrant.clientId, portalPublication.clientId),
      ),
    )
    .innerJoin(client, eq(client.id, clientGrant.clientId))
    .innerJoin(user, eq(user.id, clientGrant.userId))
    .innerJoin(portalPreference, eq(portalPreference.grantId, clientGrant.id))
    .where(
      and(
        eq(portalPublication.id, id),
        eq(portalPublication.firmId, firmId),
        eq(portalPublication.version, revision),
        visiblePublication(),
        grantScope(payload.recipientId, payload.to),
        eq(user.email, payload.to),
        eq(user.emailVerified, true),
        eq(portalPreference.emailUpdates, true),
        payload.triggerDate ? dueAction() : undefined,
      ),
    )
    .limit(1);
  return !!row;
}
function dueAction() {
  return sql`((portal_publication.request_id is not null and exists(select 1 from document_request r join work_item w on w.id=r.work_id where r.id=portal_publication.request_id and r.status='open' and w.status not in ('completed','cancelled'))) or (portal_publication.invoice_id is not null and exists(select 1 from invoice i where i.id=portal_publication.invoice_id and i.state='issued' and i.total>coalesce((select sum(ip.amount) from invoice_payment ip where ip.invoice_id=i.id and ip.reversed_at is null),0))))`;
}
export async function queuePortalReminders(firmId?: string) {
  const db = getDatabase();
  // Deterministic ordering plus NOT EXISTS lets later cycles drain a bounded backlog.
  const candidates = await db.execute<{
    id: string;
    version: number;
    grantId: string;
    firmId: string;
    clientId: string;
    userId: string;
    email: string;
    today: string;
  }>(sql`
    select portal_publication.id,portal_publication.version,g.id "grantId",g.firm_id "firmId",g.client_id "clientId",g.user_id "userId",g.email,(now() at time zone f.time_zone)::date::text today
    from portal_publication join client_access_grant g on g.firm_id=portal_publication.firm_id and g.client_id=portal_publication.client_id
    join client c on c.id=g.client_id join firm f on f.id=g.firm_id join "user" u on u.id=g.user_id
    join portal_preference pref on pref.grant_id=g.id
    left join firm_preferences fp on fp.firm_id=g.firm_id
    where (${firmId ?? null}::text is null or g.firm_id=${firmId ?? null}) and g.revoked_at is null and c.archived_at is null and u.email_verified=true and u.email=g.email and pref.email_updates=true
    and exists(select 1 from client_contact cc where cc.firm_id=g.firm_id and cc.client_id=g.client_id and cc.email=g.email)
    and ${visiblePublication()} and ${dueAction()}
    and coalesce(portal_publication.public_date,(select i.due_date from invoice i where i.id=portal_publication.invoice_id)) <= (now() at time zone f.time_zone)::date + coalesce(fp.reminder_days,3)
    and not exists(select 1 from mail_job mj where mj.dedupe_key='portal-due:'||portal_publication.id||':'||portal_publication.version||':'||g.id||':'||(now() at time zone f.time_zone)::date::text)
    order by portal_publication.id,g.id limit 100`);
  for (const row of candidates.rows)
    await db.transaction((tx) =>
      enqueueMail(tx, {
        firmId: row.firmId,
        kind: "portal_due",
        entityId: row.id,
        entityVersion: row.version,
        dedupeKey: `portal-due:${row.id}:${row.version}:${row.grantId}:${row.today}`,
        payload: {
          to: row.email,
          recipientId: row.userId,
          triggerDate: row.today,
          subject: "A reminder from your Qudio client space",
          text: `A shared request or invoice needs your attention. Sign in to view it:\n${getServerConfig().authOrigin}${portalBase(row.firmId, row.clientId)}`,
        },
      }),
    );
  return { portalReminders: candidates.rows.length };
}
