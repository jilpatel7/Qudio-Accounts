CREATE TABLE "compliance_deadline" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"work_id" text,
	"request_id" text NOT NULL,
	"title" text NOT NULL,
	"period" text NOT NULL,
	"target_date" date,
	"due_date" date NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"filed_on" date,
	"reference" text,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "deadline_status_check" CHECK ("compliance_deadline"."status" in ('pending','filed','acknowledged','not_applicable'))
);

--> statement-breakpoint
CREATE TABLE "firm_preferences" (
	"firm_id" text PRIMARY KEY NOT NULL,
	"legal_name" text,
	"address" text,
	"email" text,
	"phone" text,
	"gstin" text,
	"pan" text,
	"payment_instructions" text,
	"invoice_prefix" text DEFAULT 'INV' NOT NULL,
	"next_invoice_number" integer DEFAULT 1 NOT NULL,
	"email_reminders" boolean DEFAULT false NOT NULL,
	"in_app_reminders" boolean DEFAULT true NOT NULL,
	"reminder_days" integer DEFAULT 3 NOT NULL,
	"logo_key" text,
	"logo_type" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"request_id" text NOT NULL,
	"number" text,
	"state" text DEFAULT 'draft' NOT NULL,
	"issued_on" date NOT NULL,
	"due_date" date NOT NULL,
	"place_of_supply" text,
	"tax_mode" text DEFAULT 'none' NOT NULL,
	"lines" jsonb NOT NULL,
	"subtotal" bigint NOT NULL,
	"discount" bigint NOT NULL,
	"cgst" bigint NOT NULL,
	"sgst" bigint NOT NULL,
	"igst" bigint NOT NULL,
	"total" bigint NOT NULL,
	"notes" text,
	"seller" jsonb,
	"buyer" jsonb,
	"payment_instructions" text,
	"void_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_scope_unique" UNIQUE("firm_id","id"),
	CONSTRAINT "invoice_state_check" CHECK ("invoice"."state" in ('draft','issued','void')),
	CONSTRAINT "invoice_total_check" CHECK ("invoice"."total" between 0 and 100000000000)
);

--> statement-breakpoint
CREATE TABLE "invoice_payment" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"invoice_id" text NOT NULL,
	"request_id" text NOT NULL,
	"amount" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"method" text NOT NULL,
	"reference" text,
	"notes" text,
	"created_by" text NOT NULL,
	"reversed_at" timestamp,
	"reversal_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "payment_positive_check" CHECK ("invoice_payment"."amount">0)
);

--> statement-breakpoint
CREATE TABLE "recurring_rule" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"client_id" text NOT NULL,
	"engagement_id" text NOT NULL,
	"request_id" text NOT NULL,
	"title" text NOT NULL,
	"cadence" text NOT NULL,
	"next_date" date NOT NULL,
	"anchor_day" integer NOT NULL,
	"target_offset" integer DEFAULT 7 NOT NULL,
	"statutory_offset" integer,
	"template" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"last_error" text,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "recurrence_cadence_check" CHECK ("recurring_rule"."cadence" in ('monthly','quarterly','annual'))
);

--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "entity_kind" text;
--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "entity_id" text;
--> statement-breakpoint
ALTER TABLE "compliance_deadline" ADD CONSTRAINT "compliance_deadline_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "compliance_deadline" ADD CONSTRAINT "deadline_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "compliance_deadline" ADD CONSTRAINT "deadline_work_fk" FOREIGN KEY ("firm_id","client_id","work_id") REFERENCES "public"."work_item"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "firm_preferences" ADD CONSTRAINT "firm_preferences_firm_id_firm_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."firm"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_client_fk" FOREIGN KEY ("firm_id","client_id") REFERENCES "public"."client"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoice_payment" ADD CONSTRAINT "invoice_payment_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoice_payment" ADD CONSTRAINT "payment_invoice_fk" FOREIGN KEY ("firm_id","invoice_id") REFERENCES "public"."invoice"("firm_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recurring_rule" ADD CONSTRAINT "recurring_rule_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recurring_rule" ADD CONSTRAINT "recurrence_engagement_fk" FOREIGN KEY ("firm_id","client_id","engagement_id") REFERENCES "public"."engagement"("firm_id","client_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "deadline_request_unique" ON "compliance_deadline" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "deadline_firm_due_idx" ON "compliance_deadline" USING btree ("firm_id","due_date");
--> statement-breakpoint
CREATE INDEX "deadline_client_idx" ON "compliance_deadline" USING btree ("firm_id","client_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_request_unique" ON "invoice" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_number_unique" ON "invoice" USING btree ("firm_id","number");
--> statement-breakpoint
CREATE INDEX "invoice_due_idx" ON "invoice" USING btree ("firm_id","state","due_date");
--> statement-breakpoint
CREATE INDEX "invoice_client_idx" ON "invoice" USING btree ("firm_id","client_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "payment_request_unique" ON "invoice_payment" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "payment_invoice_idx" ON "invoice_payment" USING btree ("firm_id","invoice_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "recurrence_request_unique" ON "recurring_rule" USING btree ("firm_id","request_id");
--> statement-breakpoint
CREATE INDEX "recurrence_due_idx" ON "recurring_rule" USING btree ("active","next_date");