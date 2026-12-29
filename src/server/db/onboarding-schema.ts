import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { user } from "./schema";

export const userOnboarding = pgTable(
  "user_onboarding",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    experience: text("experience").notNull(),
    version: integer("version").notNull().default(1),
    tourState: text("tour_state").notNull().default("unseen"),
    checklistHidden: boolean("checklist_hidden").notNull().default(false),
    visited: text("visited")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.experience] }),
    check(
      "onboarding_experience_check",
      sql`${table.experience} in ('firm', 'employee', 'portal')`,
    ),
    check(
      "onboarding_tour_state_check",
      sql`${table.tourState} in ('unseen', 'skipped', 'completed')`,
    ),
  ],
);
