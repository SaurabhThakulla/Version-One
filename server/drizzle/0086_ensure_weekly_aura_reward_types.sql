-- 0070 added these, but production was found without them (drizzle recorded 0070
-- as applied). Every weekly Aura collect then failed on the enum insert.
-- IF NOT EXISTS makes this a no-op wherever 0070 did land.
ALTER TYPE "public"."daily_xp_reward_type" ADD VALUE IF NOT EXISTS 'weekly_meal_days';--> statement-breakpoint
ALTER TYPE "public"."daily_xp_reward_type" ADD VALUE IF NOT EXISTS 'weekly_workouts';
