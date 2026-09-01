-- The per-activity coin toll for freemium accounts.
--
-- `activity_start` joins the coin ledger's transaction types, and
-- `activity_start_charges` records what each of those debits bought. The two are
-- written in one transaction by charge_activity_start: a debit with no charge
-- row would take coins for nothing, and a charge row with no debit would be free.
--
-- RLS is not set here on purpose. Migration 0081 installed an event trigger that
-- locks down every table created from now on, so this one is server-only from
-- the moment it exists.

ALTER TYPE "public"."coin_transaction_type" ADD VALUE IF NOT EXISTS 'activity_start';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "activity_start_charges" (
	"charge_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"activity_type" "gps_activity_type" NOT NULL,
	"coins_spent" integer NOT NULL,
	"transaction_id" uuid NOT NULL,
	"activity_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_start_charges_coins_positive" CHECK ("activity_start_charges"."coins_spent" > 0)
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "activity_start_charges" ADD CONSTRAINT "activity_start_charges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "activity_start_charges" ADD CONSTRAINT "activity_start_charges_transaction_id_coin_transactions_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."coin_transactions"("transaction_id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "activity_start_charges" ADD CONSTRAINT "activity_start_charges_activity_id_gps_activities_gps_activity_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."gps_activities"("gps_activity_id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "activity_start_charges_user_created_idx" ON "activity_start_charges" USING btree ("user_id","created_at");
