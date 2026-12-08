import "server-only";
import { randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { getDatabase } from "../db";
import { notification } from "../db/queue-schema";
import { enqueueMail, type MailPayload } from "../queue/mail";
import { getServerConfig } from "../config";
export type ReminderCandidate = {
  firmId: string;
  userId: string;
  email: string;
  kind: string;
  entityId: string;
  title: string;
  date: string;
  today: string;
  inApp: boolean;
  emailEnabled: boolean;
  href: string;
  clientName: string;
};
function candidates(firmId?: string): SQL {
  const workAccess = sql`(m.role in ('owner','admin') or (m.role='member' and (w.assignee_id=m.user_id or w.reviewer_id=m.user_id) and exists(select 1 from client_assignment ca where ca.firm_id=w.firm_id and ca.client_id=w.client_id and ca.user_id=m.user_id)))`;
  const clientAccess = sql`(m.role in ('owner','admin') or (m.role='member' and exists(select 1 from client_assignment ca where ca.firm_id=c.firm_id and ca.client_id=c.id and ca.user_id=m.user_id) and (w.id is null or w.assignee_id=m.user_id or w.reviewer_id=m.user_id)))`;
  const filter = sql`c.archived_at is null and u.email_verified=true and (${firmId ?? null}::text is null or f.id=${firmId ?? null})`;
  return sql`select w.firm_id "firmId",m.user_id "userId",u.email, 'work' kind,w.id "entityId",w.title,coalesce(w.target_date,w.statutory_date)::text date,(now() at time zone f.time_zone)::date::text today,coalesce(p.in_app_reminders,true) "inApp",coalesce(p.email_reminders,false) "emailEnabled",'/firm/'||f.id||'/work/'||w.id href,c.name "clientName" from work_item w join client c on c.id=w.client_id join firm f on f.id=w.firm_id left join firm_preferences p on p.firm_id=f.id join member m on m.organization_id=f.id join "user" u on u.id=m.user_id where ${filter} and ${workAccess} and w.status not in ('completed','cancelled') and coalesce(w.target_date,w.statutory_date)<=(now() at time zone f.time_zone)::date+coalesce(p.reminder_days,3)
 union all select r.firm_id,m.user_id,u.email,'request',r.id,r.title,r.due_date::text,(now() at time zone f.time_zone)::date::text,coalesce(p.in_app_reminders,true),coalesce(p.email_reminders,false),'/firm/'||f.id||'/documents/requests/'||r.id,c.name from document_request r join work_item w on w.id=r.work_id join client c on c.id=r.client_id join firm f on f.id=r.firm_id left join firm_preferences p on p.firm_id=f.id join member m on m.organization_id=f.id join "user" u on u.id=m.user_id where ${filter} and ${workAccess} and r.status='open' and w.status not in ('completed','cancelled') and r.due_date<=(now() at time zone f.time_zone)::date+coalesce(p.reminder_days,3)
 union all select d.firm_id,m.user_id,u.email,'deadline',d.id,d.title,d.due_date::text,(now() at time zone f.time_zone)::date::text,coalesce(p.in_app_reminders,true),coalesce(p.email_reminders,false),'/firm/'||f.id||'/compliance/'||d.id,c.name from compliance_deadline d join client c on c.id=d.client_id left join work_item w on w.id=d.work_id join firm f on f.id=d.firm_id left join firm_preferences p on p.firm_id=f.id join member m on m.organization_id=f.id join "user" u on u.id=m.user_id where ${filter} and ${clientAccess} and d.status='pending' and d.due_date<=(now() at time zone f.time_zone)::date+coalesce(p.reminder_days,3)
 union all select i.firm_id,m.user_id,u.email,'invoice',i.id,coalesce(i.number,'Invoice'),i.due_date::text,(now() at time zone f.time_zone)::date::text,coalesce(p.in_app_reminders,true),coalesce(p.email_reminders,false),'/firm/'||f.id||'/billing/'||i.id,c.name from invoice i join client c on c.id=i.client_id join firm f on f.id=i.firm_id left join firm_preferences p on p.firm_id=f.id join member m on m.organization_id=f.id join "user" u on u.id=m.user_id where ${filter} and m.role in ('owner','admin') and i.state='issued' and i.total>coalesce((select sum(ip.amount) from invoice_payment ip where ip.firm_id=i.firm_id and ip.invoice_id=i.id and ip.reversed_at is null),0) and i.due_date<=(now() at time zone f.time_zone)::date+coalesce(p.reminder_days,3)`;
}
export async function queueReminders(firmId?: string) {
  const db = getDatabase(),
    source = candidates(firmId);
  const result = await db.execute<ReminderCandidate>(
    sql`select * from (${source}) r where (r."inApp" and not exists(select 1 from notification n where n.dedupe_key='reminder:'||r.kind||':'||r."entityId"||':'||r."userId"||':'||r.today||':'||r.date)) or (r."emailEnabled" and not exists(select 1 from mail_job j where j.dedupe_key='reminder:'||r.kind||':'||r."entityId"||':'||r."userId"||':'||r.today||':'||r.date)) order by r.date,r."firmId",r."entityId",r."userId" limit 100`,
  );
  let queued = 0;
  for (const r of result.rows) {
    await db.transaction(async (tx) => {
      const key = `reminder:${r.kind}:${r.entityId}:${r.userId}:${r.today}:${r.date}`,
        title = `${r.kind === "invoice" ? "Collection" : r.kind === "request" ? "Document request" : r.kind === "deadline" ? "Filing" : "Work"} reminder`,
        message = `${r.title} / ${r.clientName}. Due ${r.date}.`;
      if (r.inApp)
        await tx
          .insert(notification)
          .values({
            id: randomUUID(),
            firmId: r.firmId,
            userId: r.userId,
            entityKind: r.kind,
            entityId: r.entityId,
            dedupeKey: key,
            title,
            message,
            href: r.href,
          })
          .onConflictDoNothing({ target: notification.dedupeKey });
      if (r.emailEnabled)
        await enqueueMail(tx, {
          firmId: r.firmId,
          dedupeKey: key,
          kind: `${r.kind}_reminder`,
          entityId: r.entityId,
          payload: {
            to: r.email,
            subject: `${title} | Qudio Accounts`,
            text: `${message}\n\nOpen Qudio:\n${getServerConfig().authOrigin}${r.href}`,
            recipientId: r.userId,
            triggerDate: r.date,
          },
        });
    });
    queued++;
  }
  return { remindersQueued: queued };
}
export async function reminderDeliverable(
  firmId: string,
  kind: string,
  entityId: string,
  payload: MailPayload,
) {
  if (!payload.recipientId || !payload.triggerDate) return false;
  const result = await getDatabase().execute<ReminderCandidate>(
    sql`select * from (${candidates(firmId)}) r where r."firmId"=${firmId} and r.kind=${kind} and r."entityId"=${entityId} and r."userId"=${payload.recipientId} and r.email=${payload.to} and r.date=${payload.triggerDate} and r."emailEnabled" limit 1`,
  );
  return !!result.rows.length;
}
