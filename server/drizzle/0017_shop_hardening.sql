ALTER TABLE "ad_reward_claims"
ADD COLUMN "provider_transaction_id" text;--> statement-breakpoint

CREATE UNIQUE INDEX "ad_reward_claims_provider_transaction_idx"
ON "ad_reward_claims" USING btree ("provider_transaction_id")
WHERE "provider_transaction_id" IS NOT NULL;--> statement-breakpoint

CREATE INDEX "user_subscriptions_user_status_ends_idx"
ON "user_subscriptions" USING btree ("user_id", "status", "ends_at");--> statement-breakpoint

ALTER TABLE "user_wallets"
ADD CONSTRAINT "user_wallets_balance_nonnegative"
CHECK ("balance" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "user_wallets"
VALIDATE CONSTRAINT "user_wallets_balance_nonnegative";--> statement-breakpoint

ALTER TABLE "membership_plans"
ADD CONSTRAINT "membership_plans_price_minor_nonnegative"
CHECK ("price_minor" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "membership_plans"
VALIDATE CONSTRAINT "membership_plans_price_minor_nonnegative";--> statement-breakpoint

ALTER TABLE "membership_plans"
ADD CONSTRAINT "membership_plans_price_coins_nonnegative"
CHECK ("price_coins" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "membership_plans"
VALIDATE CONSTRAINT "membership_plans_price_coins_nonnegative";--> statement-breakpoint

ALTER TABLE "membership_plans"
ADD CONSTRAINT "membership_plans_duration_positive"
CHECK ("duration_days" > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "membership_plans"
VALIDATE CONSTRAINT "membership_plans_duration_positive";--> statement-breakpoint

ALTER TABLE "membership_plans"
ADD CONSTRAINT "membership_plans_currency_valid"
CHECK ("currency" IN ('INR', 'COIN')) NOT VALID;--> statement-breakpoint
ALTER TABLE "membership_plans"
VALIDATE CONSTRAINT "membership_plans_currency_valid";--> statement-breakpoint

ALTER TABLE "shop_banners"
ADD CONSTRAINT "shop_banners_price_positive"
CHECK ("price_coins" > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "shop_banners"
VALIDATE CONSTRAINT "shop_banners_price_positive";--> statement-breakpoint

ALTER TABLE "coin_transactions"
ADD CONSTRAINT "coin_transactions_amount_nonzero"
CHECK ("amount" <> 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "coin_transactions"
VALIDATE CONSTRAINT "coin_transactions_amount_nonzero";--> statement-breakpoint

ALTER TABLE "coin_transactions"
ADD CONSTRAINT "coin_transactions_balance_nonnegative"
CHECK ("balance_after" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "coin_transactions"
VALIDATE CONSTRAINT "coin_transactions_balance_nonnegative";--> statement-breakpoint

ALTER TABLE "ad_reward_claims"
ADD CONSTRAINT "ad_reward_claims_reward_positive"
CHECK ("reward_coins" > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "ad_reward_claims"
VALIDATE CONSTRAINT "ad_reward_claims_reward_positive";--> statement-breakpoint

ALTER TABLE "membership_orders"
ADD CONSTRAINT "membership_orders_amount_nonnegative"
CHECK ("amount_minor" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "membership_orders"
VALIDATE CONSTRAINT "membership_orders_amount_nonnegative";--> statement-breakpoint

ALTER TABLE "membership_orders"
ADD CONSTRAINT "membership_orders_currency_valid"
CHECK ("currency" IN ('INR', 'COIN')) NOT VALID;--> statement-breakpoint
ALTER TABLE "membership_orders"
VALIDATE CONSTRAINT "membership_orders_currency_valid";--> statement-breakpoint

ALTER TABLE "user_subscriptions"
ADD CONSTRAINT "user_subscriptions_dates_valid"
CHECK ("ends_at" > "starts_at") NOT VALID;--> statement-breakpoint
ALTER TABLE "user_subscriptions"
VALIDATE CONSTRAINT "user_subscriptions_dates_valid";
