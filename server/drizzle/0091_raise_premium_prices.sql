-- Premium prices raised:
--
--   monthly   INR   99  ->  INR  199   (30 days)
--   yearly    INR  799  ->  INR 1499   (365 days, ~INR 125 a month)
--
-- At INR 99, Paddle's fixed USD 0.50 per transaction took close to half of
-- every monthly payment; at INR 199 it is about a quarter, and yearly keeps the
-- clear discount over twelve monthly payments.
--
-- price_minor is only the amount shown when Paddle cannot be reached. What a
-- buyer is charged, and what the paywall shows, comes from the Paddle price
-- object (membership_plans.paddle_price_id, else PADDLE_MONTHLY_PRICE_ID /
-- PADDLE_YEARLY_PRICE_ID). The India (IN / INR) override on those existing
-- live prices was raised to the same amounts in Paddle; the USD base and every
-- other country's price were left as they were. No subscription was active on
-- either price at the time, so no existing subscriber's renewal changed.
UPDATE "membership_plans"
SET
    "price_minor" = 19900,
    "updated_at" = now()
WHERE "plan_id" = 'monthly';
--> statement-breakpoint
UPDATE "membership_plans"
SET
    "price_minor" = 149900,
    "updated_at" = now()
WHERE "plan_id" = 'yearly';
