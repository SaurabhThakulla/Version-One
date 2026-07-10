ALTER TABLE "workout_sessions" ADD COLUMN "activity_date" date;
--> statement-breakpoint
UPDATE "workout_sessions"
SET "activity_date" = "finished_at"::date
WHERE "status" = 'completed' AND "activity_date" IS NULL;
--> statement-breakpoint
CREATE TABLE "user_streak_days" (
    "user_id" uuid NOT NULL,
    "streak_date" date NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "user_streak_days_user_id_streak_date_pk" PRIMARY KEY("user_id", "streak_date")
);
--> statement-breakpoint
CREATE TABLE "user_streak_stats" (
    "user_id" uuid PRIMARY KEY NOT NULL,
    "current_streak" integer DEFAULT 0 NOT NULL,
    "longest_streak" integer DEFAULT 0 NOT NULL,
    "last_qualified_date" date,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "user_streak_stats_current_nonnegative" CHECK ("user_streak_stats"."current_streak" >= 0),
    CONSTRAINT "user_streak_stats_longest_nonnegative" CHECK ("user_streak_stats"."longest_streak" >= 0)
);
--> statement-breakpoint
ALTER TABLE "user_streak_days"
ADD CONSTRAINT "user_streak_days_user_id_users_id_fk"
FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "user_streak_stats"
ADD CONSTRAINT "user_streak_stats_user_id_users_id_fk"
FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "user_streak_days_date_idx"
ON "user_streak_days" USING btree ("streak_date");
--> statement-breakpoint
CREATE INDEX "user_streak_stats_last_qualified_idx"
ON "user_streak_stats" USING btree ("last_qualified_date");
--> statement-breakpoint
INSERT INTO "user_streak_days" ("user_id", "streak_date")
SELECT DISTINCT task_activity.user_id, task_activity.activity_date
FROM (
    SELECT user_id, created_at::date AS activity_date
    FROM tasklogs
) AS task_activity
WHERE EXISTS (
    SELECT 1
    FROM workout_daily_summaries workout_activity
    WHERE workout_activity.user_id = task_activity.user_id
      AND workout_activity.summary_date = task_activity.activity_date
      AND workout_activity.total_sessions > 0
)
AND EXISTS (
    SELECT 1
    FROM food_diary food_activity
    WHERE food_activity.user_id = task_activity.user_id
      AND food_activity.diary_date = task_activity.activity_date
)
ON CONFLICT ("user_id", "streak_date") DO NOTHING;
--> statement-breakpoint
WITH numbered_days AS (
    SELECT
        user_id,
        streak_date,
        streak_date - ROW_NUMBER() OVER (
            PARTITION BY user_id ORDER BY streak_date
        )::int AS streak_group
    FROM user_streak_days
), streak_runs AS (
    SELECT
        user_id,
        COUNT(*)::int AS run_length,
        MAX(streak_date) AS run_end
    FROM numbered_days
    GROUP BY user_id, streak_group
), streak_totals AS (
    SELECT
        user_id,
        (ARRAY_AGG(run_length ORDER BY run_end DESC))[1] AS current_streak,
        MAX(run_length)::int AS longest_streak,
        MAX(run_end) AS last_qualified_date
    FROM streak_runs
    GROUP BY user_id
)
INSERT INTO user_streak_stats (
    user_id,
    current_streak,
    longest_streak,
    last_qualified_date
)
SELECT user_id, current_streak, longest_streak, last_qualified_date
FROM streak_totals
ON CONFLICT (user_id) DO UPDATE SET
    current_streak = EXCLUDED.current_streak,
    longest_streak = EXCLUDED.longest_streak,
    last_qualified_date = EXCLUDED.last_qualified_date,
    updated_at = now();
--> statement-breakpoint
ALTER TABLE public.user_streak_days ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_streak_stats ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.user_streak_days FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.user_streak_stats FROM anon, authenticated, PUBLIC;
