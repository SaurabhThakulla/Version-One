ALTER TABLE "tasklogs" ADD COLUMN "xp_awarded" boolean DEFAULT false NOT NULL;--> statement-breakpoint

-- Preserve the legacy daily reward state for today's first four completions.
-- Older logs remain historical and are never used for XP reversal.
WITH ranked_today AS (
    SELECT
        "tasklog_id",
        row_number() OVER (
            PARTITION BY "user_id"
            ORDER BY "created_at", "tasklog_id"
        ) AS reward_number
    FROM "tasklogs"
    WHERE "created_at" >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
      AND "created_at" < (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date + INTERVAL '1 day'
)
UPDATE "tasklogs" AS tasklog
SET "xp_awarded" = true
FROM ranked_today
WHERE tasklog."tasklog_id" = ranked_today."tasklog_id"
  AND ranked_today.reward_number <= 4;
