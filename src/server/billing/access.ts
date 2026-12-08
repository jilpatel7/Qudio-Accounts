import "server-only";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { invoice } from "../db/billing-schema";
import { client } from "../db/client-schema";
import { requireManager } from "../management/access";
import { AccessError } from "../access";
export async function requireInvoice(
  headers: Headers,
  firmId: string,
  id: string,
) {
  const context = await requireManager(headers, firmId),
    [row] = await getDatabase()
      .select({ record: invoice, client: client })
      .from(invoice)
      .innerJoin(client, eq(client.id, invoice.clientId))
      .where(and(eq(invoice.firmId, firmId), eq(invoice.id, id)));
  if (!row)
    throw new AccessError(
      404,
      "INVOICE_NOT_FOUND",
      "This invoice is unavailable.",
    );
  return { ...context, ...row };
}
