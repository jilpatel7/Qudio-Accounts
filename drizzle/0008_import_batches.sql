CREATE TABLE "client_import_batch" (
	"id" text PRIMARY KEY NOT NULL,
	"firm_id" text NOT NULL,
	"request_id" text NOT NULL,
	"checksum" text NOT NULL,
	"row_count" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
ALTER TABLE "client_import_batch" ADD CONSTRAINT "client_import_batch_firm_id_firm_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."firm"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "client_import_batch_request_unique" ON "client_import_batch" USING btree ("firm_id","request_id");