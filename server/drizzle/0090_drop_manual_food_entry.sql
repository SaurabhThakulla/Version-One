-- Manual food entry (food search, custom foods and recipes) was removed from
-- the app. Recipes go with their tables, and every food a user typed in by hand
-- is deleted from food_storage. Diary entries that pointed at those foods keep
-- their nutrients_snapshot; food_diary.food_id is set to NULL by its foreign
-- key, and their serving options are removed by cascade.
--
-- `user` stays in the `source` enum: Postgres cannot drop an enum value in
-- place, and nothing writes it any more.
DROP TABLE "custom_meal_items" CASCADE;--> statement-breakpoint
DROP TABLE "custom_meals" CASCADE;--> statement-breakpoint
DELETE FROM "food_storage" WHERE "source" = 'user';
