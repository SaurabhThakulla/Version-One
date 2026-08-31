-- GPS activities: runs and rides recorded on the device and uploaded once, when
-- the user finishes. A live activity is never represented here -- it lives in the
-- client's SQLite database until completion -- so there is no status column and
-- no partial rows to clean up.
--
-- NOTE: the statements re-stating user_nutrition_goals / *_paddle_subscription_id
-- at the end of this file are snapshot catch-up, not new work. Migrations 0076
-- and 0079 added those by hand without regenerating the drizzle snapshot, so
-- drizzle-kit believed they were still missing and emitted them again here. They
-- are guarded with IF NOT EXISTS and are no-ops on every database that has run
-- 0076 and 0079; the accompanying snapshot is what actually fixes the drift.
DO $$ BEGIN
    CREATE TYPE "public"."gps_activity_type" AS ENUM('run', 'ride');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gps_activities" (
	"gps_activity_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "gps_activity_type" NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"client_mutation_id" text NOT NULL,
	"started_at" timestamp NOT NULL,
	"ended_at" timestamp NOT NULL,
	"elapsed_seconds" integer DEFAULT 0 NOT NULL,
	"moving_seconds" integer DEFAULT 0 NOT NULL,
	"distance_meters" numeric(12, 2) DEFAULT '0' NOT NULL,
	"calories" numeric(10, 2) DEFAULT '0' NOT NULL,
	"average_speed" numeric(8, 3) DEFAULT '0' NOT NULL,
	"max_speed" numeric(8, 3) DEFAULT '0' NOT NULL,
	"elevation_gain_meters" numeric(8, 1),
	"elevation_loss_meters" numeric(8, 1),
	"start_latitude" numeric(9, 6),
	"start_longitude" numeric(9, 6),
	"end_latitude" numeric(9, 6),
	"end_longitude" numeric(9, 6),
	"route_polyline" text DEFAULT '' NOT NULL,
	"route_point_count" integer DEFAULT 0 NOT NULL,
	"sample_count" integer DEFAULT 0 NOT NULL,
	"bounds_min_latitude" numeric(9, 6),
	"bounds_min_longitude" numeric(9, 6),
	"bounds_max_latitude" numeric(9, 6),
	"bounds_max_longitude" numeric(9, 6),
	"metadata" jsonb,
	"activity_date" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gps_activity_splits" (
	"gps_activity_split_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gps_activity_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"split_index" integer NOT NULL,
	"distance_meters" numeric(10, 2) DEFAULT '0' NOT NULL,
	"moving_seconds" integer DEFAULT 0 NOT NULL,
	"elevation_gain_meters" numeric(8, 1),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "gps_activities" ADD CONSTRAINT "gps_activities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "gps_activity_splits" ADD CONSTRAINT "gps_activity_splits_gps_activity_id_gps_activities_gps_activity_id_fk" FOREIGN KEY ("gps_activity_id") REFERENCES "public"."gps_activities"("gps_activity_id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "gps_activity_splits" ADD CONSTRAINT "gps_activity_splits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "gps_activities_user_mutation_unique" ON "gps_activities" USING btree ("user_id","client_mutation_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gps_activities_user_started_idx" ON "gps_activities" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gps_activities_user_type_idx" ON "gps_activities" USING btree ("user_id","type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gps_activities_user_date_idx" ON "gps_activities" USING btree ("user_id","activity_date");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "gps_activity_splits_activity_index_unique" ON "gps_activity_splits" USING btree ("gps_activity_id","split_index");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gps_activity_splits_user_idx" ON "gps_activity_splits" USING btree ("user_id");--> statement-breakpoint
-- Same lockdown every other user-owned table gets (0045, 0053, 0054, 0055, 0064,
-- 0069). Supabase publishes public tables to the anon/authenticated roles through
-- PostgREST, and these two hold precise location histories -- exactly the rows
-- that must never be reachable with a project anon key. The application connects
-- as the table owner and bypasses RLS, so no server query changes.
ALTER TABLE public.gps_activities ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.gps_activity_splits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.gps_activities FROM anon, authenticated, PUBLIC;--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.gps_activity_splits FROM anon, authenticated, PUBLIC;--> statement-breakpoint
-- Snapshot catch-up for 0076 and 0079. No-ops where those already ran.
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "sodium" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "potassium" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "calcium" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "iron" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_a" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_c" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_d" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_b12" numeric;--> statement-breakpoint
ALTER TABLE "membership_orders" ADD COLUMN IF NOT EXISTS "paddle_subscription_id" text;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "paddle_subscription_id" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "membership_orders_paddle_subscription_idx" ON "membership_orders" USING btree ("paddle_subscription_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_subscriptions_paddle_subscription_idx" ON "user_subscriptions" USING btree ("paddle_subscription_id");
