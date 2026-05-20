ALTER TABLE "streaks" DROP CONSTRAINT "streaks_task_id_tasks_task_id_fk";
--> statement-breakpoint
ALTER TABLE "streaks" ADD CONSTRAINT "streaks_task_id_tasks_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("task_id") ON DELETE cascade ON UPDATE no action;