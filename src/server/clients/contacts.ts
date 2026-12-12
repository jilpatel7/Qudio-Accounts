import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { clientContact } from "../db/client-schema";
import { accessInvitation, clientGrant } from "../db/access-schema";
import { AccessError } from "../access";
import { contactProfile, inputVersion } from "@/lib/client-validation";
import { clientLog, clientManager, lockClient } from "./writes";
export async function saveContact(
  headers: Headers,
  firmId: string,
  clientId: string,
  input: unknown,
  contactId?: string,
) {
  const context = await clientManager(headers, firmId);
  const profile = contactProfile(input),
    version = contactId ? inputVersion(input) : null;
  return getDatabase().transaction(async (tx) => {
    await lockClient(tx, context, clientId);
    const conditions = and(
      eq(clientContact.firmId, firmId),
      eq(clientContact.clientId, clientId),
    );
    const [total] = await tx
      .select({ count: count() })
      .from(clientContact)
      .where(conditions);
    const [existing] = contactId
      ? await tx
          .select()
          .from(clientContact)
          .where(and(conditions, eq(clientContact.id, contactId)))
          .limit(1)
      : [];
    if (contactId && !existing)
      throw new AccessError(
        404,
        "CONTACT_NOT_FOUND",
        "This contact is unavailable.",
      );
    if (existing && existing.version !== version)
      throw new AccessError(
        409,
        "STALE_CONTACT",
        "This contact changed. Reload before saving.",
      );
    if (existing?.isPrimary && !profile.isPrimary)
      throw new AccessError(
        400,
        "PRIMARY_CONTACT_REQUIRED",
        "Choose another primary contact before unsetting this one.",
      );
    if (!existing && total.count >= 100)
      throw new AccessError(
        409,
        "CONTACT_LIMIT",
        "This client already has the maximum of 100 contacts.",
      );
    const isPrimary = total.count === 0 || profile.isPrimary;
    if (
      existing &&
      Object.entries({ ...profile, isPrimary }).every(
        ([key, value]) => existing[key as keyof typeof existing] === value,
      )
    )
      return existing;
    if (isPrimary)
      await tx
        .update(clientContact)
        .set({
          isPrimary: false,
          version: sql`${clientContact.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            conditions,
            eq(clientContact.isPrimary, true),
            contactId ? ne(clientContact.id, contactId) : undefined,
          ),
        );
    const [saved] = existing
      ? await tx
          .update(clientContact)
          .set({
            ...profile,
            isPrimary,
            version: existing.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(clientContact.id, existing.id))
          .returning()
      : await tx
          .insert(clientContact)
          .values({ id: randomUUID(), firmId, clientId, ...profile, isPrimary })
          .returning();
    if (existing && existing.email !== profile.email)
      await revokeContactAccess(tx, firmId, clientId, existing.email);
    await clientLog(
      tx,
      context,
      clientId,
      existing ? "contact.updated" : "contact.created",
    );
    return saved;
  });
}
export async function deleteContact(
  headers: Headers,
  firmId: string,
  clientId: string,
  contactId: string,
  input: unknown,
) {
  const context = await clientManager(headers, firmId),
    version = inputVersion(input);
  return getDatabase().transaction(async (tx) => {
    await lockClient(tx, context, clientId);
    const conditions = and(
      eq(clientContact.firmId, firmId),
      eq(clientContact.clientId, clientId),
    );
    const [record] = await tx
      .select()
      .from(clientContact)
      .where(and(conditions, eq(clientContact.id, contactId)))
      .limit(1);
    if (!record)
      throw new AccessError(
        404,
        "CONTACT_NOT_FOUND",
        "This contact is unavailable.",
      );
    if (record.version !== version)
      throw new AccessError(
        409,
        "STALE_CONTACT",
        "This contact changed. Reload before removing it.",
      );
    await revokeContactAccess(tx, firmId, clientId, record.email);
    await tx.delete(clientContact).where(eq(clientContact.id, contactId));
    if (record.isPrimary) {
      const [next] = await tx
        .select({ id: clientContact.id })
        .from(clientContact)
        .where(conditions)
        .orderBy(asc(clientContact.createdAt), asc(clientContact.id))
        .limit(1);
      if (next)
        await tx
          .update(clientContact)
          .set({
            isPrimary: true,
            version: sql`${clientContact.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(clientContact.id, next.id));
    }
    await clientLog(tx, context, clientId, "contact.removed");
    return { removed: true };
  });
}
async function revokeContactAccess(
  tx: Parameters<
    Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
  >[0],
  firmId: string,
  clientId: string,
  email: string,
) {
  await tx
    .update(clientGrant)
    .set({ revokedAt: new Date(), version: sql`${clientGrant.version}+1` })
    .where(
      and(
        eq(clientGrant.firmId, firmId),
        eq(clientGrant.clientId, clientId),
        eq(clientGrant.email, email),
      ),
    );
  await tx
    .update(accessInvitation)
    .set({
      state: "revoked",
      version: sql`${accessInvitation.version}+1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(accessInvitation.firmId, firmId),
        eq(accessInvitation.clientId, clientId),
        eq(accessInvitation.email, email),
        eq(accessInvitation.state, "pending"),
      ),
    );
}
