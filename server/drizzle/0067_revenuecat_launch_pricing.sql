-- Align the Paddle/cash membership plans with the RevenueCat launch pricing.
--
-- Premium is INR 99 per month, or INR 948 per year (INR 79 per month billed
-- annually). The shop grants Premium for any membership plan and has no tier
-- column, so there is deliberately no Starter row here: Starter is sold only
-- through RevenueCat.
--
-- price_minor only records the order amount and the displayed price. The amount
-- actually charged comes from the Paddle price ID, so the matching Paddle
-- prices must be updated in the Paddle dashboard as well.
UPDATE "membership_plans"
SET
    "title" = 'Monthly Premium',
    "price_minor" = 9900,
    "currency" = 'INR',
    "badge" = 'Popular',
    "active" = true,
    "sort_order" = 1,
    "updated_at" = now()
WHERE "plan_id" = 'monthly';
--> statement-breakpoint
-- Re-enabled: 0015 deactivated the yearly plan, but annual billing is part of
-- the launch pricing.
UPDATE "membership_plans"
SET
    "title" = 'Yearly Premium',
    "price_minor" = 94800,
    "currency" = 'INR',
    "badge" = 'Best value',
    "active" = true,
    "sort_order" = 2,
    "updated_at" = now()
WHERE "plan_id" = 'yearly';
--> statement-breakpoint
-- Weekly billing is retired on every purchase path. The row stays so
-- user_subscriptions and revenuecat_entitlements keep their foreign key, and so
-- existing weekly members are still honoured until their period ends.
UPDATE "membership_plans"
SET
    "active" = false,
    "updated_at" = now()
WHERE "plan_id" = 'weekly-membership';
