CREATE TYPE "public"."app_platform" AS ENUM('ios', 'android');--> statement-breakpoint
ALTER TYPE "public"."meal_scan_provider" ADD VALUE 'openrouter';--> statement-breakpoint
CREATE TABLE "app_version_requirements" (
	"platform" "app_platform" PRIMARY KEY NOT NULL,
	"minimum_version" text NOT NULL,
	"update_url" text,
	"message" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_text_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "membership_plans" ADD COLUMN "tier" text DEFAULT 'premium' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_text_scans" ADD CONSTRAINT "ai_text_scans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_text_scans_userid_createdat_idx" ON "ai_text_scans" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "membership_plans" ADD CONSTRAINT "membership_plans_tier_valid" CHECK ("membership_plans"."tier" in ('starter', 'premium'));
--> statement-breakpoint
-- Starter tier, sold only through Paddle (Android has no Google Play Billing
-- account available, so it cannot sell through RevenueCat like iOS does).
-- Mirrors RevenueCat's starter_monthly / starter_yearly launch packages.
-- paddle_price_id is intentionally NULL: populate it from the Paddle
-- dashboard once the matching prices are created there, do not guess.
INSERT INTO "membership_plans" (
    "plan_id",
    "title",
    "tier",
    "price_minor",
    "currency",
    "price_coins",
    "duration_days",
    "benefits",
    "badge",
    "active",
    "sort_order"
) VALUES
(
    'starter-monthly',
    'Monthly Starter',
    'starter',
    3900,
    'INR',
    0,
    30,
    '["Full app access, no locked screens", "Track workouts, meals & steps", "Offline logging, online or off", "2 AI meal scans a day"]'::jsonb,
    NULL,
    true,
    3
),
(
    'starter-yearly',
    'Yearly Starter',
    'starter',
    29900,
    'INR',
    0,
    365,
    '["Full app access, no locked screens", "Track workouts, meals & steps", "Offline logging, online or off", "2 AI meal scans a day"]'::jsonb,
    NULL,
    true,
    4
)
ON CONFLICT ("plan_id") DO UPDATE SET
    "title" = EXCLUDED."title",
    "tier" = EXCLUDED."tier",
    "price_minor" = EXCLUDED."price_minor",
    "currency" = EXCLUDED."currency",
    "price_coins" = EXCLUDED."price_coins",
    "duration_days" = EXCLUDED."duration_days",
    "benefits" = EXCLUDED."benefits",
    "badge" = EXCLUDED."badge",
    "active" = EXCLUDED."active",
    "sort_order" = EXCLUDED."sort_order",
    "updated_at" = now();
--> statement-breakpoint
-- Yearly Premium: INR 948 -> INR 799. Paddle prices are immutable, so the
-- existing paddle_price_id still points at the INR 948 price object. Null it
-- out so checkout fails closed (503) until a new INR 799 Paddle price is
-- created and its id is written back here -- charging the old amount while
-- displaying the new one would be worse than checkout being unavailable.
UPDATE "membership_plans"
SET
    "price_minor" = 79900,
    "paddle_price_id" = NULL,
    "updated_at" = now()
WHERE "plan_id" = 'yearly';