import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { clientGrant } from "../db/access-schema";
import { client, clientContact } from "../db/client-schema";
export function grantScope(userId: string, email: string) {
  return and(
    eq(clientGrant.userId, userId),
    eq(clientGrant.email, email.toLowerCase()),
    liveGrantScope(),
  );
}
export function liveGrantScope() {
  return and(
    isNull(clientGrant.revokedAt),
    isNull(client.archivedAt),
    sql`exists(select 1 from ${clientContact} where ${clientContact.firmId}=${clientGrant.firmId} and ${clientContact.clientId}=${clientGrant.clientId} and ${clientContact.email}=${clientGrant.email})`,
  );
}
