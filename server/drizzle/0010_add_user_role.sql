CREATE TYPE "public"."user_role" AS ENUM('freemium', 'premium', 'admin');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'freemium' NOT NULL;