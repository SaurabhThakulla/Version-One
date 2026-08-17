-- Recurring Paddle subscriptions.
--
-- Until now every membership was a one-time pass: checkout created a
-- membership_orders row, the transaction.completed webhook found that row by
-- provider_order_id and credited it. A renewal has a brand new transaction id
-- and no pre-created order, so it matched nothing and 404'd -- Paddle would take
-- the renewal payment and the buyer would get no additional access.
--
-- paddle_subscription_id ties the recurring series together:
--   * on membership_orders, so each renewal's order can be traced to the
--     subscription that produced it;
--   * on user_subscriptions, so subscription.canceled / paused events can find
--     the access rows they refer to.
--
-- Both are nullable: every row that predates this migration was a one-time
-- purchase with no subscription behind it, and coin-purchased passes still are.
ALTER TABLE "membership_orders"
    ADD COLUMN IF NOT EXISTS "paddle_subscription_id" text;
--> statement-breakpoint
ALTER TABLE "user_subscriptions"
    ADD COLUMN IF NOT EXISTS "paddle_subscription_id" text;
--> statement-breakpoint
-- Renewal crediting looks orders up by subscription id, and cancellation looks
-- up access rows the same way. Not unique: one subscription legitimately has
-- many orders and many stacked access periods.
CREATE INDEX IF NOT EXISTS "membership_orders_paddle_subscription_idx"
    ON "membership_orders" ("paddle_subscription_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_subscriptions_paddle_subscription_idx"
    ON "user_subscriptions" ("paddle_subscription_id");
