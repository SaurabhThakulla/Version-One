-- Memberships: allow localized Paddle ISO currencies while keeping internal coin purchases.
ALTER TABLE "membership_plans" DROP CONSTRAINT IF EXISTS "membership_plans_currency_valid";
--> statement-breakpoint
ALTER TABLE "membership_plans" ADD CONSTRAINT "membership_plans_currency_valid" CHECK ("currency" = 'COIN' OR "currency" ~ '^[A-Z]{3}$');
--> statement-breakpoint
ALTER TABLE "membership_orders" DROP CONSTRAINT IF EXISTS "membership_orders_currency_valid";
--> statement-breakpoint
ALTER TABLE "membership_orders" ADD CONSTRAINT "membership_orders_currency_valid" CHECK ("currency" = 'COIN' OR "currency" ~ '^[A-Z]{3}$');
