CREATE TYPE "public"."daily_xp_reward_type" AS ENUM('daily_login', 'workout_session', 'meal_log');
--> statement-breakpoint
CREATE TABLE "daily_xp_rewards" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid NOT NULL,
    "reward_type" "daily_xp_reward_type" NOT NULL,
    "reward_date" date NOT NULL,
    "xp_awarded" integer DEFAULT 5 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "daily_xp_rewards_xp_awarded_positive" CHECK ("daily_xp_rewards"."xp_awarded" > 0)
);
--> statement-breakpoint
ALTER TABLE "daily_xp_rewards"
ADD CONSTRAINT "daily_xp_rewards_user_id_users_id_fk"
FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "daily_xp_rewards_user_type_date_idx"
ON "daily_xp_rewards" USING btree ("user_id","reward_type","reward_date");
--> statement-breakpoint
CREATE INDEX "daily_xp_rewards_user_date_idx"
ON "daily_xp_rewards" USING btree ("user_id","reward_date");
--> statement-breakpoint
ALTER TABLE public.daily_xp_rewards ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.daily_xp_rewards FROM anon, authenticated, PUBLIC;
