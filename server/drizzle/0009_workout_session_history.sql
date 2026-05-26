ALTER TABLE "workout_sessions" DROP CONSTRAINT "workout_sessions_split_id_workout_splits_workout_split_id_fk";
--> statement-breakpoint
ALTER TABLE "workout_sessions" ALTER COLUMN "split_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "workout_sessions" ADD COLUMN "calories_burned" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "workout_sessions" ADD COLUMN "snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "workout_sessions" ADD CONSTRAINT "workout_sessions_split_id_workout_splits_workout_split_id_fk" FOREIGN KEY ("split_id") REFERENCES "public"."workout_splits"("workout_split_id") ON DELETE set null ON UPDATE no action;