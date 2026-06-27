ALTER TABLE "exercise_catalog"
ADD COLUMN IF NOT EXISTS "description" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "exercise_catalog"
ADD COLUMN IF NOT EXISTS "instructions" jsonb DEFAULT '[]'::jsonb NOT NULL;
