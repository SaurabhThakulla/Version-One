CREATE TYPE "public"."ai_usage_feature" AS ENUM('meal_scan', 'text_scan', 'barcode_scan');--> statement-breakpoint
ALTER TYPE "public"."coin_transaction_type" ADD VALUE IF NOT EXISTS 'scan_unlock';--> statement-breakpoint
CREATE TABLE "ai_usage_unlocks" (
	"unlock_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"feature" "ai_usage_feature" NOT NULL,
	"day_key" date NOT NULL,
	"coins_spent" integer NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_unlocks_coins_positive" CHECK ("ai_usage_unlocks"."coins_spent" > 0)
);
--> statement-breakpoint
CREATE TABLE "barcode_lookups" (
	"lookup_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"barcode" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_usage_unlocks" ADD CONSTRAINT "ai_usage_unlocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_unlocks" ADD CONSTRAINT "ai_usage_unlocks_transaction_id_coin_transactions_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."coin_transactions"("transaction_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barcode_lookups" ADD CONSTRAINT "barcode_lookups_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_usage_unlocks_user_day_feature_idx" ON "ai_usage_unlocks" USING btree ("user_id","day_key","feature");--> statement-breakpoint
CREATE INDEX "barcode_lookups_user_created_idx" ON "barcode_lookups" USING btree ("user_id","created_at");