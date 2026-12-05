import "server-only";
import { and, eq, exists } from "drizzle-orm";
import { getDatabase } from "../db";
import { client, clientAssignment } from "../db/client-schema";
import { requireFirm } from "../firms";
import { AccessError } from "../access";
export type FirmContext = Awaited<ReturnType<typeof requireFirm>>;
export const managesClients = (role: string) =>
  role === "owner" || role === "admin";
export const clientColumns = {
  id: client.id,
  firmId: client.firmId,
  name: client.name,
  kind: client.kind,
  pan: client.pan,
  gstin: client.gstin,
  email: client.email,
  phone: client.phone,
  address: client.address,
  archivedAt: client.archivedAt,
  version: client.version,
  createdAt: client.createdAt,
  updatedAt: client.updatedAt,
};
export type ClientRecord = Pick<
  typeof client.$inferSelect,
  keyof typeof clientColumns
>;
export function clientScope(context: FirmContext) {
  return and(
    eq(client.firmId, context.workspace.id),
    managesClients(context.workspace.role)
      ? undefined
      : exists(
          getDatabase()
            .select({ id: clientAssignment.clientId })
            .from(clientAssignment)
            .where(
              and(
                eq(clientAssignment.firmId, context.workspace.id),
                eq(clientAssignment.clientId, client.id),
                eq(clientAssignment.userId, context.account.user.id),
              ),
            ),
        ),
  );
}
export async function requireClient(
  headers: Headers,
  firmId: string,
  clientId: string,
) {
  const context = await requireFirm(headers, firmId);
  const [record] = await getDatabase()
    .select(clientColumns)
    .from(client)
    .where(and(clientScope(context), eq(client.id, clientId)))
    .limit(1);
  if (!record)
    throw new AccessError(
      404,
      "CLIENT_NOT_FOUND",
      "This client is unavailable.",
    );
  return {
    ...context,
    client: record,
    canManage: managesClients(context.workspace.role),
  };
}
