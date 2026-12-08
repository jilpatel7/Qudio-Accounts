import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  date,
  timestamp,
  integer,
  index,
  unique,
  uniqueIndex,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { client } from "./client-schema";
import { user } from "./schema";
export const engagement = pgTable(
  "engagement",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    requestId: text("request_id").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    cadence: text("cadence").notNull(),
    description: text("description"),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }),
    status: text("status").notNull().default("active"),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("engagement_scope_unique").on(
      table.firmId,
      table.clientId,
      table.id,
    ),
    uniqueIndex("engagement_request_unique").on(table.firmId, table.requestId),
    foreignKey({
      columns: [table.firmId, table.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "engagement_client_fk",
    }).onDelete("cascade"),
    index("engagement_client_status_idx").on(
      table.firmId,
      table.clientId,
      table.status,
    ),
    check(
      "engagement_status_check",
      sql`${table.status} in ('active','paused','closed')`,
    ),
    check(
      "engagement_cadence_check",
      sql`${table.cadence} in ('one_off','monthly','quarterly','annual')`,
    ),
    check(
      "engagement_dates_check",
      sql`${table.endsOn} is null or ${table.endsOn} >= ${table.startsOn}`,
    ),
  ],
);
export const workItem = pgTable(
  "work_item",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    engagementId: text("engagement_id").notNull(),
    requestId: text("request_id").notNull(),
    title: text("title").notNull(),
    period: text("period").notNull(),
    targetDate: date("target_date", { mode: "string" }),
    statutoryDate: date("statutory_date", { mode: "string" }),
    priority: text("priority").notNull().default("normal"),
    status: text("status").notNull().default("todo"),
    assigneeId: text("assignee_id").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewerId: text("reviewer_id").references(() => user.id, {
      onDelete: "set null",
    }),
    internalNotes: text("internal_notes"),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    unique("work_scope_unique").on(table.firmId, table.clientId, table.id),
    uniqueIndex("work_request_unique").on(table.firmId, table.requestId),
    foreignKey({
      columns: [table.firmId, table.clientId, table.engagementId],
      foreignColumns: [engagement.firmId, engagement.clientId, engagement.id],
      name: "work_engagement_fk",
    }).onDelete("cascade"),
    index("work_client_status_idx").on(
      table.firmId,
      table.clientId,
      table.status,
    ),
    index("work_assignee_idx").on(table.firmId, table.assigneeId, table.status),
    index("work_reviewer_idx").on(table.firmId, table.reviewerId),
    index("work_target_idx").on(table.firmId, table.targetDate),
    check(
      "work_status_check",
      sql`${table.status} in ('todo','in_progress','blocked','in_review','completed','cancelled')`,
    ),
    check(
      "work_priority_check",
      sql`${table.priority} in ('low','normal','high','urgent')`,
    ),
    check(
      "work_reviewer_check",
      sql`${table.reviewerId} is null or ${table.assigneeId} is null or ${table.reviewerId} <> ${table.assigneeId}`,
    ),
  ],
);
export const operationEvent = pgTable(
  "operation_event",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.firmId, table.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "operation_event_client_fk",
    }).onDelete("cascade"),
    index("operation_event_entity_idx").on(
      table.firmId,
      table.entityType,
      table.entityId,
      table.createdAt,
    ),
  ],
);
