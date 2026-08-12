-- weekly-membership was already retired once (migration 0067: "Weekly billing
-- is retired on every purchase path"), but is active again in production with
-- no PADDLE_WEEKLY_PRICE_ID configured -- it would appear in the catalogue and
-- 503 at checkout, and it directly contradicts "only Premium is sold" from
-- migration 0077. Deactivating again, same grandfathering as before: existing
-- subscribers keep access until their period ends.
UPDATE "membership_plans"
SET
    "active" = false,
    "updated_at" = now()
WHERE "plan_id" = 'weekly-membership';
