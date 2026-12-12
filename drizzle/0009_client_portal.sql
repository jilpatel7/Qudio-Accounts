ALTER TABLE "document_request" ADD CONSTRAINT "request_portal_scope_unique" UNIQUE("firm_id","client_id","id");
--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "version_portal_scope_unique" UNIQUE("firm_id","client_id","id");
--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_portal_scope_unique" UNIQUE("firm_id","client_id","id");
--> statement-breakpoint
CREATE TABLE "portal_notice" (
	"id" text PRIMARY KEY NOT NULL,
	"grant_id" text NOT NULL,
	"publication_id" text NOT NULL,
	"publication_version" integer NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portal_preference" (
	"grant_id" text PRIMARY KEY NOT NULL,
	"email_updates" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portal_publication" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"work_id" text,
	"request_id" text,
	"version_id" text,
	"invoice_id" text,
	"title" text NOT NULL,
	"summary" text,
	"public_status" text DEFAULT 'in_progress' NOT NULL,
	"public_date" date,
	"withdrawn_at" timestamp,
	"version" integer DEFAULT 1 NOT NULL,
	"published_by" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "portal_one_resource" CHECK (num_nonnulls("portal_publication"."work_id","portal_publication"."request_id","portal_publication"."version_id","portal_publication"."invoice_id")=1),
	CONSTRAINT "portal_status_check" CHECK ("portal_publication"."public_status" in ('in_progress','waiting_for_you','completed','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "document_upload" ADD COLUMN "portal_source" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "portal_notice" ADD CONSTRAINT "portal_notice_grant_id_client_access_grant_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."client_access_grant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_notice" ADD CONSTRAINT "portal_notice_publication_id_portal_publication_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."portal_publication"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_preference" ADD CONSTRAINT "portal_preference_grant_id_client_access_grant_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."client_access_grant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_publication_work_id_work_item_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."work_item"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_publication_request_id_document_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."document_request"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_publication_version_id_document_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."document_version"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_publication_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_publication_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_publication_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_work_scope_fk" FOREIGN KEY ("firm_id","client_id","work_id") REFERENCES "public"."work_item"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_request_scope_fk" FOREIGN KEY ("firm_id","client_id","request_id") REFERENCES "public"."document_request"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_version_scope_fk" FOREIGN KEY ("firm_id","client_id","version_id") REFERENCES "public"."document_version"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "portal_publication" ADD CONSTRAINT "portal_invoice_scope_fk" FOREIGN KEY ("firm_id","client_id","invoice_id") REFERENCES "public"."invoice"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "portal_notice_revision_unique" ON "portal_notice" USING btree ("grant_id","publication_id","publication_version");
--> statement-breakpoint
CREATE INDEX "portal_notice_grant_idx" ON "portal_notice" USING btree ("grant_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "portal_work_unique" ON "portal_publication" USING btree ("work_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "portal_request_unique" ON "portal_publication" USING btree ("request_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "portal_version_unique" ON "portal_publication" USING btree ("version_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "portal_invoice_unique" ON "portal_publication" USING btree ("invoice_id");
--> statement-breakpoint
CREATE INDEX "portal_publication_client_idx" ON "portal_publication" USING btree ("firm_id","client_id","withdrawn_at");
