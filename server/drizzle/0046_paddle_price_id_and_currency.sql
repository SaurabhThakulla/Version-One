-- Membership plans: nullable Paddle price id (populate from Paddle dashboard > Catalog > Products; do not guess)
ALTER TABLE "membership_plans" ADD COLUMN IF NOT EXISTS "paddle_price_id" text;
--> statement-breakpoint
-- Coin orders: allow the real transaction currency (Paddle localized pricing -> INR, EUR, ...)
ALTER TABLE "paddle_coin_orders" DROP CONSTRAINT IF EXISTS "paddle_coin_orders_currency_valid";
--> statement-breakpoint
ALTER TABLE "paddle_coin_orders" ADD CONSTRAINT "paddle_coin_orders_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$');
