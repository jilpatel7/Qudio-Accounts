import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  bigint,
  date,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  foreignKey,
  check,
  unique,
} from "drizzle-orm/pg-core";
import { client } from "./client-schema";
import { user } from "./schema";
export const invoice = pgTable(
  "invoice",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    requestId: text("request_id").notNull(),
    number: text("number"),
    state: text("state").notNull().default("draft"),
    issuedOn: date("issued_on", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    placeOfSupply: text("place_of_supply"),
    taxMode: text("tax_mode").notNull().default("none"),
    lines: jsonb("lines").notNull(),
    subtotal: bigint("subtotal", { mode: "number" }).notNull(),
    discount: bigint("discount", { mode: "number" }).notNull(),
    cgst: bigint("cgst", { mode: "number" }).notNull(),
    sgst: bigint("sgst", { mode: "number" }).notNull(),
    igst: bigint("igst", { mode: "number" }).notNull(),
    total: bigint("total", { mode: "number" }).notNull(),
    notes: text("notes"),
    seller: jsonb("seller"),
    buyer: jsonb("buyer"),
    paymentInstructions: text("payment_instructions"),
    voidReason: text("void_reason"),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.firmId, t.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "invoice_client_fk",
    }).onDelete("cascade"),
    unique("invoice_scope_unique").on(t.firmId, t.id),
    unique("invoice_portal_scope_unique").on(t.firmId, t.clientId, t.id),
    uniqueIndex("invoice_request_unique").on(t.firmId, t.requestId),
    uniqueIndex("invoice_number_unique").on(t.firmId, t.number),
    index("invoice_due_idx").on(t.firmId, t.state, t.dueDate),
    index("invoice_client_idx").on(t.firmId, t.clientId),
    check("invoice_state_check", sql`${t.state} in ('draft','issued','void')`),
    check("invoice_total_check", sql`${t.total} between 0 and 100000000000`),
  ],
);
export const invoicePayment = pgTable(
  "invoice_payment",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    invoiceId: text("invoice_id").notNull(),
    requestId: text("request_id").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    method: text("method").notNull(),
    reference: text("reference"),
    notes: text("notes"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    reversedAt: timestamp("reversed_at"),
    reversalReason: text("reversal_reason"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.firmId, t.invoiceId],
      foreignColumns: [invoice.firmId, invoice.id],
      name: "payment_invoice_fk",
    }).onDelete("cascade"),
    uniqueIndex("payment_request_unique").on(t.firmId, t.requestId),
    index("payment_invoice_idx").on(t.firmId, t.invoiceId),
    check("payment_positive_check", sql`${t.amount}>0`),
  ],
);
