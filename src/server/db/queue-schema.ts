import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { firm } from "./firm-schema";
import { user } from "./schema";
export const mailJob = pgTable(
  "mail_job",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id")
      .notNull()
      .references(() => firm.id, { onDelete: "cascade" }),
    dedupeKey: text("dedupe_key").notNull(),
    kind: text("kind").notNull(),
    entityId: text("entity_id"),
    entityVersion: integer("entity_version"),
    payload: text("payload").notNull(),
    state: text("state").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at").notNull().defaultNow(),
    leaseUntil: timestamp("lease_until"),
    leaseToken: text("lease_token"),
    sentAt: timestamp("sent_at"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mail_job_dedupe_unique").on(t.dedupeKey),
    index("mail_job_due_idx").on(t.state, t.availableAt),
    index("mail_job_entity_idx").on(t.firmId, t.kind, t.entityId),
    check(
      "mail_job_state_check",
      sql`${t.state} in ('pending','processing','sent','failed','cancelled')`,
    ),
  ],
);
export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id")
      .notNull()
      .references(() => firm.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    entityKind: text("entity_kind"),
    entityId: text("entity_id"),
    dedupeKey: text("dedupe_key").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    href: text("href").notNull(),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notification_dedupe_unique").on(t.dedupeKey),
    index("notification_user_idx").on(t.userId, t.firmId, t.createdAt),
  ],
);
