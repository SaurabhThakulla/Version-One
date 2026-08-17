-- Fixed launch pricing, matching the web pricing page.
--
--   starter-monthly   INR   39   (30 days)
--   starter-yearly    INR  299  (365 days)
--   monthly           INR   99   (30 days)   was 139
--   yearly            INR  799  (365 days)   was 899
--
-- These are the amounts actually charged. The struck-through "was" figures on
-- the pricing cards (INR 78 / 598 / 198 / 1,598) are presentation only, derived
-- in the client at MEMBERSHIP_PROMO.listPriceMultiplier -- nothing here stores a
-- list price.
--
-- paddle_price_id stays NULL on every row. It was already NULL, so checkout has
-- been resolving price ids from PADDLE_*_PRICE_ID env vars, and those still
-- point at price objects carrying the OLD amounts. assertMembershipPriceMatchesPlan()
-- compares the Paddle price against price_minor before opening a checkout and
-- fails closed on a mismatch, so from this migration until new Paddle prices
-- exist, cash checkout returns 503 rather than charging 139 for a 99 listing.
--
-- To re-enable it: create the four prices in Paddle at these amounts, then write
-- their ids into paddle_price_id (preferred) or the matching env vars.
INSERT INTO "membership_plans" (
    "plan_id", "title", "tier", "price_minor", "currency",
    "price_coins", "duration_days", "benefits", "badge", "active", "sort_order"
) VALUES
(
    'starter-monthly', 'Monthly Starter', 'starter', 3900, 'INR', 0, 30,
    '["Full app access, no locked screens", "Track workouts, meals & steps", "Offline logging, online or off", "Limited text food logs", "Limited AI meal scans"]'::jsonb,
    NULL, true, 3
),
(
    'starter-yearly', 'Yearly Starter', 'starter', 29900, 'INR', 0, 365,
    '["Full app access, no locked screens", "Track workouts, meals & steps", "Offline logging, online or off", "Limited text food logs", "Limited AI meal scans"]'::jsonb,
    NULL, true, 4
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
UPDATE "membership_plans"
SET
    "title" = 'Monthly Premium',
    "tier" = 'premium',
    "price_minor" = 9900,
    "currency" = 'INR',
    "benefits" = '["Everything in Starter", "Extended text food logs", "Extended AI meal scans", "Extended progress history", "Ad-free experience"]'::jsonb,
    "active" = true,
    "updated_at" = now()
WHERE "plan_id" = 'monthly';
--> statement-breakpoint
UPDATE "membership_plans"
SET
    "title" = 'Yearly Premium',
    "tier" = 'premium',
    "price_minor" = 79900,
    "currency" = 'INR',
    "benefits" = '["Everything in Starter", "Extended text food logs", "Extended AI meal scans", "Extended progress history", "Ad-free experience"]'::jsonb,
    "active" = true,
    "updated_at" = now()
WHERE "plan_id" = 'yearly';
