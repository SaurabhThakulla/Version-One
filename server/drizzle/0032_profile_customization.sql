ALTER TYPE "public"."coin_transaction_type" ADD VALUE IF NOT EXISTS 'frame_purchase';--> statement-breakpoint
CREATE TABLE "profile_frames" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"image_url" text NOT NULL,
	"price_coins" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "profile_frames_price_coins_nonnegative" CHECK ("profile_frames"."price_coins" >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_profile" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"avatar_url" text,
	"banner_url" text,
	"active_frame_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_owned_frames" (
	"user_id" uuid NOT NULL,
	"frame_id" uuid NOT NULL,
	"purchased_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_owned_frames_user_id_frame_id_pk" PRIMARY KEY("user_id","frame_id")
);
--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_active_frame_id_profile_frames_id_fk" FOREIGN KEY ("active_frame_id") REFERENCES "public"."profile_frames"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_owned_frames" ADD CONSTRAINT "user_owned_frames_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_owned_frames" ADD CONSTRAINT "user_owned_frames_frame_id_profile_frames_id_fk" FOREIGN KEY ("frame_id") REFERENCES "public"."profile_frames"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profile_frames_active_idx" ON "profile_frames" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "user_owned_frames_user_idx" ON "user_owned_frames" USING btree ("user_id");--> statement-breakpoint
INSERT INTO "user_profile" ("user_id")
SELECT "id" FROM "users"
ON CONFLICT ("user_id") DO NOTHING;
