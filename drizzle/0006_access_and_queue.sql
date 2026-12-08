CREATE TABLE "access_invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text,
	"kind" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"inviter_id" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"accepted_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "access_invitation_kind_check" CHECK (("access_invitation"."kind"='staff' and "access_invitation"."client_id" is null and "access_invitation"."role" in ('admin','member')) or ("access_invitation"."kind"='client' and "access_invitation"."client_id" is not null and "access_invitation"."role"='contact')),
	CONSTRAINT "access_invitation_state_check" CHECK ("access_invitation"."state" in ('pending','accepted','revoked','expired'))
);

--> statement-breakpoint
CREATE TABLE "client_access_grant" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp,
	"version" integer DEFAULT 1 NOT NULL
);

--> statement-breakpoint
CREATE TABLE "mail_job" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"kind" text NOT NULL,
	"entity_id" text,
	"entity_version" integer,
	"payload" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp DEFAULT now() NOT NULL,
	"lease_until" timestamp,
	"lease_token" text,
	"sent_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "mail_job_state_check" CHECK ("mail_job"."state" in ('pending','processing','sent','failed','cancelled'))
);

--> statement-breakpoint
CREATE TABLE "notification" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"user_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"href" text NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
ALTER TABLE "access_invitation" ADD CONSTRAINT "access_invitation_firm_id_firm_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."firm"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "access_invitation" ADD CONSTRAINT "access_invitation_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "access_invitation" ADD CONSTRAINT "access_invitation_accepted_by_user_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "access_invitation" ADD CONSTRAINT "access_invitation_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_access_grant" ADD CONSTRAINT "client_access_grant_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_access_grant" ADD CONSTRAINT "client_grant_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "mail_job" ADD CONSTRAINT "mail_job_firm_id_firm_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."firm"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_firm_id_firm_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."firm"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "access_invitation_token_unique" ON "access_invitation" USING btree ("token_hash");
--> statement-breakpoint
CREATE UNIQUE INDEX "access_invitation_pending_unique" ON "access_invitation" USING btree ("firm_id","kind","email",coalesce("client_id", '')) WHERE "access_invitation"."state" = 'pending';
--> statement-breakpoint
CREATE INDEX "access_invitation_firm_idx" ON "access_invitation" USING btree ("firm_id","kind","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "client_grant_user_unique" ON "client_access_grant" USING btree ("firm_id","client_id","user_id");
--> statement-breakpoint
CREATE INDEX "client_grant_user_idx" ON "client_access_grant" USING btree ("user_id","revoked_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "mail_job_dedupe_unique" ON "mail_job" USING btree ("dedupe_key");
--> statement-breakpoint
CREATE INDEX "mail_job_due_idx" ON "mail_job" USING btree ("state","available_at");
--> statement-breakpoint
CREATE INDEX "mail_job_entity_idx" ON "mail_job" USING btree ("firm_id","kind","entity_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "notification_dedupe_unique" ON "notification" USING btree ("dedupe_key");
--> statement-breakpoint
CREATE INDEX "notification_user_idx" ON "notification" USING btree ("user_id","firm_id","created_at");