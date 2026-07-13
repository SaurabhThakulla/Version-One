CREATE TYPE "public"."post_type" AS ENUM('community', 'workout');
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "post_type" "post_type" DEFAULT 'community' NOT NULL;
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "workout_session_id" uuid;
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "workout_snapshot" jsonb;
--> statement-breakpoint
ALTER TABLE "posts"
ADD CONSTRAINT "posts_workout_session_id_workout_sessions_id_fk"
FOREIGN KEY ("workout_session_id") REFERENCES "public"."workout_sessions"("workout_session_id")
ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "posts"
ADD CONSTRAINT "posts_workout_snapshot_required"
CHECK ("post_type" <> 'workout' OR "workout_snapshot" IS NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX "posts_workout_session_unique"
ON "posts" USING btree ("workout_session_id")
WHERE "workout_session_id" IS NOT NULL;
