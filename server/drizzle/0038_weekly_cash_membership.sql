INSERT INTO "membership_plans" (
    "plan_id",
    "title",
    "price_minor",
    "currency",
    "price_coins",
    "duration_days",
    "benefits",
    "badge",
    "active",
    "sort_order"
) VALUES (
    'weekly-membership',
    'Weekly Membership',
    3900,
    'INR',
    0,
    7,
    '["Premium access for 7 days", "One purchase per calendar month", "Monthly reset on the 1st", "Remove standard ads", "Advanced analytics", "Verification tag"]'::jsonb,
    'Monthly limit',
    true,
    1
)
ON CONFLICT ("plan_id") DO UPDATE SET
    "title" = EXCLUDED."title",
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
UPDATE "membership_plans"
SET "sort_order" = 2
WHERE "plan_id" = 'monthly';
--> statement-breakpoint
UPDATE "membership_plans"
SET "sort_order" = 3
WHERE "plan_id" = 'yearly';
