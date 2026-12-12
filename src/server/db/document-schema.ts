import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  date,
  timestamp,
  integer,
  boolean,
  index,
  unique,
  uniqueIndex,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { workItem } from "./operations-schema";
import { user } from "./schema";
export const documentRequest = pgTable(
  "document_request",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    workId: text("work_id").notNull(),
    requestId: text("request_id").notNull(),
    title: text("title").notNull(),
    instructions: text("instructions"),
    dueDate: date("due_date", { mode: "string" }),
    required: boolean("required").notNull().default(true),
    minimumFiles: integer("minimum_files").notNull().default(1),
    status: text("status").notNull().default("open"),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("request_portal_scope_unique").on(
      table.firmId,
      table.clientId,
      table.id,
    ),
    unique("request_scope_unique").on(
      table.firmId,
      table.clientId,
      table.workId,
      table.id,
    ),
    uniqueIndex("document_request_key_unique").on(
      table.firmId,
      table.requestId,
    ),
    foreignKey({
      columns: [table.firmId, table.clientId, table.workId],
      foreignColumns: [workItem.firmId, workItem.clientId, workItem.id],
      name: "request_work_fk",
    }).onDelete("cascade"),
    index("document_request_work_idx").on(
      table.firmId,
      table.workId,
      table.status,
    ),
    check(
      "document_request_status_check",
      sql`${table.status} in ('open','closed')`,
    ),
    check(
      "document_minimum_files_check",
      sql`${table.minimumFiles} between 1 and 20`,
    ),
  ],
);
export const document = pgTable(
  "document",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    workId: text("work_id").notNull(),
    requestId: text("request_id"),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    latestVersion: integer("latest_version").notNull().default(0),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("document_scope_unique").on(
      table.firmId,
      table.clientId,
      table.workId,
      table.id,
    ),
    foreignKey({
      columns: [table.firmId, table.clientId, table.workId],
      foreignColumns: [workItem.firmId, workItem.clientId, workItem.id],
      name: "document_work_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.firmId, table.clientId, table.workId, table.requestId],
      foreignColumns: [
        documentRequest.firmId,
        documentRequest.clientId,
        documentRequest.workId,
        documentRequest.id,
      ],
      name: "document_request_fk",
    }).onDelete("cascade"),
    index("document_work_idx").on(table.firmId, table.workId),
    index("document_request_idx").on(table.firmId, table.requestId),
    check(
      "document_kind_check",
      sql`(${table.kind} = 'support' and ${table.requestId} is not null) or (${table.kind} = 'deliverable' and ${table.requestId} is null)`,
    ),
  ],
);
export const documentUpload = pgTable(
  "document_upload",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    workId: text("work_id").notNull(),
    requestKey: text("request_key").notNull(),
    requestId: text("request_id"),
    documentId: text("document_id").notNull(),
    kind: text("kind").notNull(),
    storageKey: text("storage_key").notNull(),
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    checksum: text("checksum").notNull(),
    state: text("state").notNull().default("pending"),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => user.id),
    portalSource: boolean("portal_source").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("upload_scope_unique").on(
      table.firmId,
      table.clientId,
      table.workId,
      table.id,
    ),
    uniqueIndex("upload_key_unique").on(table.storageKey),
    uniqueIndex("upload_request_key_unique").on(table.firmId, table.requestKey),
    foreignKey({
      columns: [table.firmId, table.clientId, table.workId],
      foreignColumns: [workItem.firmId, workItem.clientId, workItem.id],
      name: "upload_work_fk",
    }).onDelete("cascade"),
    index("upload_state_created_idx").on(table.state, table.createdAt),
    check(
      "upload_state_check",
      sql`${table.state} in ('pending','published','cleanup','deleted')`,
    ),
    check("upload_size_check", sql`${table.size} between 1 and 20971520`),
  ],
);
export const documentVersion = pgTable(
  "document_version",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    workId: text("work_id").notNull(),
    documentId: text("document_id").notNull(),
    uploadId: text("upload_id").notNull(),
    ordinal: integer("ordinal").notNull(),
    reviewStatus: text("review_status").notNull().default("pending"),
    reviewReason: text("review_reason"),
    reviewedBy: text("reviewed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.firmId, table.clientId, table.workId, table.documentId],
      foreignColumns: [
        document.firmId,
        document.clientId,
        document.workId,
        document.id,
      ],
      name: "version_document_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.firmId, table.clientId, table.workId, table.uploadId],
      foreignColumns: [
        documentUpload.firmId,
        documentUpload.clientId,
        documentUpload.workId,
        documentUpload.id,
      ],
      name: "version_upload_fk",
    }),
    uniqueIndex("document_ordinal_unique").on(table.documentId, table.ordinal),
    unique("version_portal_scope_unique").on(
      table.firmId,
      table.clientId,
      table.id,
    ),
    uniqueIndex("version_upload_unique").on(table.uploadId),
    check(
      "document_review_status_check",
      sql`${table.reviewStatus} in ('pending','accepted','replacement_requested')`,
    ),
    check(
      "document_review_reason_check",
      sql`${table.reviewStatus} <> 'replacement_requested' or length(trim(coalesce(${table.reviewReason},''))) > 0`,
    ),
  ],
);
