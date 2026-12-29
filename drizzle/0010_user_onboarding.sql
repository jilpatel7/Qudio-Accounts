CREATE TABLE "user_onboarding" (
	"user_id" text NOT NULL,
	"experience" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"tour_state" text DEFAULT 'unseen' NOT NULL,
	"checklist_hidden" boolean DEFAULT false NOT NULL,
	"visited" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_onboarding_user_id_experience_pk" PRIMARY KEY("user_id","experience"),
	CONSTRAINT "onboarding_experience_check" CHECK ("user_onboarding"."experience" in ('firm', 'employee', 'portal')),
	CONSTRAINT "onboarding_tour_state_check" CHECK ("user_onboarding"."tour_state" in ('unseen', 'skipped', 'completed'))
);
--> statement-breakpoint
ALTER TABLE "user_onboarding" ADD CONSTRAINT "user_onboarding_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;