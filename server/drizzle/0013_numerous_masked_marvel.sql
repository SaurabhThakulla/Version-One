CREATE TYPE "public"."coin_transaction_type" AS ENUM('ad_reward', 'banner_purchase', 'refund', 'admin_adjustment');--> statement-breakpoint
CREATE TYPE "public"."membership_order_status" AS ENUM('pending', 'paid', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('active', 'expired', 'cancelled');--> statement-breakpoint
CREATE TABLE "ad_reward_claims" (
	"claim_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"claim_date" date NOT NULL,
	"reward_coins" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_transactions" (
	"transaction_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "coin_transaction_type" NOT NULL,
	"amount" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"reference_id" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "membership_orders" (
	"order_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" text NOT NULL,
	"status" "membership_order_status" DEFAULT 'pending' NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"provider" text,
	"provider_order_id" text,
	"provider_payment_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "membership_plans" (
	"plan_id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"price_minor" integer NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"duration_days" integer NOT NULL,
	"benefits" jsonb NOT NULL,
	"badge" text,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_banners" (
	"banner_id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"price_coins" integer NOT NULL,
	"asset_key" text,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_banners" (
	"user_banner_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"banner_id" text NOT NULL,
	"purchase_transaction_id" uuid NOT NULL,
	"acquired_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_subscriptions" (
	"subscription_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" text NOT NULL,
	"order_id" uuid NOT NULL,
	"status" "subscription_status" DEFAULT 'active' NOT NULL,
	"starts_at" timestamp NOT NULL,
	"ends_at" timestamp NOT NULL,
	"auto_renew" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_wallets" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"balance" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ad_reward_claims" ADD CONSTRAINT "ad_reward_claims_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_orders" ADD CONSTRAINT "membership_orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_orders" ADD CONSTRAINT "membership_orders_plan_id_membership_plans_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."membership_plans"("plan_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_banners" ADD CONSTRAINT "user_banners_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_banners" ADD CONSTRAINT "user_banners_banner_id_shop_banners_banner_id_fk" FOREIGN KEY ("banner_id") REFERENCES "public"."shop_banners"("banner_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_banners" ADD CONSTRAINT "user_banners_purchase_transaction_id_coin_transactions_transaction_id_fk" FOREIGN KEY ("purchase_transaction_id") REFERENCES "public"."coin_transactions"("transaction_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_plan_id_membership_plans_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."membership_plans"("plan_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_order_id_membership_orders_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."membership_orders"("order_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_wallets" ADD CONSTRAINT "user_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_reward_claims_user_idempotency_idx" ON "ad_reward_claims" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "ad_reward_claims_user_date_idx" ON "ad_reward_claims" USING btree ("user_id","claim_date");--> statement-breakpoint
CREATE UNIQUE INDEX "coin_transactions_user_idempotency_idx" ON "coin_transactions" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "coin_transactions_user_created_idx" ON "coin_transactions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "membership_orders_user_idempotency_idx" ON "membership_orders" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "membership_orders_provider_order_idx" ON "membership_orders" USING btree ("provider_order_id");--> statement-breakpoint
CREATE INDEX "membership_orders_user_created_idx" ON "membership_orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_banners_user_banner_idx" ON "user_banners" USING btree ("user_id","banner_id");--> statement-breakpoint
CREATE INDEX "user_banners_user_idx" ON "user_banners" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_subscriptions_order_idx" ON "user_subscriptions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "user_subscriptions_user_status_idx" ON "user_subscriptions" USING btree ("user_id","status");--> statement-breakpoint
INSERT INTO "membership_plans" (
	"plan_id",
	"title",
	"price_minor",
	"currency",
	"duration_days",
	"benefits",
	"badge",
	"sort_order"
) VALUES
	(
		'weekly',
		'Weekly Membership',
		3900,
		'INR',
		7,
		'["Remove all ads", "Premium workout plans", "Advanced body analytics", "Priority support", "Full web analytics", "Verification tag"]'::jsonb,
		NULL,
		1
	),
	(
		'monthly',
		'Monthly Membership',
		14000,
		'INR',
		30,
		'["All weekly benefits", "AI personalized insights", "Exclusive challenges", "Premium banners", "Early access to new features", "Full web analytics", "Verification tag"]'::jsonb,
		'Popular',
		2
	),
	(
		'yearly',
		'Yearly Membership',
		99900,
		'INR',
		365,
		'["All monthly benefits", "Best annual value", "Exclusive yearly challenges", "Premium banners", "Early access to new features", "Full web analytics", "Verification tag"]'::jsonb,
		'Best value',
		3
	);--> statement-breakpoint
INSERT INTO "shop_banners" (
	"banner_id",
	"title",
	"subtitle",
	"price_coins",
	"asset_key",
	"sort_order"
) VALUES
	('cherry-blossom', 'Cherry Blossom', 'Show your elite mindset', 500, 'cherry_blossom', 1),
	('vintage-town', 'Vintage Town', 'Show your consistency', 400, 'vintage_city', 2),
	('focus', 'Focus Banner', 'Stay focused, stay strong', 450, 'focus', 3),
	('weekly-pass', 'Weekly Pass', 'A bold banner for a focused week', 900, 'weekly_pass', 4);
