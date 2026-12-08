import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  date,
  integer,
  timestamp,
  index,
  uniqueIndex,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { client } from "./client-schema";
import { workItem } from "./operations-schema";
import { user } from "./schema";
export const deadline = pgTable(
  "compliance_deadline",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    workId: text("work_id"),
    requestId: text("request_id").notNull(),
    title: text("title").notNull(),
    period: text("period").notNull(),
    targetDate: date("target_date", { mode: "string" }),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    status: text("status").notNull().default("pending"),
    filedOn: date("filed_on", { mode: "string" }),
    reference: text("reference"),
    notes: text("notes"),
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
      name: "deadline_client_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.firmId, t.clientId, t.workId],
      foreignColumns: [workItem.firmId, workItem.clientId, workItem.id],
      name: "deadline_work_fk",
    }).onDelete("cascade"),
    uniqueIndex("deadline_request_unique").on(t.firmId, t.requestId),
    index("deadline_firm_due_idx").on(t.firmId, t.dueDate),
    index("deadline_client_idx").on(t.firmId, t.clientId),
    check(
      "deadline_status_check",
      sql`${t.status} in ('pending','filed','acknowledged','not_applicable')`,
    ),
  ],
);
