ALTER TYPE "public"."coin_transaction_type" ADD VALUE 'membership_purchase' BEFORE 'refund';--> statement-breakpoint
ALTER TABLE "membership_plans" ADD COLUMN "price_coins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "membership_plans"
SET "price_coins" = CASE "plan_id"
	WHEN 'weekly' THEN 390
	WHEN 'monthly' THEN 1400
	WHEN 'yearly' THEN 9990
	ELSE 0
END;
