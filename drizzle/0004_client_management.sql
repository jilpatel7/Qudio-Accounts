CREATE TABLE "client" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"request_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"pan" text,
	"gstin" text,
	"email" text,
	"phone" text,
	"address" text,
	"archived_at" timestamp,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_firm_id_id_unique" UNIQUE("firm_id","id"),
	CONSTRAINT "client_kind_check" CHECK ("client"."kind" in ('business','individual')),
	CONSTRAINT "client_version_check" CHECK ("client"."version" > 0)
);

--> statement-breakpoint
CREATE TABLE "client_contact" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"designation" text,
	"is_primary" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE TABLE "client_assignment" (
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE TABLE "client_event" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
ALTER TABLE "client" ADD CONSTRAINT "client_firm_id_firm_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."firm"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client" ADD CONSTRAINT "client_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_contact" ADD CONSTRAINT "contact_client_firm_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_assignment" ADD CONSTRAINT "assignment_client_firm_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_assignment" ADD CONSTRAINT "assignment_member_firm_fk" FOREIGN KEY ("firm_id","user_id") REFERENCES "public"."member"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_event" ADD CONSTRAINT "client_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "client_event" ADD CONSTRAINT "event_client_firm_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "client_request_unique" ON "client" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "client_firm_name_idx" ON "client" USING btree ("firm_id","name","id");
--> statement-breakpoint
CREATE INDEX "client_firm_archived_idx" ON "client" USING btree ("firm_id","archived_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "client_contact_email_unique" ON "client_contact" USING btree ("client_id","email");
--> statement-breakpoint
CREATE UNIQUE INDEX "client_contact_primary_unique" ON "client_contact" USING btree ("client_id") WHERE "client_contact"."is_primary" = true;
--> statement-breakpoint
CREATE INDEX "client_contact_firm_idx" ON "client_contact" USING btree ("firm_id","client_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "client_assignment_unique" ON "client_assignment" USING btree ("client_id","user_id");
--> statement-breakpoint
CREATE INDEX "client_assignment_user_idx" ON "client_assignment" USING btree ("firm_id","user_id");
--> statement-breakpoint
CREATE INDEX "client_event_client_date_idx" ON "client_event" USING btree ("client_id","created_at","id");