import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { getDatabase } from "./db";
import { clientImportBatch } from "./db/settings-schema";
import { client, clientEvent } from "./db/client-schema";
import {
  requireManager,
  lockFirmManager,
  managementLog,
} from "./management/access";
import { objectInput, requestKey } from "@/lib/client-validation";
import { parseClientCSV } from "@/lib/client-import";
import { AccessError } from "./access";
const rowKey = (batch: string, index: number) => {
  const hex = createHash("sha256").update(`${batch}:${index}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
export async function clientImport(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    d = objectInput(input);
  if (typeof d.csv !== "string")
    throw new AccessError(400, "CSV_REQUIRED", "Choose a CSV file.");
  const rows = parseClientCSV(d.csv),
    batch = d.confirm === true ? requestKey(input) : null;
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context);
    const checksum = createHash("sha256")
      .update(d.csv as string)
      .digest("hex");
    if (batch) {
      const [prior] = await tx
        .select()
        .from(clientImportBatch)
        .where(
          and(
            eq(clientImportBatch.firmId, firmId),
            eq(clientImportBatch.requestId, batch),
          ),
        );
      if (prior) {
        if (prior.checksum !== checksum)
          throw new AccessError(
            409,
            "IMPORT_REQUEST_USED",
            "This import request was already used for different file content.",
          );
        return { created: 0, processed: prior.rowCount };
      }
    }
    const profiles = rows.flatMap((r) => (r.profile ? [r.profile] : [])),
      pans = profiles.flatMap((p) => (p.pan ? [p.pan] : [])),
      gstins = profiles.flatMap((p) => (p.gstin ? [p.gstin] : [])),
      existing = batch
        ? await tx
            .select()
            .from(client)
            .where(
              and(
                eq(client.firmId, firmId),
                inArray(
                  client.requestId,
                  rows.map((_, i) => rowKey(batch, i)),
                ),
              ),
            )
            .limit(200)
        : [];
    const knownPAN = new Set(
      pans.length
        ? (
            await tx
              .selectDistinct({ value: client.pan })
              .from(client)
              .where(and(eq(client.firmId, firmId), inArray(client.pan, pans)))
              .limit(200)
          ).map((r) => r.value)
        : [],
    );
    const knownGST = new Set(
      gstins.length
        ? (
            await tx
              .selectDistinct({ value: client.gstin })
              .from(client)
              .where(
                and(eq(client.firmId, firmId), inArray(client.gstin, gstins)),
              )
              .limit(200)
          ).map((r) => r.value)
        : [],
    );
    const checked = rows.map((r, index) => {
      if (!r.profile) return r;
      const retry = batch
        ? existing.find((e) => e.requestId === rowKey(batch, index))
        : undefined;
      if (retry) {
        if (
          Object.entries(r.profile).some(
            ([key, value]) => retry[key as keyof typeof retry] !== value,
          )
        )
          return {
            ...r,
            error:
              "This import request was already used for different content.",
          };
        return r;
      }
      if (
        (r.profile.pan && knownPAN.has(r.profile.pan)) ||
        (r.profile.gstin && knownGST.has(r.profile.gstin))
      )
        return {
          ...r,
          error:
            "A client with this PAN or GSTIN already exists. Existing records are not overwritten.",
        };
      return r;
    });
    if (!batch)
      return {
        rows: checked,
        valid: checked.filter((r) => !r.error).length,
        errors: checked.filter((r) => r.error).length,
      };
    if (checked.some((r) => r.error))
      throw new AccessError(
        400,
        "IMPORT_ERRORS",
        "Resolve all preview errors before importing. No clients were added.",
      );
    let created = 0;
    for (let index = 0; index < checked.length; index++) {
      const profile = checked[index].profile!,
        [saved] = await tx
          .insert(client)
          .values({
            id: randomUUID(),
            firmId,
            requestId: rowKey(batch, index),
            ...profile,
            createdBy: current.account.user.id,
          })
          .onConflictDoNothing({ target: [client.firmId, client.requestId] })
          .returning({ id: client.id });
      if (saved) {
        created++;
        await tx.insert(clientEvent).values({
          id: randomUUID(),
          firmId,
          clientId: saved.id,
          actorId: current.account.user.id,
          action: "client.created",
        });
      }
    }
    await tx.insert(clientImportBatch).values({
      id: randomUUID(),
      firmId,
      requestId: batch,
      checksum,
      rowCount: checked.length,
    });
    await managementLog(tx, current, "clients.imported");
    return { created, processed: checked.length };
  });
}
