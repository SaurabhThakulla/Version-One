CREATE TYPE "public"."access_override_environment" AS ENUM('SANDBOX', 'PRODUCTION');--> statement-breakpoint
CREATE TYPE "public"."free_access_grant_source" AS ENUM('access_code', 'admin_override');--> statement-breakpoint
CREATE TYPE "public"."free_access_tier" AS ENUM('starter', 'premium');--> statement-breakpoint
CREATE TABLE "free_access_code_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"environment" "access_override_environment" NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "free_access_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"code_prefix" text NOT NULL,
	"tier" "free_access_tier" NOT NULL,
	"environment" "access_override_environment" NOT NULL,
	"expires_at" timestamp with time zone,
	"max_uses" integer,
	"used_count" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"disabled_at" timestamp with time zone,
	"disabled_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "free_access_codes_max_uses_positive" CHECK ("free_access_codes"."max_uses" is null or "free_access_codes"."max_uses" > 0),
	CONSTRAINT "free_access_codes_used_count_valid" CHECK ("free_access_codes"."used_count" >= 0 and ("free_access_codes"."max_uses" is null or "free_access_codes"."used_count" <= "free_access_codes"."max_uses")),
	CONSTRAINT "free_access_codes_expiry_after_creation" CHECK ("free_access_codes"."expires_at" is null or "free_access_codes"."expires_at" > "free_access_codes"."created_at")
);
--> statement-breakpoint
CREATE TABLE "free_access_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tier" "free_access_tier" NOT NULL,
	"environment" "access_override_environment" NOT NULL,
	"source" "free_access_grant_source" NOT NULL,
	"source_code_id" uuid,
	"source_redemption_id" uuid,
	"granted_by_user_id" uuid,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by_user_id" uuid,
	"revocation_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "free_access_grants_dates_valid" CHECK (("free_access_grants"."expires_at" is null or "free_access_grants"."expires_at" > "free_access_grants"."starts_at") and ("free_access_grants"."revoked_at" is null or "free_access_grants"."revoked_at" >= "free_access_grants"."starts_at")),
	CONSTRAINT "free_access_grants_revocation_state_valid" CHECK ("free_access_grants"."active" or "free_access_grants"."revoked_at" is not null),
	CONSTRAINT "free_access_grants_source_valid" CHECK (("free_access_grants"."source" = 'access_code' and "free_access_grants"."source_code_id" is not null and "free_access_grants"."source_redemption_id" is not null) or ("free_access_grants"."source" = 'admin_override' and "free_access_grants"."source_code_id" is null and "free_access_grants"."source_redemption_id" is null))
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "subscription_status" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "entitlement_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "subscription_store" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "subscription_product_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "revenuecat_original_app_user_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_revenuecat_event_at" timestamp;--> statement-breakpoint
ALTER TABLE "revenuecat_entitlements" ADD COLUMN "subscription_status" text DEFAULT 'expired' NOT NULL;--> statement-breakpoint
ALTER TABLE "revenuecat_entitlements" ADD COLUMN "original_app_user_id" text;--> statement-breakpoint
ALTER TABLE "free_access_code_redemptions" ADD CONSTRAINT "free_access_code_redemptions_code_id_free_access_codes_id_fk" FOREIGN KEY ("code_id") REFERENCES "public"."free_access_codes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_code_redemptions" ADD CONSTRAINT "free_access_code_redemptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_codes" ADD CONSTRAINT "free_access_codes_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_codes" ADD CONSTRAINT "free_access_codes_disabled_by_user_id_users_id_fk" FOREIGN KEY ("disabled_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_grants" ADD CONSTRAINT "free_access_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_grants" ADD CONSTRAINT "free_access_grants_source_code_id_free_access_codes_id_fk" FOREIGN KEY ("source_code_id") REFERENCES "public"."free_access_codes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_grants" ADD CONSTRAINT "free_access_grants_source_redemption_id_free_access_code_redemptions_id_fk" FOREIGN KEY ("source_redemption_id") REFERENCES "public"."free_access_code_redemptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_grants" ADD CONSTRAINT "free_access_grants_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "free_access_grants" ADD CONSTRAINT "free_access_grants_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "free_access_redemptions_code_user_unique" ON "free_access_code_redemptions" USING btree ("code_id","user_id");--> statement-breakpoint
CREATE INDEX "free_access_redemptions_user_redeemed_idx" ON "free_access_code_redemptions" USING btree ("user_id","redeemed_at");--> statement-breakpoint
CREATE INDEX "free_access_redemptions_code_redeemed_idx" ON "free_access_code_redemptions" USING btree ("code_id","redeemed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "free_access_codes_environment_hash_unique" ON "free_access_codes" USING btree ("environment","code_hash");--> statement-breakpoint
CREATE INDEX "free_access_codes_environment_active_expires_idx" ON "free_access_codes" USING btree ("environment","active","expires_at");--> statement-breakpoint
CREATE INDEX "free_access_codes_created_at_idx" ON "free_access_codes" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "free_access_grants_redemption_unique" ON "free_access_grants" USING btree ("source_redemption_id") WHERE "free_access_grants"."source_redemption_id" is not null;--> statement-breakpoint
CREATE INDEX "free_access_grants_user_active_expires_idx" ON "free_access_grants" USING btree ("user_id","environment","active","expires_at");--> statement-breakpoint
CREATE INDEX "free_access_grants_code_idx" ON "free_access_grants" USING btree ("source_code_id");--> statement-breakpoint
CREATE INDEX "free_access_grants_created_at_idx" ON "free_access_grants" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "users_membership_tier_idx" ON "users" USING btree ("membership_tier");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_subscription_status_valid" CHECK ("users"."subscription_status" in ('none', 'active', 'cancelled', 'grace_period', 'billing_issue', 'account_hold', 'paused', 'expired', 'refunded', 'revoked'));--> statement-breakpoint
ALTER TABLE "revenuecat_entitlements" ADD CONSTRAINT "revenuecat_entitlements_subscription_status_valid" CHECK ("revenuecat_entitlements"."subscription_status" in ('active', 'cancelled', 'grace_period', 'billing_issue', 'account_hold', 'paused', 'expired', 'refunded', 'revoked'));