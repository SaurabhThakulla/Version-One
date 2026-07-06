ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_active_at" timestamp;
--> statement-breakpoint
UPDATE "users"
SET "last_active_at" = "last_login_at"
WHERE "last_active_at" IS NULL
  AND "last_login_at" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "users_last_active_at_idx" ON "users" USING btree ("last_active_at");
