import { reminderDeliverable } from "../automation/reminders";
import { portalMailDeliverable } from "../portal/mail";
import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { symmetricDecrypt } from "better-auth/crypto";
import nodemailer from "nodemailer";
import { getDatabase } from "../db";
import { mailJob } from "../db/queue-schema";
import { accessInvitation } from "../db/access-schema";
import { member } from "../db/schema";
import { client } from "../db/client-schema";
import { getServerConfig } from "../config";
import type { MailPayload } from "./mail";
export async function deliverMailBatch(limit = 20, firmId?: string) {
  const db = getDatabase(),
    config = getServerConfig();
  let sent = 0,
    failed = 0,
    cancelled = 0;
  for (let index = 0; index < limit; index++) {
    const job = await db.transaction(async (tx) => {
      const [due] = await tx
        .select()
        .from(mailJob)
        .where(
          and(
            firmId ? eq(mailJob.firmId, firmId) : undefined,
            sql`(${mailJob.state}='pending' and ${mailJob.availableAt}<=now()) or (${mailJob.state}='processing' and ${mailJob.leaseUntil}<now())`,
          ),
        )
        .orderBy(mailJob.availableAt, mailJob.id)
        .limit(1)
        .for("update", { skipLocked: true });
      if (!due) return null;
      const [claimed] = await tx
        .update(mailJob)
        .set({
          state: "processing",
          attempts: due.attempts + 1,
          leaseUntil: new Date(Date.now() + 120000),
          leaseToken: randomUUID(),
        })
        .where(eq(mailJob.id, due.id))
        .returning();
      return claimed;
    });
    if (!job) break;
    const claim = and(
      eq(mailJob.id, job.id),
      eq(mailJob.state, "processing"),
      eq(mailJob.leaseToken, job.leaseToken!),
    );
    try {
      if (job.kind === "invitation") {
        const [invite] = await db
          .select()
          .from(accessInvitation)
          .where(
            and(
              eq(accessInvitation.id, job.entityId!),
              eq(accessInvitation.firmId, job.firmId),
            ),
          );
        const [authority] = invite
          ? await db
              .select({ role: member.role })
              .from(member)
              .where(
                and(
                  eq(member.organizationId, invite.firmId),
                  eq(member.userId, invite.inviterId),
                ),
              )
          : [];
        const [activeClient] = invite?.clientId
          ? await db
              .select({ id: client.id })
              .from(client)
              .where(
                and(
                  eq(client.id, invite.clientId),
                  sql`${client.archivedAt} is null`,
                ),
              )
          : [{ id: "staff" }];
        if (
          !invite ||
          invite.state !== "pending" ||
          invite.version !== job.entityVersion ||
          invite.expiresAt < new Date() ||
          !authority ||
          !["owner", "admin"].includes(authority.role) ||
          (invite.role === "admin" && authority.role !== "owner") ||
          !activeClient
        ) {
          await db
            .update(mailJob)
            .set({
              state: "cancelled",
              payload: "",
              leaseToken: null,
              leaseUntil: null,
            })
            .where(claim);
          cancelled++;
          continue;
        }
      }
      const payload: MailPayload = JSON.parse(
        await symmetricDecrypt({ key: config.secret, data: job.payload }),
      );
      if (
        ["portal_update", "portal_due"].includes(job.kind) &&
        !(await portalMailDeliverable(
          job.firmId,
          job.entityId!,
          job.entityVersion!,
          payload,
        ))
      ) {
        await db
          .update(mailJob)
          .set({
            state: "cancelled",
            payload: "",
            leaseUntil: null,
            leaseToken: null,
          })
          .where(claim);
        cancelled++;
        continue;
      }
      if (
        job.kind.endsWith("_reminder") &&
        !(await reminderDeliverable(
          job.firmId,
          job.kind.replace("_reminder", ""),
          job.entityId!,
          payload,
        ))
      ) {
        await db
          .update(mailJob)
          .set({
            state: "cancelled",
            payload: "",
            leaseUntil: null,
            leaseToken: null,
          })
          .where(claim);
        cancelled++;
        continue;
      }
      const transport = nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.secure,
        requireTLS: config.production && !config.smtp.secure,
        auth: config.smtp.user
          ? { user: config.smtp.user, pass: config.smtp.password }
          : undefined,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
      });
      try {
        await transport.sendMail({
          from: config.smtp.from,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          messageId: `<${job.id}@qudio.local>`,
        });
      } finally {
        transport.close();
      }
      await db
        .update(mailJob)
        .set({
          state: "sent",
          sentAt: new Date(),
          payload: "",
          lastError: null,
          leaseUntil: null,
          leaseToken: null,
        })
        .where(claim);
      sent++;
    } catch {
      await db
        .update(mailJob)
        .set({
          state: job.attempts >= 5 ? "failed" : "pending",
          availableAt: new Date(
            Date.now() + Math.min(3600000, 30000 * 2 ** job.attempts),
          ),
          lastError: "Email delivery failed. Check email service and retry.",
          leaseUntil: null,
          leaseToken: null,
        })
        .where(claim);
      failed++;
    }
  }
  return { sent, failed, cancelled };
}
