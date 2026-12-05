import { pgTable, text, timestamp, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organization, user } from "./schema";

export const firm = pgTable(
  "firm",
  {
    id: text("id")
      .primaryKey()
      .references(() => organization.id, { onDelete: "cascade" }),
    practiceType: text("practice_type", { enum: ["solo", "team"] }).notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    timeZone: text("time_zone").default("Asia/Kolkata").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("firm_created_by_idx").on(table.createdBy),
    check(
      "firm_practice_type_check",
      sql`${table.practiceType} in ('solo', 'team')`,
    ),
  ],
);

export const auditEvent = pgTable(
  "audit_event",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id")
      .notNull()
      .references(() => firm.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("audit_event_firm_created_idx").on(table.firmId, table.createdAt),
  ],
);
