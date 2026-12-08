import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  timestamp,
  index,
  uniqueIndex,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { firm } from "./firm-schema";
import { client } from "./client-schema";
import { user } from "./schema";
export const accessInvitation = pgTable(
  "access_invitation",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id")
      .notNull()
      .references(() => firm.id, { onDelete: "cascade" }),
    clientId: text("client_id"),
    kind: text("kind").notNull(),
    email: text("email").notNull(),
    role: text("role").notNull(),
    tokenHash: text("token_hash").notNull(),
    state: text("state").notNull().default("pending"),
    version: integer("version").notNull().default(1),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedBy: text("accepted_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("access_invitation_token_unique").on(t.tokenHash),
    uniqueIndex("access_invitation_pending_unique")
      .on(t.firmId, t.kind, t.email, sql`coalesce(${t.clientId}, '')`)
      .where(sql`${t.state} = 'pending'`),
    index("access_invitation_firm_idx").on(t.firmId, t.kind, t.createdAt),
    foreignKey({
      columns: [t.firmId, t.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "access_invitation_client_fk",
    }).onDelete("cascade"),
    check(
      "access_invitation_kind_check",
      sql`(${t.kind}='staff' and ${t.clientId} is null and ${t.role} in ('admin','member')) or (${t.kind}='client' and ${t.clientId} is not null and ${t.role}='contact')`,
    ),
    check(
      "access_invitation_state_check",
      sql`${t.state} in ('pending','accepted','revoked','expired')`,
    ),
  ],
);
export const clientGrant = pgTable(
  "client_access_grant",
  {
    id: text("id").primaryKey(),
    firmId: text("firm_id").notNull(),
    clientId: text("client_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    revokedAt: timestamp("revoked_at"),
    version: integer("version").notNull().default(1),
  },
  (t) => [
    foreignKey({
      columns: [t.firmId, t.clientId],
      foreignColumns: [client.firmId, client.id],
      name: "client_grant_client_fk",
    }).onDelete("cascade"),
    uniqueIndex("client_grant_user_unique").on(t.firmId, t.clientId, t.userId),
    index("client_grant_user_idx").on(t.userId, t.revokedAt),
  ],
);
