ALTER TABLE "tasklogs" DROP CONSTRAINT "tasklogs_category_id_category_category_id_fk";
--> statement-breakpoint
ALTER TABLE "tasklogs" DROP CONSTRAINT "tasklogs_task_id_tasks_task_id_fk";
--> statement-breakpoint
ALTER TABLE "tasks" DROP CONSTRAINT "tasks_category_id_category_category_id_fk";
--> statement-breakpoint
ALTER TABLE "tasklogs" ADD CONSTRAINT "tasklogs_category_id_category_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("category_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasklogs" ADD CONSTRAINT "tasklogs_task_id_tasks_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("task_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_category_id_category_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("category_id") ON DELETE cascade ON UPDATE no action;