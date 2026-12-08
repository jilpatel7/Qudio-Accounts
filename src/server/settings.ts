import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDatabase } from "./db";
import { firmPreferences } from "./db/settings-schema";
import { firm } from "./db/firm-schema";
import { requireFirm } from "./firms";
import {
  requireManager,
  lockFirmManager,
  managementLog,
} from "./management/access";
import {
  objectInput,
  inputVersion,
  clientProfile,
} from "@/lib/client-validation";
import { operationText } from "@/lib/operations";
import { assertVersion } from "./operations/transactions";
import { AccessError } from "./access";
import { putPrivateFile, getPrivateFile, deletePrivateFile } from "./storage";
import { readBoundedBody, requireMutationOrigin } from "./http";
import { validateDocumentFile } from "@/lib/document-files";
export async function preferences(headers: Headers, firmId: string) {
  const context = await requireManager(headers, firmId),
    [record] = await getDatabase()
      .select()
      .from(firmPreferences)
      .where(eq(firmPreferences.firmId, firmId));
  const { logoKey, ...safe } = record ?? {
    logoKey: null,
    firmId,
    legalName: null,
    address: null,
    email: null,
    phone: null,
    gstin: null,
    pan: null,
    paymentInstructions: null,
    invoicePrefix: "INV",
    nextInvoiceNumber: 1,
    emailReminders: false,
    inAppReminders: true,
    reminderDays: 3,
    logoType: null,
    version: 1,
    updatedAt: new Date(),
  };
  return { ...context, preferences: { ...safe, hasLogo: !!logoKey } };
}
export async function savePreferences(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    d = objectInput(input),
    version = inputVersion(input),
    profile = clientProfile({
      ...d,
      name: d.legalName || context.workspace.name,
      kind: "business",
    }),
    invoicePrefix = operationText(d.invoicePrefix, "Invoice prefix", 4, true)!,
    timeZone = operationText(d.timeZone, "Time zone", 100, true)!,
    paymentInstructions = operationText(
      d.paymentInstructions,
      "Payment instructions",
      2000,
      false,
      true,
    ),
    reminderDays = Number(d.reminderDays);
  if (!/^[A-Z0-9]{1,4}$/.test(invoicePrefix))
    throw new AccessError(
      400,
      "INVALID_PREFIX",
      "Use 1 to 4 capital letters or digits for invoice numbering.",
    );
  try {
    new Intl.DateTimeFormat("en", { timeZone }).format();
  } catch {
    throw new AccessError(
      400,
      "INVALID_TIMEZONE",
      "Enter a valid IANA time zone, such as Asia/Kolkata.",
    );
  }
  if (
    !Number.isInteger(reminderDays) ||
    reminderDays < 0 ||
    reminderDays > 30 ||
    typeof d.emailReminders !== "boolean" ||
    typeof d.inAppReminders !== "boolean"
  )
    throw new AccessError(
      400,
      "INVALID_REMINDERS",
      "Choose reminder preferences and between 0 and 30 days ahead.",
    );
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context);
    await tx.insert(firmPreferences).values({ firmId }).onConflictDoNothing();
    const [record] = await tx
      .select()
      .from(firmPreferences)
      .where(eq(firmPreferences.firmId, firmId))
      .for("update");
    assertVersion(record, version);
    await tx
      .update(firmPreferences)
      .set({
        legalName: profile.name,
        address: profile.address,
        email: profile.email,
        phone: profile.phone,
        gstin: profile.gstin,
        pan: profile.pan,
        paymentInstructions,
        invoicePrefix,
        emailReminders: d.emailReminders as boolean,
        inAppReminders: d.inAppReminders as boolean,
        reminderDays,
        version: record.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(firmPreferences.firmId, firmId));
    await tx.update(firm).set({ timeZone }).where(eq(firm.id, firmId));
    await managementLog(tx, current, "firm.preferences_updated");
    return { version: record.version + 1 };
  });
}
export async function uploadLogo(request: Request, firmId: string) {
  requireMutationOrigin(request);
  const context = await requireManager(request.headers, firmId),
    bytes = await readBoundedBody(request, 1024 * 1024 + 65536);
  let form: FormData;
  try {
    form = await new Response(bytes, {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    throw new AccessError(400, "INVALID_LOGO", "Choose an image file.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size > 1024 * 1024)
    throw new AccessError(
      400,
      "INVALID_LOGO",
      "Use a PNG, JPEG or WebP image up to 1 MB.",
    );
  const content = new Uint8Array(await file.arrayBuffer()),
    profile = validateDocumentFile(file.name, content);
  if (!["image/png", "image/jpeg", "image/webp"].includes(profile.contentType))
    throw new AccessError(
      400,
      "INVALID_LOGO",
      "Use a PNG, JPEG or WebP image.",
    );
  const key = `branding/${firmId}/${randomUUID()}`,
    version = inputVersion({ version: Number(form.get("version")) });
  try {
    await putPrivateFile(key, content, profile.contentType);
    const old = await getDatabase().transaction(async (tx) => {
      const current = await lockFirmManager(tx, context);
      await tx.insert(firmPreferences).values({ firmId }).onConflictDoNothing();
      const [record] = await tx
        .select()
        .from(firmPreferences)
        .where(eq(firmPreferences.firmId, firmId))
        .for("update");
      assertVersion(record, version);
      await tx
        .update(firmPreferences)
        .set({
          logoKey: key,
          logoType: profile.contentType,
          version: record.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(firmPreferences.firmId, firmId));
      await managementLog(tx, current, "firm.logo_updated");
      return record.logoKey;
    });
    if (old) await deletePrivateFile(old).catch(() => undefined);
    return { saved: true };
  } catch (e) {
    await deletePrivateFile(key).catch(() => undefined);
    if (e instanceof AccessError) throw e;
    throw new AccessError(
      503,
      "STORAGE_UNAVAILABLE",
      "Could not save the logo. Check storage and try again.",
    );
  }
}
export async function logoResponse(headers: Headers, firmId: string) {
  await requireFirm(headers, firmId);
  const [record] = await getDatabase()
    .select({ key: firmPreferences.logoKey, type: firmPreferences.logoType })
    .from(firmPreferences)
    .where(eq(firmPreferences.firmId, firmId));
  if (!record?.key || !record.type)
    throw new AccessError(404, "LOGO_NOT_FOUND", "No firm logo is configured.");
  try {
    const object = await getPrivateFile(record.key);
    return new Response(object.Body!.transformToWebStream(), {
      headers: {
        "Content-Type": record.type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch {
    throw new AccessError(
      503,
      "STORAGE_UNAVAILABLE",
      "Logo is temporarily unavailable.",
    );
  }
}
