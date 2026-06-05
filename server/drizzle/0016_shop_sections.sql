UPDATE "membership_plans"
SET
	"title" = 'Weekly Membership',
	"price_minor" = 3900,
	"currency" = 'INR',
	"price_coins" = 500,
	"duration_days" = 7,
	"active" = true,
	"sort_order" = 1
WHERE "plan_id" = 'weekly';--> statement-breakpoint
UPDATE "membership_plans"
SET
	"title" = 'Monthly Membership',
	"price_minor" = 13900,
	"currency" = 'INR',
	"active" = true,
	"sort_order" = 2
WHERE "plan_id" = 'monthly';--> statement-breakpoint
UPDATE "membership_plans"
SET
	"title" = 'Yearly Membership',
	"price_minor" = 89900,
	"currency" = 'INR',
	"active" = true,
	"sort_order" = 3
WHERE "plan_id" = 'yearly';
