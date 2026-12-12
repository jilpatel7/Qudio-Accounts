import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { requireAccount, AccessError } from "../access";
import { clientGrant } from "../db/access-schema";
import { client, clientContact } from "../db/client-schema";
import { organization, session, user } from "../db/schema";
import { firmPreferences } from "../db/settings-schema";
import type { OperationTransaction } from "../operations/transactions";
import { grantScope } from "./scope";

export const unavailable = () =>
  new AccessError(
    404,
    "PORTAL_UNAVAILABLE",
    "This client space or shared record is unavailable.",
  );
export async function portalBusinesses(headers: Headers) {
  const account = await requireAccount(headers);
  return getDatabase()
    .select({
      firmId: clientGrant.firmId,
      clientId: clientGrant.clientId,
      name: client.name,
      firmName: organization.name,
    })
    .from(clientGrant)
    .innerJoin(
      client,
      and(
        eq(client.id, clientGrant.clientId),
        eq(client.firmId, clientGrant.firmId),
      ),
    )
    .innerJoin(organization, eq(organization.id, clientGrant.firmId))
    .where(grantScope(account.user.id, account.user.email))
    .orderBy(organization.name, client.name)
    .limit(100);
}
export async function hasClientGrantHistory(userId: string) {
  const [row] = await getDatabase()
    .select({ id: clientGrant.id })
    .from(clientGrant)
    .where(eq(clientGrant.userId, userId))
    .limit(1);
  return !!row;
}
export async function requireClientPortalAccess(
  headers: Headers,
  firmId: string,
  clientId: string,
) {
  const account = await requireAccount(headers);
  const [record] = await getDatabase()
    .select({
      grantId: clientGrant.id,
      name: client.name,
      firmName: organization.name,
      email: firmPreferences.email,
      phone: firmPreferences.phone,
      hasLogo: sql<boolean>`${firmPreferences.logoKey} is not null`,
    })
    .from(clientGrant)
    .innerJoin(
      client,
      and(
        eq(client.id, clientGrant.clientId),
        eq(client.firmId, clientGrant.firmId),
      ),
    )
    .innerJoin(organization, eq(organization.id, clientGrant.firmId))
    .leftJoin(firmPreferences, eq(firmPreferences.firmId, clientGrant.firmId))
    .where(
      and(
        grantScope(account.user.id, account.user.email),
        eq(clientGrant.firmId, firmId),
        eq(clientGrant.clientId, clientId),
      ),
    )
    .limit(1);
  if (!record) throw unavailable();
  return { account, firmId, clientId, ...record };
}
export type PortalContext = Awaited<
  ReturnType<typeof requireClientPortalAccess>
>;

// The client lock serializes archive/contact changes and portal publication.
// Recheck and lock identity, session and grants before every portal mutation.
export async function lockPortalClient(
  tx: OperationTransaction,
  context: PortalContext,
) {
  const [profile] = await tx
    .select({ id: client.id })
    .from(client)
    .where(
      and(
        eq(client.firmId, context.firmId),
        eq(client.id, context.clientId),
        isNull(client.archivedAt),
      ),
    )
    .for("update");
  if (!profile) throw unavailable();
  const [identity] = await tx
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        eq(user.id, context.account.user.id),
        eq(user.email, context.account.user.email),
        eq(user.emailVerified, true),
      ),
    )
    .for("share");
  const [active] = await tx
    .select({ id: session.id })
    .from(session)
    .where(
      and(
        eq(session.id, context.account.session.id),
        eq(session.userId, context.account.user.id),
        gt(session.expiresAt, new Date()),
      ),
    )
    .for("share");
  const [grant] = await tx
    .select({ id: clientGrant.id })
    .from(clientGrant)
    .where(
      and(
        eq(clientGrant.id, context.grantId),
        eq(clientGrant.userId, context.account.user.id),
        eq(clientGrant.email, context.account.user.email.toLowerCase()),
        isNull(clientGrant.revokedAt),
      ),
    )
    .for("share");
  const [contact] = await tx
    .select({ id: clientContact.id })
    .from(clientContact)
    .where(
      and(
        eq(clientContact.firmId, context.firmId),
        eq(clientContact.clientId, context.clientId),
        eq(clientContact.email, context.account.user.email.toLowerCase()),
      ),
    )
    .limit(1);
  if (!identity || !active || !grant || !contact) throw unavailable();
}
