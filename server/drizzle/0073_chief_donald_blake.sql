ALTER TABLE "users" ADD COLUMN "paywall_exempt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Grandfather every account that exists at the moment the paywall is switched
-- on. These users signed up while access was free (PAYWALL_ENABLED=false) and
-- keep exactly the access they have -- role, membership_tier and any live
-- subscription are all left untouched.
--
-- The column default is false, so every account created after this migration
-- hits the paywall and must buy Starter or Premium, each of which expires on
-- its own user_subscriptions.ends_at.
--
-- This runs as one statement with no WHERE clause on purpose: "already there"
-- means "row exists now", and gating on created_at would leave a race window
-- for anyone signing up mid-deploy.
UPDATE "users" SET "paywall_exempt" = true;
