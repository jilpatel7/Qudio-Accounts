import "server-only";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { invoice, invoicePayment } from "../db/billing-schema";
import { firmPreferences } from "../db/settings-schema";
import { client } from "../db/client-schema";
import { requireManager, lockFirmManager } from "../management/access";
import {
  lockOperationClient,
  assertVersion,
  operationLog,
} from "../operations/transactions";
import { requireInvoice } from "./access";
import { AccessError } from "../access";
import { invoiceProfile, invoiceNumber, decimalUnits } from "@/lib/billing";
import { objectInput, inputVersion, requestKey } from "@/lib/client-validation";
import {
  opaqueId,
  operationText,
  operationDate,
  todayInZone,
} from "@/lib/operations";
export async function saveInvoice(
  headers: Headers,
  firmId: string,
  id: string | null,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    data = objectInput(input),
    clientId = opaqueId(data.clientId, "Client", true)!,
    profile = invoiceProfile(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(tx, context, clientId, true);
    if (id) {
      const [record] = await tx
        .select()
        .from(invoice)
        .where(
          and(
            eq(invoice.firmId, firmId),
            eq(invoice.id, id),
            eq(invoice.clientId, clientId),
          ),
        )
        .for("update");
      if (!record)
        throw new AccessError(
          404,
          "INVOICE_NOT_FOUND",
          "This invoice is unavailable.",
        );
      assertVersion(record, inputVersion(input));
      if (record.state !== "draft")
        throw new AccessError(
          409,
          "INVOICE_IMMUTABLE",
          "Issued and void invoices cannot be edited.",
        );
      const [saved] = await tx
        .update(invoice)
        .set({ ...profile, version: record.version + 1, updatedAt: new Date() })
        .where(eq(invoice.id, id))
        .returning();
      await operationLog(
        tx,
        current,
        clientId,
        "invoice",
        id,
        "invoice.updated",
      );
      return saved;
    }
    const requestId = requestKey(input),
      [created] = await tx
        .insert(invoice)
        .values({
          id: randomUUID(),
          firmId,
          clientId,
          requestId,
          ...profile,
          createdBy: current.account.user.id,
        })
        .onConflictDoNothing({ target: [invoice.firmId, invoice.requestId] })
        .returning();
    if (created) {
      await operationLog(
        tx,
        current,
        clientId,
        "invoice",
        created.id,
        "invoice.created",
      );
      return created;
    }
    const [existing] = await tx
      .select()
      .from(invoice)
      .where(and(eq(invoice.firmId, firmId), eq(invoice.requestId, requestId)));
    if (
      !existing ||
      existing.clientId !== clientId ||
      !isDeepStrictEqual(existing.lines, profile.lines) ||
      existing.issuedOn !== profile.issuedOn ||
      existing.dueDate !== profile.dueDate ||
      existing.notes !== profile.notes ||
      existing.taxMode !== profile.taxMode ||
      existing.placeOfSupply !== profile.placeOfSupply
    )
      throw new AccessError(
        409,
        "REQUEST_USED",
        "Start a fresh invoice draft.",
      );
    return existing;
  });
}
export async function issueOrVoidInvoice(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireInvoice(headers, firmId, id),
    d = objectInput(input),
    version = inputVersion(input);
  if (d.action !== "issue" && d.action !== "void")
    throw new AccessError(400, "INVALID_ACTION", "Choose issue or void.");
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context);
    await lockOperationClient(tx, current, context.record.clientId, true);
    const [record] = await tx
      .select()
      .from(invoice)
      .where(and(eq(invoice.id, id), eq(invoice.firmId, firmId)))
      .for("update");
    assertVersion(record, version);
    if (d.action === "void") {
      if (record.state === "void") return record;
      const [balance] = await tx
        .select({
          paid: sql<number>`coalesce(sum(${invoicePayment.amount}),0)::bigint::float8`,
        })
        .from(invoicePayment)
        .where(
          and(
            eq(invoicePayment.firmId, firmId),
            eq(invoicePayment.invoiceId, id),
            isNull(invoicePayment.reversedAt),
          ),
        );
      if (balance.paid)
        throw new AccessError(
          409,
          "PAYMENTS_EXIST",
          "Reverse recorded payments before voiding this invoice.",
        );
      const reason = operationText(d.reason, "Void reason", 500, true)!,
        [saved] = await tx
          .update(invoice)
          .set({
            state: "void",
            voidReason: reason,
            version: record.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(invoice.id, id))
          .returning();
      await operationLog(
        tx,
        current,
        record.clientId,
        "invoice",
        id,
        "invoice.voided",
      );
      return saved;
    }
    if (record.state !== "draft")
      throw new AccessError(
        409,
        "ALREADY_ISSUED",
        "Only a draft can be issued.",
      );
    if (record.issuedOn > todayInZone(current.workspace.timeZone))
      throw new AccessError(
        400,
        "FUTURE_INVOICE",
        "An issued invoice cannot be dated in the future.",
      );
    await tx.insert(firmPreferences).values({ firmId }).onConflictDoNothing();
    const [prefs] = await tx
        .select()
        .from(firmPreferences)
        .where(eq(firmPreferences.firmId, firmId))
        .for("update"),
      [buyer] = await tx
        .select()
        .from(client)
        .where(eq(client.id, record.clientId));
    if (!prefs.address || !buyer.address)
      throw new AccessError(
        400,
        "BILLING_DETAILS_REQUIRED",
        "Add the firm's billing address in Settings and the client's address before issuing.",
      );
    if (record.taxMode !== "none" && !prefs.gstin)
      throw new AccessError(
        400,
        "GSTIN_REQUIRED",
        "Add the firm's GSTIN before issuing a taxed invoice.",
      );
    const number = invoiceNumber(
        prefs.invoicePrefix,
        record.issuedOn,
        prefs.nextInvoiceNumber,
      ),
      [saved] = await tx
        .update(invoice)
        .set({
          state: "issued",
          number,
          seller: {
            name: prefs.legalName || current.workspace.name,
            address: prefs.address,
            email: prefs.email,
            phone: prefs.phone,
            gstin: prefs.gstin,
            pan: prefs.pan,
          },
          buyer: {
            name: buyer.name,
            address: buyer.address,
            email: buyer.email,
            phone: buyer.phone,
            gstin: buyer.gstin,
            pan: buyer.pan,
          },
          paymentInstructions: prefs.paymentInstructions,
          version: record.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(invoice.id, id))
        .returning();
    await tx
      .update(firmPreferences)
      .set({ nextInvoiceNumber: prefs.nextInvoiceNumber + 1 })
      .where(eq(firmPreferences.firmId, firmId));
    await operationLog(
      tx,
      current,
      record.clientId,
      "invoice",
      id,
      "invoice.issued",
    );
    return saved;
  });
}
export async function recordPayment(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireInvoice(headers, firmId, id),
    d = objectInput(input),
    amount = decimalUnits(d.amount, "Payment amount"),
    paidOn = operationDate(d.paidOn, "Payment date", true)!,
    method = operationText(d.method, "Payment method", 30, true)!,
    reference = operationText(d.reference, "Reference", 150),
    notes = operationText(d.notes, "Payment notes", 1000, false, true),
    nonce = requestKey(input);
  if (!amount || !["bank", "upi", "cash", "cheque", "other"].includes(method))
    throw new AccessError(
      400,
      "INVALID_PAYMENT",
      "Enter a positive payment and a supported method.",
    );
  if (paidOn > todayInZone(context.workspace.timeZone))
    throw new AccessError(
      400,
      "FUTURE_PAYMENT",
      "Payment date cannot be in the future.",
    );
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
        true,
      ),
      [record] = await tx
        .select()
        .from(invoice)
        .where(and(eq(invoice.id, id), eq(invoice.firmId, firmId)))
        .for("update");
    const [existing] = await tx
      .select()
      .from(invoicePayment)
      .where(
        and(
          eq(invoicePayment.firmId, firmId),
          eq(invoicePayment.requestId, nonce),
        ),
      );
    if (existing) {
      if (
        existing.invoiceId !== id ||
        existing.amount !== amount ||
        existing.paidOn !== paidOn ||
        existing.method !== method ||
        existing.reference !== reference ||
        existing.notes !== notes
      )
        throw new AccessError(
          409,
          "REQUEST_USED",
          "Use a new payment request.",
        );
      return existing;
    }
    assertVersion(record, inputVersion(input));
    if (record.state !== "issued")
      throw new AccessError(
        409,
        "INVOICE_NOT_ISSUED",
        "Payments require an issued invoice.",
      );
    const [totals] = await tx
      .select({
        paid: sql<number>`coalesce(sum(${invoicePayment.amount}),0)::bigint::float8`,
      })
      .from(invoicePayment)
      .where(
        and(
          eq(invoicePayment.firmId, firmId),
          eq(invoicePayment.invoiceId, id),
          isNull(invoicePayment.reversedAt),
        ),
      );
    if (totals.paid + amount > record.total)
      throw new AccessError(
        409,
        "OVERPAYMENT",
        "This payment exceeds the outstanding balance.",
      );
    const [payment] = await tx
      .insert(invoicePayment)
      .values({
        id: randomUUID(),
        firmId,
        invoiceId: id,
        requestId: nonce,
        amount,
        paidOn,
        method,
        reference,
        notes,
        createdBy: current.account.user.id,
      })
      .returning();
    await tx
      .update(invoice)
      .set({ version: record.version + 1, updatedAt: new Date() })
      .where(eq(invoice.id, id));
    await operationLog(
      tx,
      current,
      record.clientId,
      "invoice",
      id,
      "invoice.payment_recorded",
    );
    return payment;
  });
}
export async function reversePayment(
  headers: Headers,
  firmId: string,
  id: string,
  paymentId: string,
  input: unknown,
) {
  const context = await requireInvoice(headers, firmId, id),
    d = objectInput(input),
    reason = operationText(d.reason, "Reversal reason", 500, true)!;
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
      tx,
      context,
      context.record.clientId,
      true,
    );
    const [parent] = await tx
      .select()
      .from(invoice)
      .where(eq(invoice.id, id))
      .for("update");
    const [payment] = await tx
      .select()
      .from(invoicePayment)
      .where(
        and(
          eq(invoicePayment.id, paymentId),
          eq(invoicePayment.invoiceId, id),
          eq(invoicePayment.firmId, firmId),
        ),
      )
      .for("update");
    if (!payment)
      throw new AccessError(
        404,
        "PAYMENT_NOT_FOUND",
        "This payment is unavailable.",
      );
    assertVersion(payment, inputVersion(input));
    if (payment.reversedAt)
      throw new AccessError(
        409,
        "PAYMENT_REVERSED",
        "This payment was already reversed.",
      );
    await tx
      .update(invoicePayment)
      .set({
        reversedAt: new Date(),
        reversalReason: reason,
        version: payment.version + 1,
      })
      .where(eq(invoicePayment.id, paymentId));
    await tx
      .update(invoice)
      .set({ version: parent.version + 1, updatedAt: new Date() })
      .where(eq(invoice.id, id));
    await operationLog(
      tx,
      current,
      parent.clientId,
      "invoice",
      id,
      "invoice.payment_reversed",
    );
    return { id: paymentId };
  });
}
