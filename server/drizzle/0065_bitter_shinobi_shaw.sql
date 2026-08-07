CREATE TYPE "public"."revenuecat_entitlement_status" AS ENUM('active', 'expired');--> statement-breakpoint
CREATE TABLE "revenuecat_entitlements" (
	"user_id" uuid NOT NULL,
	"entitlement_id" text NOT NULL,
	"product_id" text,
	"plan_id" text,
	"status" "revenuecat_entitlement_status" DEFAULT 'expired' NOT NULL,
	"will_renew" boolean DEFAULT false NOT NULL,
	"purchased_at" timestamp,
	"expires_at" timestamp,
	"store" text,
	"environment" text,
	"last_event_id" text NOT NULL,
	"last_event_type" text NOT NULL,
	"last_event_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "revenuecat_entitlements_user_id_entitlement_id_pk" PRIMARY KEY("user_id","entitlement_id"),
	CONSTRAINT "revenuecat_entitlements_dates_valid" CHECK ("revenuecat_entitlements"."purchased_at" is null or "revenuecat_entitlements"."expires_at" is null or "revenuecat_entitlements"."expires_at" > "revenuecat_entitlements"."purchased_at")
);
--> statement-breakpoint
CREATE TABLE "revenuecat_webhook_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"app_user_id" text,
	"event_at" timestamp NOT NULL,
	"outcome" text NOT NULL,
	"received_at" timestamp DEFAULT now() NOT NULL,
	"processed_at" timestamp,
	CONSTRAINT "revenuecat_webhook_events_outcome_valid" CHECK ("revenuecat_webhook_events"."outcome" in ('processing', 'processed', 'ignored'))
);
--> statement-breakpoint
ALTER TABLE "revenuecat_entitlements" ADD CONSTRAINT "revenuecat_entitlements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revenuecat_entitlements" ADD CONSTRAINT "revenuecat_entitlements_plan_id_membership_plans_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."membership_plans"("plan_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "revenuecat_entitlements_user_status_expires_idx" ON "revenuecat_entitlements" USING btree ("user_id","status","expires_at");--> statement-breakpoint
CREATE INDEX "revenuecat_webhook_events_received_idx" ON "revenuecat_webhook_events" USING btree ("received_at");