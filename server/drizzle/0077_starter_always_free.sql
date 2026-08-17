-- Starter is no longer sold. It becomes the automatic free tier every account
-- gets (via PAYWALL_ENABLED=false + createFreeModeAccess() in
-- membership.service.ts), with a flat 1 AI meal scan / 2 text food log per day
-- allowance enforced in meal-scan.service.ts and text-food-scan.service.ts.
-- Premium remains the only plan actually sold through Paddle.
--
-- Deactivating rather than deleting: existing starter-monthly / starter-yearly
-- subscribers (people who already paid before this change) keep their
-- user_subscriptions row and access until it expires on its own -- the same
-- grandfathering pattern 0067 used for weekly-membership. New purchases of
-- either plan id are simply no longer offered.
UPDATE "membership_plans"
SET
    "active" = false,
    "updated_at" = now()
WHERE "plan_id" IN ('starter-monthly', 'starter-yearly');
