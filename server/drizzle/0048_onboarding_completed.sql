-- Onboarding completion flag used by signup/login flows.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboarding_completed" boolean;
--> statement-breakpoint
UPDATE "users" SET "onboarding_completed" = true WHERE "onboarding_completed" IS NULL;
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "onboarding_completed" SET DEFAULT false;
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "onboarding_completed" SET NOT NULL;
