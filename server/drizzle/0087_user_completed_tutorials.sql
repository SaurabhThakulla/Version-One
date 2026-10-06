-- Tutorial ids the user has finished or skipped. Anything not listed is shown
-- the first time the user reaches that feature.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "completed_tutorials" jsonb DEFAULT '[]'::jsonb NOT NULL;
