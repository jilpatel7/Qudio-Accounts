import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  date,
  index,
  uniqueIndex,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { client } from "./client-schema";
import { workItem } from "./operations-schema";
import { documentRequest, documentVersion } from "./document-schema";
import { invoice } from "./billing-schema";
import { user } from "./schema";
import { clientGrant } from "./access-schema";

// One typed resource per publication. Public text is deliberately separate from staff notes.
export const portalPublication = pgTable(
  "portal_publication",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    workId: text("work_id").references(() => workItem.id, {
      onDelete: "cascade",
    }),
    requestId: text("request_id").references(() => documentRequest.id, {
      onDelete: "cascade",
    }),
    versionId: text("version_id").references(() => documentVersion.id, {
      onDelete: "cascade",
    }),
    invoiceId: text("invoice_id").references(() => invoice.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    summary: text("summary"),
    publicStatus: text("public_status").notNull().default("in_progress"),
    publicDate: date("public_date", { mode: "string" }),
    withdrawnAt: timestamp("withdrawn_at"),
    version: integer("version").notNull().default(1),
    publishedBy: text("published_by")
      .notNull()
      .references(() => user.id),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.firmId, t.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "portal_publication_client_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.firmId, t.clientId, t.workId],
      foreignColumns: [workItem.firmId, workItem.clientId, workItem.id],
      name: "portal_work_scope_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.firmId, t.clientId, t.requestId],
      foreignColumns: [
        documentRequest.firmId,
        documentRequest.clientId,
        documentRequest.id,
      ],
      name: "portal_request_scope_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.firmId, t.clientId, t.versionId],
      foreignColumns: [
        documentVersion.firmId,
        documentVersion.clientId,
        documentVersion.id,
      ],
      name: "portal_version_scope_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.firmId, t.clientId, t.invoiceId],
      foreignColumns: [invoice.firmId, invoice.clientId, invoice.id],
      name: "portal_invoice_scope_fk",
    }).onDelete("cascade"),
    uniqueIndex("portal_work_unique").on(t.workId),
    uniqueIndex("portal_request_unique").on(t.requestId),
    uniqueIndex("portal_version_unique").on(t.versionId),
    uniqueIndex("portal_invoice_unique").on(t.invoiceId),
    index("portal_publication_client_idx").on(
      t.firmId,
      t.clientId,
      t.withdrawnAt,
    ),
    check(
      "portal_one_resource",
      sql`num_nonnulls(${t.workId},${t.requestId},${t.versionId},${t.invoiceId})=1`,
    ),
    check(
      "portal_status_check",
      sql`${t.publicStatus} in ('in_progress','waiting_for_you','completed','cancelled')`,
    ),
  ],
);

export const portalNotice = pgTable(
  "portal_notice",
  {
    id: text("id").primaryKey(),
    grantId: text("grant_id")
      .notNull()
      .references(() => clientGrant.id, { onDelete: "cascade" }),
    publicationId: text("publication_id")
      .notNull()
      .references(() => portalPublication.id, { onDelete: "cascade" }),
    publicationVersion: integer("publication_version").notNull(),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("portal_notice_revision_unique").on(
      t.grantId,
      t.publicationId,
      t.publicationVersion,
    ),
    index("portal_notice_grant_idx").on(t.grantId, t.createdAt),
  ],
);

export const portalPreference = pgTable("portal_preference", {
  grantId: text("grant_id")
    .primaryKey()
    .references(() => clientGrant.id, { onDelete: "cascade" }),
  emailUpdates: boolean("email_updates").notNull().default(false),
});
