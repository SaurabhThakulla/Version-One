-- GPS runs and rides were removed from the app. Their tables go with them;
-- dropping a table also drops its indexes, RLS policies and foreign keys.
-- activity_start_charges is dropped first: it references gps_activities.
--
-- The rest of what drizzle-kit generated here was snapshot drift from the
-- hand-written migrations 0083-0088, all already applied, so it is left out.
-- `activity_start` stays in coin_transaction_type: Postgres cannot drop an
-- enum value in place, and past coin transactions may still carry it.
DROP TABLE IF EXISTS "activity_start_charges" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "gps_activity_splits" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "gps_activities" CASCADE;--> statement-breakpoint
DROP TYPE IF EXISTS "public"."gps_activity_type";
