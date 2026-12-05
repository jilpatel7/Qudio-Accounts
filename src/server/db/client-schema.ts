import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  index,
  uniqueIndex,
  unique,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { firm } from "./firm-schema";
import { user, member } from "./schema";

export const client = pgTable(
  "client",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id")
      .notNull()
      .references(() => firm.id, { onDelete: "cascade" }),
    requestId: text("request_id").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["business", "individual"] }).notNull(),
    pan: text("pan"),
    gstin: text("gstin"),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    archivedAt: timestamp("archived_at"),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("client_firm_id_id_unique").on(table.firmId, table.id),
    uniqueIndex("client_request_unique").on(table.firmId, table.requestId),
    index("client_firm_name_idx").on(table.firmId, table.name, table.id),
    index("client_firm_archived_idx").on(table.firmId, table.archivedAt),
    check("client_kind_check", sql`${table.kind} in ('business','individual')`),
    check("client_version_check", sql`${table.version} > 0`),
  ],
);
export const clientContact = pgTable(
  "client_contact",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    designation: text("designation"),
    isPrimary: boolean("is_primary").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.firmId, table.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "contact_client_firm_fk",
    }).onDelete("cascade"),
    uniqueIndex("client_contact_email_unique").on(table.clientId, table.email),
    uniqueIndex("client_contact_primary_unique")
      .on(table.clientId)
      .where(sql`${table.isPrimary} = true`),
    index("client_contact_firm_idx").on(table.firmId, table.clientId),
  ],
);
export const clientAssignment = pgTable(
  "client_assignment",
  {
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    userId: text("user_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("client_assignment_unique").on(table.clientId, table.userId),
    index("client_assignment_user_idx").on(table.firmId, table.userId),
    foreignKey({
      columns: [table.firmId, table.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "assignment_client_firm_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.firmId, table.userId],
      foreignColumns: [member.organizationId, member.userId],
      name: "assignment_member_firm_fk",
    }).onDelete("cascade"),
  ],
);
export const clientEvent = pgTable(
  "client_event",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.firmId, table.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "event_client_firm_fk",
    }).onDelete("cascade"),
    index("client_event_client_date_idx").on(
      table.clientId,
      table.createdAt,
      table.id,
    ),
  ],
);
