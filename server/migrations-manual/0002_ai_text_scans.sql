-- Counter table for the text food scan daily limit (freemium 2 / premium 5).
-- Kept separate from meal_scans so text and photo scans have independent quotas.
--
-- Run this by hand in the target database (pgAdmin / Supabase SQL editor).
-- IF NOT EXISTS makes it safe to run more than once.

-- created_at is timestamptz so the daily-count window is correct regardless of
-- the database session timezone.
CREATE TABLE IF NOT EXISTS "ai_text_scans" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid NOT NULL,
    "created_at" timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT "ai_text_scans_user_id_users_id_fk"
        FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS "ai_text_scans_userid_createdat_idx"
    ON "ai_text_scans" ("user_id", "created_at");
