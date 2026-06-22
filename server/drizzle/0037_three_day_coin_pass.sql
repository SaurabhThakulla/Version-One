-- Repurpose the dual-purpose 'weekly' plan into the single coin-only "3-Day Premium"
-- pass — the only "buy with coins" membership. Switching its currency to COIN drops it
-- from the cash membership grid (which keeps Monthly + Yearly), and the 1-Day trial is
-- retired so the coin-purchase section offers only the 3-day pass.
UPDATE "membership_plans"
SET
	"title" = '3-Day Premium',
	"price_minor" = 0,
	"currency" = 'COIN',
	"price_coins" = 300,
	"duration_days" = 3,
	"badge" = 'Pass',
	"active" = true,
	"sort_order" = 0
WHERE "plan_id" = 'weekly';
--> statement-breakpoint
UPDATE "membership_plans"
SET "active" = false
WHERE "plan_id" = 'daily';
