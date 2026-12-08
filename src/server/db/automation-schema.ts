import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  boolean,
  date,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { engagement } from "./operations-schema";
import { user } from "./schema";
export const recurringRule = pgTable(
  "recurring_rule",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    engagementId: text("engagement_id").notNull(),
    requestId: text("request_id").notNull(),
    title: text("title").notNull(),
    cadence: text("cadence").notNull(),
    nextDate: date("next_date", { mode: "string" }).notNull(),
    anchorDay: integer("anchor_day").notNull(),
    targetOffset: integer("target_offset").notNull().default(7),
    statutoryOffset: integer("statutory_offset"),
    template: jsonb("template").notNull(),
    active: boolean("active").notNull().default(true),
    version: integer("version").notNull().default(1),
    lastError: text("last_error"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.firmId, t.clientId, t.engagementId],
      foreignColumns: [engagement.firmId, engagement.clientId, engagement.id],
      name: "recurrence_engagement_fk",
    }).onDelete("cascade"),
    uniqueIndex("recurrence_request_unique").on(t.firmId, t.requestId),
    index("recurrence_due_idx").on(t.active, t.nextDate),
    check(
      "recurrence_cadence_check",
      sql`${t.cadence} in ('monthly','quarterly','annual')`,
    ),
  ],
);
