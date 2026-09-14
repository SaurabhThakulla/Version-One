-- Extended nutrient targets become per-user. user_nutrition_goals already had
-- columns for the four extended macros and cholesterol (unused: every account
-- scored against GLOBAL_DAILY_NUTRIENT_TARGETS); these add the remaining
-- micronutrients so the whole set can be edited from the Meal Log goal sheet.
--
-- Every column stays nullable, and NULL keeps its existing meaning: fall back to
-- the app-wide default. Existing rows therefore need no backfill and users who
-- never touch the new fields see exactly the targets they see today.
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "sodium" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "potassium" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "calcium" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "iron" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_a" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_c" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_d" numeric;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD COLUMN IF NOT EXISTS "vitamin_b12" numeric;
