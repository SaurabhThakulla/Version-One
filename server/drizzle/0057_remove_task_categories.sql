ALTER TABLE "tasklogs" DROP COLUMN IF EXISTS "category_id";
ALTER TABLE "tasks" DROP COLUMN IF EXISTS "category_id";
ALTER TABLE "tasks" DROP COLUMN IF EXISTS "description";
DROP TABLE IF EXISTS "category";
