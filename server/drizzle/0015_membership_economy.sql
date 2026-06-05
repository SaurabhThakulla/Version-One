INSERT INTO "membership_plans" (
	"plan_id",
	"title",
	"price_minor",
	"currency",
	"price_coins",
	"duration_days",
	"benefits",
	"badge",
	"active",
	"sort_order"
) VALUES (
	'daily',
	'1-Day Premium Trial',
	0,
	'COIN',
	100,
	1,
	'["Remove standard ads for 1 day", "Premium workout plans", "Advanced analytics", "Verification tag"]'::jsonb,
	'Trial',
	true,
	0
)
ON CONFLICT ("plan_id") DO UPDATE SET
	"title" = EXCLUDED."title",
	"price_coins" = EXCLUDED."price_coins",
	"duration_days" = EXCLUDED."duration_days",
	"benefits" = EXCLUDED."benefits",
	"badge" = EXCLUDED."badge",
	"active" = EXCLUDED."active",
	"sort_order" = EXCLUDED."sort_order";--> statement-breakpoint
UPDATE "membership_plans"
SET
	"title" = '7-Day Premium Pass',
	"price_coins" = 500,
	"duration_days" = 7,
	"active" = true,
	"sort_order" = 1
WHERE "plan_id" = 'weekly';--> statement-breakpoint
UPDATE "membership_plans"
SET "active" = false
WHERE "plan_id" = 'yearly';--> statement-breakpoint
UPDATE "shop_banners"
SET "price_coins" = 400
WHERE "active" = true;
