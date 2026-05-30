CREATE TABLE IF NOT EXISTS "water_hydration" (
	"hydration_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"entry_date" text NOT NULL,
	"intake_ml" integer DEFAULT 0 NOT NULL,
	"goal_ml" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'water_hydration_user_id_users_id_fk'
	) THEN
		ALTER TABLE "water_hydration"
			ADD CONSTRAINT "water_hydration_user_id_users_id_fk"
			FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
			ON DELETE cascade ON UPDATE no action;
	END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "water_hydration_user_day_idx" ON "water_hydration" USING btree ("user_id","entry_date");
