CREATE TYPE "public"."meal_scan_provider" AS ENUM('gemini', 'groq');--> statement-breakpoint
CREATE TYPE "public"."meal_scan_status" AS ENUM('pending', 'success', 'failed');--> statement-breakpoint
CREATE TABLE "meal_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"image_url" text,
	"status" "meal_scan_status" DEFAULT 'pending' NOT NULL,
	"ai_provider" "meal_scan_provider" NOT NULL,
	"raw_ai_response" jsonb,
	"parsed_result" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meal_scans" ADD CONSTRAINT "meal_scans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mealscans_userid_idx" ON "meal_scans" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "mealscans_userid_createdat_idx" ON "meal_scans" USING btree ("user_id","created_at");