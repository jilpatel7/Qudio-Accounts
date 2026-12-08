CREATE TABLE "engagement" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"request_id" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"cadence" text NOT NULL,
	"description" text,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "engagement_scope_unique" UNIQUE("firm_id","client_id","id"),
	CONSTRAINT "engagement_status_check" CHECK ("engagement"."status" in ('active','paused','closed')),
	CONSTRAINT "engagement_cadence_check" CHECK ("engagement"."cadence" in ('one_off','monthly','quarterly','annual')),
	CONSTRAINT "engagement_dates_check" CHECK ("engagement"."ends_on" is null or "engagement"."ends_on" >= "engagement"."starts_on")
);

--> statement-breakpoint
CREATE TABLE "work_item" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"engagement_id" text NOT NULL,
	"request_id" text NOT NULL,
	"title" text NOT NULL,
	"period" text NOT NULL,
	"target_date" date,
	"statutory_date" date,
	"priority" text DEFAULT 'normal' NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"assignee_id" text,
	"reviewer_id" text,
	"internal_notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	CONSTRAINT "work_scope_unique" UNIQUE("firm_id","client_id","id"),
	CONSTRAINT "work_status_check" CHECK ("work_item"."status" in ('todo','in_progress','blocked','in_review','completed','cancelled')),
	CONSTRAINT "work_priority_check" CHECK ("work_item"."priority" in ('low','normal','high','urgent')),
	CONSTRAINT "work_reviewer_check" CHECK ("work_item"."reviewer_id" is null or "work_item"."assignee_id" is null or "work_item"."reviewer_id" <> "work_item"."assignee_id")
);

--> statement-breakpoint
CREATE TABLE "operation_event" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"actor_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE TABLE "document_request" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"work_id" text NOT NULL,
	"request_id" text NOT NULL,
	"title" text NOT NULL,
	"instructions" text,
	"due_date" date,
	"required" boolean DEFAULT true NOT NULL,
	"minimum_files" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "request_scope_unique" UNIQUE("firm_id","client_id","work_id","id"),
	CONSTRAINT "document_request_status_check" CHECK ("document_request"."status" in ('open','closed')),
	CONSTRAINT "document_minimum_files_check" CHECK ("document_request"."minimum_files" between 1 and 20)
);

--> statement-breakpoint
CREATE TABLE "document" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"work_id" text NOT NULL,
	"request_id" text,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"latest_version" integer DEFAULT 0 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_scope_unique" UNIQUE("firm_id","client_id","work_id","id"),
	CONSTRAINT "document_kind_check" CHECK (("document"."kind" = 'support' and "document"."request_id" is not null) or ("document"."kind" = 'deliverable' and "document"."request_id" is null))
);

--> statement-breakpoint
CREATE TABLE "document_upload" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"work_id" text NOT NULL,
	"request_key" text NOT NULL,
	"request_id" text,
	"document_id" text NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"checksum" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "upload_scope_unique" UNIQUE("firm_id","client_id","work_id","id"),
	CONSTRAINT "upload_state_check" CHECK ("document_upload"."state" in ('pending','published','cleanup','deleted')),
	CONSTRAINT "upload_size_check" CHECK ("document_upload"."size" between 1 and 20971520)
);

--> statement-breakpoint
CREATE TABLE "document_version" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"work_id" text NOT NULL,
	"document_id" text NOT NULL,
	"upload_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"review_status" text DEFAULT 'pending' NOT NULL,
	"review_reason" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_review_status_check" CHECK ("document_version"."review_status" in ('pending','accepted','replacement_requested')),
	CONSTRAINT "document_review_reason_check" CHECK ("document_version"."review_status" <> 'replacement_requested' or length(trim(coalesce("document_version"."review_reason",''))) > 0)
);

--> statement-breakpoint
ALTER TABLE "engagement" ADD CONSTRAINT "engagement_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "engagement" ADD CONSTRAINT "engagement_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_engagement_fk" FOREIGN KEY ("firm_id","client_id","engagement_id") REFERENCES "public"."engagement"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "operation_event" ADD CONSTRAINT "operation_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "operation_event" ADD CONSTRAINT "operation_event_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_request" ADD CONSTRAINT "document_request_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_request" ADD CONSTRAINT "request_work_fk" FOREIGN KEY ("firm_id","client_id","work_id") REFERENCES "public"."work_item"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_work_fk" FOREIGN KEY ("firm_id","client_id","work_id") REFERENCES "public"."work_item"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_request_fk" FOREIGN KEY ("firm_id","client_id","work_id","request_id") REFERENCES "public"."document_request"("firm_id","client_id","work_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_upload" ADD CONSTRAINT "document_upload_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_upload" ADD CONSTRAINT "upload_work_fk" FOREIGN KEY ("firm_id","client_id","work_id") REFERENCES "public"."work_item"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "version_document_fk" FOREIGN KEY ("firm_id","client_id","work_id","document_id") REFERENCES "public"."document"("firm_id","client_id","work_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "version_upload_fk" FOREIGN KEY ("firm_id","client_id","work_id","upload_id") REFERENCES "public"."document_upload"("firm_id","client_id","work_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "engagement_request_unique" ON "engagement" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "engagement_client_status_idx" ON "engagement" USING btree ("firm_id","client_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX "work_request_unique" ON "work_item" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "work_client_status_idx" ON "work_item" USING btree ("firm_id","client_id","status");
--> statement-breakpoint
CREATE INDEX "work_assignee_idx" ON "work_item" USING btree ("firm_id","assignee_id","status");
--> statement-breakpoint
CREATE INDEX "work_reviewer_idx" ON "work_item" USING btree ("firm_id","reviewer_id");
--> statement-breakpoint
CREATE INDEX "work_target_idx" ON "work_item" USING btree ("firm_id","target_date");
--> statement-breakpoint
CREATE INDEX "operation_event_entity_idx" ON "operation_event" USING btree ("firm_id","entity_type","entity_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "document_request_key_unique" ON "document_request" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "document_request_work_idx" ON "document_request" USING btree ("firm_id","work_id","status");
--> statement-breakpoint
CREATE INDEX "document_work_idx" ON "document" USING btree ("firm_id","work_id");
--> statement-breakpoint
CREATE INDEX "document_request_idx" ON "document" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "upload_key_unique" ON "document_upload" USING btree ("storage_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "upload_request_key_unique" ON "document_upload" USING btree ("firm_id","request_key");
--> statement-breakpoint
CREATE INDEX "upload_state_created_idx" ON "document_upload" USING btree ("state","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "document_ordinal_unique" ON "document_version" USING btree ("document_id","ordinal");
--> statement-breakpoint
CREATE UNIQUE INDEX "version_upload_unique" ON "document_version" USING btree ("upload_id");