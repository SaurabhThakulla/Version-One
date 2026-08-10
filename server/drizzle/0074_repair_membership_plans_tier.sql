-- Repair for migration 0072.
--
-- 0072 is recorded as applied in drizzle.__drizzle_migrations, but only part of
-- it ever ran against production. Present: the app_platform type, the
-- 'openrouter' meal_scan_provider value, app_version_requirements,
-- ai_text_scans with its FK and index. Missing: every membership_plans
-- statement -- the tier column, its check constraint, the Starter rows and the
-- yearly reprice.
--
-- Drizzle will never re-run 0072, so the parts the application depends on are
-- reapplied here. Every statement is idempotent, so on a database where 0072
-- ran in full this migration is a no-op.
--
-- Without the tier column the current code cannot serve a single paywalled
-- request: selectActiveLegacySubscription() joins membership_plans and selects
-- tier, and it sits on the access-resolution path behind requirePaidAccess.
--
-- Deliberately NOT reapplied here: 0072's Starter plan inserts and its yearly
-- reprice to INR 799. Production pricing has diverged from migration history
-- (monthly and yearly are both above anything a migration set), so introducing
-- products and changing live prices is a product decision, not a schema repair.
-- Defaulting every existing plan to 'premium' preserves exactly the behaviour
-- these rows have today, where any legacy membership was assumed to be Premium.
ALTER TABLE "membership_plans" ADD COLUMN IF NOT EXISTS "tier" text DEFAULT 'premium' NOT NULL;--> statement-breakpoint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'membership_plans_tier_valid'
    ) THEN
        ALTER TABLE "membership_plans"
            ADD CONSTRAINT "membership_plans_tier_valid"
            CHECK ("membership_plans"."tier" in ('starter', 'premium'));
    END IF;
END $$;
