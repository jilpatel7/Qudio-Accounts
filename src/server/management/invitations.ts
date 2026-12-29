import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { member, user, organization, session } from "../db/schema";
import { firm } from "../db/firm-schema";
import { client, clientContact, clientEvent } from "../db/client-schema";
import { accessInvitation, clientGrant } from "../db/access-schema";
import { mailJob } from "../db/queue-schema";
import { AccessError, requireAccount, requireWorkspaceSession } from "../access";
import { getServerConfig } from "../config";
import { objectInput, inputVersion } from "@/lib/client-validation";
import { operationText, opaqueId } from "@/lib/operations";
import { pageWindow } from "../operations/reads";
import { assertVersion } from "../operations/transactions";
import { requireManager, lockFirmManager, managementLog } from "./access";
import { enqueueMail } from "../queue/mail";
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
function emailInput(value: unknown) {
  const email = operationText(value, "Email", 254, true)!.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new AccessError(400, "INVALID_EMAIL", "Enter a valid email.");
  return email;
}
function roleAllowed(actor: string, role: string) {
  if (
    !["member", "admin"].includes(role) ||
    (role === "admin" && actor !== "owner")
  )
    throw new AccessError(
      403,
      "ROLE_FORBIDDEN",
      "Only an owner can grant administrator access.",
    );
}
async function invitationMail(
  tx: Parameters<typeof enqueueMail>[0],
  record: typeof accessInvitation.$inferSelect,
  token: string,
  firmName: string,
) {
  const link = `${getServerConfig().authOrigin}/invitations/${token}`;
  await enqueueMail(tx, {
    firmId: record.firmId,
    kind: "invitation",
    entityId: record.id,
    entityVersion: record.version,
    dedupeKey: `invitation:${record.id}:${record.version}`,
    payload: {
      to: record.email,
      subject:
        record.kind === "staff"
          ? "Join your team on Qudio Accounts"
          : "Your Qudio Accounts client invitation",
      text: `${firmName} has invited you ${record.kind === "staff" ? "to its team" : "to access a client business"}.\n\nReview and accept your invitation:\n${link}\n\nUse the invited email address. This link expires in 48 hours. If you did not expect this invitation, ignore it.`,
    },
  });
}
export async function listInvitations(
  headers: Headers,
  firmId: string,
  kind: string,
  clientId?: string,
  page?: string,
) {
  await requireManager(headers, firmId);
  const db = getDatabase(),
    where = and(
      eq(accessInvitation.firmId, firmId),
      eq(accessInvitation.kind, kind),
      clientId ? eq(accessInvitation.clientId, clientId) : undefined,
    );
  const [total] = await db
      .select({ count: count() })
      .from(accessInvitation)
      .where(where),
    paging = pageWindow(total.count, page);
  const records = await db
    .select({
      id: accessInvitation.id,
      clientId: accessInvitation.clientId,
      email: accessInvitation.email,
      role: accessInvitation.role,
      state: accessInvitation.state,
      version: accessInvitation.version,
      expiresAt: accessInvitation.expiresAt,
      createdAt: accessInvitation.createdAt,
      delivery: sql<string>`coalesce((select state from mail_job where entity_id=${accessInvitation.id} and entity_version=${accessInvitation.version} and kind='invitation' limit 1),'pending')`,
    })
    .from(accessInvitation)
    .where(where)
    .orderBy(desc(accessInvitation.createdAt), accessInvitation.id)
    .limit(20)
    .offset(paging.offset);
  return {
    records: records.map((r) => ({
      ...r,
      state:
        r.state === "pending" && r.expiresAt < new Date() ? "expired" : r.state,
    })),
    total: total.count,
    ...paging,
  };
}
export async function createInvitation(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    data = objectInput(input),
    kind = data.kind;
  if (kind !== "staff" && kind !== "client")
    throw new AccessError(
      400,
      "INVALID_INVITATION",
      "Choose a staff or client invitation.",
    );
  const clientId =
      kind === "client" ? opaqueId(data.clientId, "Client", true) : null,
    email = emailInput(data.email),
    role = kind === "staff" ? String(data.role ?? "member") : "contact";
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context);
    if (kind === "staff") roleAllowed(current.workspace.role, role);
    if (email === current.account.user.email.toLowerCase())
      throw new AccessError(
        400,
        "SELF_INVITATION",
        "You already have firm access. Invite another person.",
      );
    if (clientId) {
      const [target] = await tx
        .select({ id: client.id, archivedAt: client.archivedAt })
        .from(client)
        .where(and(eq(client.id, clientId), eq(client.firmId, firmId)))
        .for("update");
      if (!target || target.archivedAt)
        throw new AccessError(
          409,
          "CLIENT_UNAVAILABLE",
          "Choose an active client.",
        );
      const [contact] = await tx
        .select({ id: clientContact.id })
        .from(clientContact)
        .where(
          and(
            eq(clientContact.firmId, firmId),
            eq(clientContact.clientId, clientId),
            eq(clientContact.email, email),
          ),
        );
      if (!contact)
        throw new AccessError(
          400,
          "CONTACT_REQUIRED",
          "Add this email to the client's contacts first.",
        );
    }
    if (kind === "staff") {
      const [existing] = await tx
        .select({ id: member.id })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(and(eq(member.organizationId, firmId), eq(user.email, email)));
      if (existing)
        throw new AccessError(
          409,
          "ALREADY_MEMBER",
          "This person is already on your team.",
        );
    }
    await tx
      .update(accessInvitation)
      .set({ state: "expired", updatedAt: new Date() })
      .where(
        and(
          eq(accessInvitation.firmId, firmId),
          eq(accessInvitation.email, email),
          eq(accessInvitation.kind, kind),
          clientId
            ? eq(accessInvitation.clientId, clientId)
            : isNull(accessInvitation.clientId),
          eq(accessInvitation.state, "pending"),
          sql`${accessInvitation.expiresAt} <= now()`,
        ),
      );
    const token = randomBytes(32).toString("base64url");
    const [record] = await tx
      .insert(accessInvitation)
      .values({
        id: randomUUID(),
        firmId,
        clientId,
        kind,
        email,
        role,
        tokenHash: digest(token),
        inviterId: current.account.user.id,
        expiresAt: new Date(Date.now() + 48 * 3600000),
      })
      .returning();
    await invitationMail(tx, record, token, current.workspace.name);
    await managementLog(tx, current, `${kind}.invited`);
    return { id: record.id, state: record.state, version: record.version };
  });
}
export async function changeInvitation(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    data = objectInput(input),
    version = inputVersion(input);
  if (data.action !== "resend" && data.action !== "revoke")
    throw new AccessError(400, "INVALID_ACTION", "Choose resend or revoke.");
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context),
      [record] = await tx
        .select()
        .from(accessInvitation)
        .where(
          and(eq(accessInvitation.id, id), eq(accessInvitation.firmId, firmId)),
        )
        .for("update");
    if (!record)
      throw new AccessError(
        404,
        "INVITATION_NOT_FOUND",
        "This invitation is unavailable.",
      );
    assertVersion(record, version);
    if (record.kind === "staff")
      roleAllowed(current.workspace.role, record.role);
    if (
      record.state !== "pending" &&
      !(data.action === "resend" && record.state === "expired")
    )
      throw new AccessError(
        409,
        "INVITATION_FINISHED",
        "This invitation is no longer pending.",
      );
    if (record.clientId && data.action === "resend") {
      const [active] = await tx
        .select({ id: client.id })
        .from(client)
        .where(and(eq(client.id, record.clientId), isNull(client.archivedAt)));
      if (!active)
        throw new AccessError(
          409,
          "CLIENT_ARCHIVED",
          "Restore this client before inviting contacts.",
        );
    }
    await tx
      .update(mailJob)
      .set({ state: "cancelled" })
      .where(
        and(
          eq(mailJob.entityId, id),
          eq(mailJob.kind, "invitation"),
          inArray(mailJob.state, ["pending", "failed"]),
        ),
      );
    const token = randomBytes(32).toString("base64url"),
      [saved] = await tx
        .update(accessInvitation)
        .set({
          state: data.action === "revoke" ? "revoked" : "pending",
          tokenHash: digest(token),
          version: record.version + 1,
          expiresAt: new Date(Date.now() + 48 * 3600000),
          updatedAt: new Date(),
        })
        .where(eq(accessInvitation.id, id))
        .returning();
    if (data.action === "resend")
      await invitationMail(tx, saved, token, current.workspace.name);
    await managementLog(
      tx,
      current,
      `${record.kind}.invitation_${data.action}`,
    );
    return { id: saved.id, state: saved.state, version: saved.version };
  });
}
export async function invitationKind(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [record] = await getDatabase()
    .select({ kind: accessInvitation.kind })
    .from(accessInvitation)
    .where(
      and(
        eq(accessInvitation.tokenHash, digest(token)),
        eq(accessInvitation.state, "pending"),
        gt(accessInvitation.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return record?.kind ?? null;
}
export async function invitationReview(headers: Headers, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new AccessError(
      404,
      "INVITATION_UNAVAILABLE",
      "This invitation is unavailable.",
    );
  const account = await requireAccount(headers),
    [record] = await getDatabase()
      .select({
        id: accessInvitation.id,
        firmId: accessInvitation.firmId,
        firmName: organization.name,
        kind: accessInvitation.kind,
        role: accessInvitation.role,
        email: accessInvitation.email,
        expiresAt: accessInvitation.expiresAt,
        state: accessInvitation.state,
        version: accessInvitation.version,
        clientId: accessInvitation.clientId,
      })
      .from(accessInvitation)
      .innerJoin(organization, eq(organization.id, accessInvitation.firmId))
      .where(eq(accessInvitation.tokenHash, digest(token)));
  if (!record || record.email !== account.user.email.toLowerCase())
    throw new AccessError(
      404,
      "INVITATION_UNAVAILABLE",
      "This invitation is unavailable for your email address.",
    );
  return {
    account,
    record: {
      ...record,
      state:
        record.state === "pending" && record.expiresAt < new Date()
          ? "expired"
          : record.state,
    },
  };
}
export async function acceptInvitation(headers: Headers, token: string) {
  const review = await invitationReview(headers, token);
  if (review.record.kind === "staff") await requireWorkspaceSession(headers);
  return getDatabase().transaction(async (tx) => {
    await tx
      .select({ id: firm.id })
      .from(firm)
      .where(eq(firm.id, review.record.firmId))
      .for("update");
    const [identity] = await tx
      .select({ id: user.id, email: user.email, verified: user.emailVerified })
      .from(user)
      .where(eq(user.id, review.account.user.id))
      .for("share");
    const [activeSession] = await tx
      .select({ id: session.id })
      .from(session)
      .where(
        and(
          eq(session.id, review.account.session.id),
          gt(session.expiresAt, new Date()),
        ),
      )
      .for("share");
    if (
      !identity?.verified ||
      identity.email.toLowerCase() !== review.record.email ||
      !activeSession
    )
      throw new AccessError(
        401,
        "SIGN_IN_REQUIRED",
        "Sign in with the invited email again.",
      );
    const [record] = await tx
      .select()
      .from(accessInvitation)
      .where(
        and(
          eq(accessInvitation.id, review.record.id),
          eq(accessInvitation.tokenHash, digest(token)),
        ),
      )
      .for("update");
    if (!record || record.state !== "pending" || record.expiresAt < new Date())
      throw new AccessError(
        409,
        "INVITATION_UNAVAILABLE",
        "This invitation expired or has already been used.",
      );
    const [authority] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, record.firmId),
          eq(member.userId, record.inviterId),
        ),
      );
    if (
      !authority ||
      !["owner", "admin"].includes(authority.role) ||
      (record.role === "admin" && authority.role !== "owner")
    )
      throw new AccessError(
        409,
        "INVITER_UNAVAILABLE",
        "Ask a current firm manager for a new invitation.",
      );
    if (record.kind === "staff")
      await tx
        .insert(member)
        .values({
          id: randomUUID(),
          organizationId: record.firmId,
          userId: review.account.user.id,
          role: record.role,
          createdAt: new Date(),
        })
        .onConflictDoNothing({
          target: [member.organizationId, member.userId],
        });
    else {
      const [target] = await tx
        .select({ id: client.id })
        .from(client)
        .where(
          and(
            eq(client.id, record.clientId!),
            eq(client.firmId, record.firmId),
            isNull(client.archivedAt),
          ),
        )
        .for("update");
      if (!target)
        throw new AccessError(
          409,
          "CLIENT_UNAVAILABLE",
          "This client is unavailable.",
        );
      const [contact] = await tx
        .select({ id: clientContact.id })
        .from(clientContact)
        .where(
          and(
            eq(clientContact.firmId, record.firmId),
            eq(clientContact.clientId, record.clientId!),
            eq(clientContact.email, record.email),
          ),
        );
      if (!contact)
        throw new AccessError(
          409,
          "CONTACT_UNAVAILABLE",
          "Ask the firm to invite a current client contact.",
        );
      await tx
        .insert(clientGrant)
        .values({
          id: randomUUID(),
          firmId: record.firmId,
          clientId: record.clientId!,
          userId: review.account.user.id,
          email: record.email,
        })
        .onConflictDoUpdate({
          target: [
            clientGrant.firmId,
            clientGrant.clientId,
            clientGrant.userId,
          ],
          set: { revokedAt: null, version: sql`${clientGrant.version}+1` },
        });
      await tx.insert(clientEvent).values({
        id: randomUUID(),
        firmId: record.firmId,
        clientId: record.clientId!,
        actorId: review.account.user.id,
        action: "client.access_accepted",
      });
    }
    await tx
      .update(accessInvitation)
      .set({
        state: "accepted",
        acceptedBy: review.account.user.id,
        version: record.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(accessInvitation.id, record.id));
    return {
      firmId: record.firmId,
      clientId: record.clientId,
      kind: record.kind,
    };
  });
}
export async function listGrants(
  headers: Headers,
  firmId: string,
  clientId: string,
  page?: string,
) {
  await requireManager(headers, firmId);
  const db = getDatabase(),
    where = and(
      eq(clientGrant.firmId, firmId),
      eq(clientGrant.clientId, clientId),
    ),
    [total] = await db
      .select({ count: count() })
      .from(clientGrant)
      .where(where),
    paging = pageWindow(total.count, page);
  return {
    records: await db
      .select({
        id: clientGrant.id,
        email: clientGrant.email,
        revokedAt: clientGrant.revokedAt,
        version: clientGrant.version,
        createdAt: clientGrant.createdAt,
      })
      .from(clientGrant)
      .where(where)
      .orderBy(desc(clientGrant.createdAt))
      .limit(20)
      .offset(paging.offset),
    total: total.count,
    ...paging,
  };
}
export async function revokeGrant(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    version = inputVersion(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context),
      [record] = await tx
        .select()
        .from(clientGrant)
        .where(and(eq(clientGrant.firmId, firmId), eq(clientGrant.id, id)))
        .for("update");
    if (!record)
      throw new AccessError(
        404,
        "GRANT_NOT_FOUND",
        "This client access is unavailable.",
      );
    assertVersion(record, version);
    await tx
      .update(clientGrant)
      .set({ revokedAt: new Date(), version: record.version + 1 })
      .where(eq(clientGrant.id, id));
    await managementLog(tx, current, "client.access_revoked");
    return { id };
  });
}
