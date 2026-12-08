import { uniqueIndex } from "drizzle-orm/pg-core";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { firm } from "./firm-schema";
export const firmPreferences = pgTable("firm_preferences", {
  firmId: text("firm_id")
    .primaryKey()
    .references(() => firm.id, { onDelete: "cascade" }),
  legalName: text("legal_name"),
  address: text("address"),
  email: text("email"),
  phone: text("phone"),
  gstin: text("gstin"),
  pan: text("pan"),
  paymentInstructions: text("payment_instructions"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV"),
  nextInvoiceNumber: integer("next_invoice_number").notNull().default(1),
  emailReminders: boolean("email_reminders").notNull().default(false),
  inAppReminders: boolean("in_app_reminders").notNull().default(true),
  reminderDays: integer("reminder_days").notNull().default(3),
  logoKey: text("logo_key"),
  logoType: text("logo_type"),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const clientImportBatch = pgTable(
  "client_import_batch",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id")
      .notNull()
      .references(() => firm.id, { onDelete: "cascade" }),
    requestId: text("request_id").notNull(),
    checksum: text("checksum").notNull(),
    rowCount: integer("row_count").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("client_import_batch_request_unique").on(t.firmId, t.requestId),
  ],
);
