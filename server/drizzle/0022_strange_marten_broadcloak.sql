CREATE TYPE "public"."workout_session_status" AS ENUM('active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TABLE "exercise_catalog" (
	"exercise_catalog_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"equipment" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exercise_muscle_targets" (
	"exercise_muscle_target_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exercise_id" uuid NOT NULL,
	"muscle_group_id" uuid NOT NULL,
	"percentage" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "muscle_groups" (
	"muscle_group_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"parent_slug" text,
	"level" text DEFAULT 'group' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workout_daily_summaries" (
	"workout_daily_summary_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"summary_date" date NOT NULL,
	"total_sessions" integer DEFAULT 0 NOT NULL,
	"total_duration_minutes" integer DEFAULT 0 NOT NULL,
	"total_calories_burned" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total_sets" integer DEFAULT 0 NOT NULL,
	"total_reps" integer DEFAULT 0 NOT NULL,
	"total_volume" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workout_muscle_impacts" (
	"workout_muscle_impact_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"muscle_group_id" uuid NOT NULL,
	"muscle_name_snapshot" text NOT NULL,
	"sets" numeric(8, 2) DEFAULT '0' NOT NULL,
	"reps" numeric(8, 2) DEFAULT '0' NOT NULL,
	"volume" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workout_session_exercises" (
	"workout_session_exercise_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"exercise_catalog_id" uuid,
	"workout_exercise_id" uuid,
	"name_snapshot" text NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workout_session_sets" (
	"workout_session_set_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_exercise_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"set_number" integer NOT NULL,
	"reps" integer NOT NULL,
	"weight" numeric(8, 2) DEFAULT '0' NOT NULL,
	"is_completed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workout_sessions" ALTER COLUMN "status" SET DEFAULT 'active'::"public"."workout_session_status";--> statement-breakpoint
ALTER TABLE "workout_sessions" ALTER COLUMN "status" SET DATA TYPE "public"."workout_session_status" USING "status"::"public"."workout_session_status";--> statement-breakpoint
ALTER TABLE "workout_sessions" ALTER COLUMN "calories_burned" SET DATA TYPE numeric(10, 2);--> statement-breakpoint
ALTER TABLE "workout_sessions" ALTER COLUMN "calories_burned" SET DEFAULT '0';--> statement-breakpoint
ALTER TABLE "workout_sets" ALTER COLUMN "weight" SET DATA TYPE numeric(8, 2);--> statement-breakpoint
ALTER TABLE "workout_sets" ALTER COLUMN "weight" SET DEFAULT '0';--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD COLUMN "exercise_catalog_id" uuid;--> statement-breakpoint
ALTER TABLE "exercise_catalog" ADD CONSTRAINT "exercise_catalog_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exercise_muscle_targets" ADD CONSTRAINT "exercise_muscle_targets_exercise_id_exercise_catalog_exercise_catalog_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercise_catalog"("exercise_catalog_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exercise_muscle_targets" ADD CONSTRAINT "exercise_muscle_targets_muscle_group_id_muscle_groups_muscle_group_id_fk" FOREIGN KEY ("muscle_group_id") REFERENCES "public"."muscle_groups"("muscle_group_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_daily_summaries" ADD CONSTRAINT "workout_daily_summaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_muscle_impacts" ADD CONSTRAINT "workout_muscle_impacts_session_id_workout_sessions_workout_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."workout_sessions"("workout_session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_muscle_impacts" ADD CONSTRAINT "workout_muscle_impacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_muscle_impacts" ADD CONSTRAINT "workout_muscle_impacts_muscle_group_id_muscle_groups_muscle_group_id_fk" FOREIGN KEY ("muscle_group_id") REFERENCES "public"."muscle_groups"("muscle_group_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_exercises" ADD CONSTRAINT "workout_session_exercises_session_id_workout_sessions_workout_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."workout_sessions"("workout_session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_exercises" ADD CONSTRAINT "workout_session_exercises_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_exercises" ADD CONSTRAINT "workout_session_exercises_exercise_catalog_id_exercise_catalog_exercise_catalog_id_fk" FOREIGN KEY ("exercise_catalog_id") REFERENCES "public"."exercise_catalog"("exercise_catalog_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_exercises" ADD CONSTRAINT "workout_session_exercises_workout_exercise_id_workout_exercises_workout_exercise_id_fk" FOREIGN KEY ("workout_exercise_id") REFERENCES "public"."workout_exercises"("workout_exercise_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_sets" ADD CONSTRAINT "workout_session_sets_session_exercise_id_workout_session_exercises_workout_session_exercise_id_fk" FOREIGN KEY ("session_exercise_id") REFERENCES "public"."workout_session_exercises"("workout_session_exercise_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_sets" ADD CONSTRAINT "workout_session_sets_session_id_workout_sessions_workout_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."workout_sessions"("workout_session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_session_sets" ADD CONSTRAINT "workout_session_sets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "exercise_catalog_slug_unique" ON "exercise_catalog" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "exercise_catalog_name_idx" ON "exercise_catalog" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "exercise_muscle_targets_unique" ON "exercise_muscle_targets" USING btree ("exercise_id","muscle_group_id");--> statement-breakpoint
CREATE INDEX "exercise_muscle_targets_exercise_idx" ON "exercise_muscle_targets" USING btree ("exercise_id");--> statement-breakpoint
CREATE INDEX "exercise_muscle_targets_muscle_idx" ON "exercise_muscle_targets" USING btree ("muscle_group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "muscle_groups_slug_unique" ON "muscle_groups" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "muscle_groups_parent_slug_idx" ON "muscle_groups" USING btree ("parent_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "workout_daily_summaries_user_date_unique" ON "workout_daily_summaries" USING btree ("user_id","summary_date");--> statement-breakpoint
CREATE INDEX "workout_daily_summaries_user_idx" ON "workout_daily_summaries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "workout_daily_summaries_date_idx" ON "workout_daily_summaries" USING btree ("summary_date");--> statement-breakpoint
CREATE UNIQUE INDEX "workout_muscle_impacts_session_muscle_unique" ON "workout_muscle_impacts" USING btree ("session_id","muscle_group_id");--> statement-breakpoint
CREATE INDEX "workout_muscle_impacts_user_idx" ON "workout_muscle_impacts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "workout_muscle_impacts_session_idx" ON "workout_muscle_impacts" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "workout_muscle_impacts_muscle_idx" ON "workout_muscle_impacts" USING btree ("muscle_group_id");--> statement-breakpoint
CREATE INDEX "workout_session_exercises_session_idx" ON "workout_session_exercises" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "workout_session_exercises_user_idx" ON "workout_session_exercises" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "workout_session_sets_session_idx" ON "workout_session_sets" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "workout_session_sets_session_exercise_idx" ON "workout_session_sets" USING btree ("session_exercise_id");--> statement-breakpoint
CREATE INDEX "workout_session_sets_user_idx" ON "workout_session_sets" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD CONSTRAINT "workout_exercises_exercise_catalog_id_exercise_catalog_exercise_catalog_id_fk" FOREIGN KEY ("exercise_catalog_id") REFERENCES "public"."exercise_catalog"("exercise_catalog_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_sets" DROP COLUMN "completed";