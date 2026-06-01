CREATE TYPE "public"."food_category" AS ENUM('fruits', 'vegetables', 'meat', 'dairy', 'grains', 'beverages', 'snacks', 'sweets', 'fast_food', 'other');--> statement-breakpoint
CREATE TYPE "public"."meal_type" AS ENUM('breakfast', 'lunch', 'dinner', 'snack');--> statement-breakpoint
CREATE TYPE "public"."serving_unit" AS ENUM('g', 'kg', 'oz', 'lb', 'ml', 'l', 'fl_oz', 'cup', 'tbsp', 'tsp', 'piece', 'slice', 'serving', 'scoop', 'packet');--> statement-breakpoint
CREATE TYPE "public"."source" AS ENUM('admin', 'user');--> statement-breakpoint
CREATE TYPE "public"."food_status" AS ENUM('verified', 'rejected', 'pending');--> statement-breakpoint
CREATE TYPE "public"."food_visibility" AS ENUM('private', 'public');--> statement-breakpoint
CREATE TABLE "food_storage" (
	"food_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"food_name" text NOT NULL,
	"brand_name" text,
	"img_url" text,
	"barcode" text,
	"food_category" "food_category" DEFAULT 'other',
	"source" "source" DEFAULT 'admin' NOT NULL,
	"verification" "food_status" DEFAULT 'pending' NOT NULL,
	"created_by" uuid NOT NULL,
	"visibility" "food_visibility" DEFAULT 'private' NOT NULL,
	"nutrients" jsonb NOT NULL,
	"serving_unit" "serving_unit" DEFAULT 'g' NOT NULL,
	"serving_size" numeric NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "food_storage_barcode_unique" UNIQUE("barcode")
);
--> statement-breakpoint
CREATE TABLE "custom_meal_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meal_id" uuid NOT NULL,
	"food_id" uuid NOT NULL,
	"quantity" numeric NOT NULL,
	"unit" "serving_unit" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_meals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "food_diary" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"food_id" uuid,
	"meal_type" "meal_type" NOT NULL,
	"diary_date" date NOT NULL,
	"quantity" numeric NOT NULL,
	"unit" "serving_unit" NOT NULL,
	"calories" numeric NOT NULL,
	"protein" numeric NOT NULL,
	"carbs" numeric NOT NULL,
	"fat" numeric NOT NULL,
	"nutrients_snapshot" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_nutrition_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"calories" numeric NOT NULL,
	"protein" numeric NOT NULL,
	"carbs" numeric NOT NULL,
	"fat" numeric NOT NULL,
	"fiber" numeric,
	"sugar" numeric,
	"effective_date" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "food_storage" ADD CONSTRAINT "food_storage_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_meal_items" ADD CONSTRAINT "custom_meal_items_meal_id_custom_meals_id_fk" FOREIGN KEY ("meal_id") REFERENCES "public"."custom_meals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_meal_items" ADD CONSTRAINT "custom_meal_items_food_id_food_storage_food_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."food_storage"("food_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_meals" ADD CONSTRAINT "custom_meals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_diary" ADD CONSTRAINT "food_diary_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_diary" ADD CONSTRAINT "food_diary_food_id_food_storage_food_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."food_storage"("food_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_nutrition_goals" ADD CONSTRAINT "user_nutrition_goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foodstorage_name_category_idx" ON "food_storage" USING btree ("food_name","food_category");--> statement-breakpoint
CREATE INDEX "foodstorage_barcode_idx" ON "food_storage" USING btree ("barcode");--> statement-breakpoint
CREATE INDEX "foodstorage_createdby_idx" ON "food_storage" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "foodstorage_visibility_verification_idx" ON "food_storage" USING btree ("visibility","verification");--> statement-breakpoint
CREATE INDEX "custommealitems_mealid_idx" ON "custom_meal_items" USING btree ("meal_id");--> statement-breakpoint
CREATE INDEX "custommeal_userid_idx" ON "custom_meals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "fooddiary_userid_diarydate_idx" ON "food_diary" USING btree ("user_id","diary_date");--> statement-breakpoint
CREATE INDEX "fooddiary_userid_mealtype_idx" ON "food_diary" USING btree ("user_id","meal_type");--> statement-breakpoint
CREATE INDEX "fooddiary_foodid_idx" ON "food_diary" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "fooddiary_userid_diarydate_mealtype_idx" ON "food_diary" USING btree ("user_id","diary_date","meal_type");--> statement-breakpoint
CREATE INDEX "nutritiongoals_userid_idx" ON "user_nutrition_goals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "nutritiongoals_userid_effectivedate_idx" ON "user_nutrition_goals" USING btree ("user_id","effective_date");